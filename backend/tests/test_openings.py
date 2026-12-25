"""Openings from job-hunter. Tests that need a server run when TEST_DATABASE_URL is set."""

from __future__ import annotations

import json
import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.services.job_hunter_db import JobHunterError, read_openings, save_status
from app.services.openings import build_opening, freshness_band

NOW = datetime(2026, 12, 24, 12, tzinfo=UTC)
ID = "093d596a391c9af3"

# The tables as job-hunter creates them in src/storage.py.
SCHEMA = """
CREATE TABLE openings (
    fingerprint text PRIMARY KEY, company text NOT NULL, title text NOT NULL, url text NOT NULL,
    score integer NOT NULL, status text NOT NULL, status_changed_at timestamptz,
    is_active boolean NOT NULL, first_seen_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL, job jsonb NOT NULL, match jsonb NOT NULL
);
CREATE TABLE ledger_state (
    id boolean PRIMARY KEY DEFAULT true CHECK (id), updated_at timestamptz NOT NULL,
    last_hunt_at timestamptz, last_sources jsonb NOT NULL
);
"""


def _row(published_days: float | None, first_seen_days: float = 1, **changes: Any) -> dict:
    published = NOW - timedelta(days=published_days) if published_days is not None else None
    row = {
        "fingerprint": ID,
        "company": "Lisit",
        "title": "Data Engineer Junior",
        "url": "https://example.com/job",
        "score": 82,
        "status": "new",
        "status_changed_at": None,
        "is_active": True,
        "first_seen_at": NOW - timedelta(days=first_seen_days),
        "last_seen_at": NOW,
        "job": {
            "published_at": published.isoformat().replace("+00:00", "Z") if published else None,
            "modality": "hybrid",
        },
        "match": {"matched_skills": [{"name": "SQL"}], "missing_keywords": ["AWS"]},
    }
    return row | changes


@pytest.mark.parametrize(
    ("days", "band"),
    [
        (0, "priority"),
        (7, "priority"),
        (8, "normal"),
        (14, "normal"),
        (15, "selective"),
        (30, "selective"),
        (31, "old"),
    ],
)
def test_freshness_band_limits(days: int, band: str) -> None:
    assert freshness_band(days) == band


def test_age_counts_from_publication() -> None:
    opening = build_opening(_row(13), NOW, NOW)
    assert (opening.age_days, opening.band, opening.renewed) == (13, "normal", False)
    assert opening.matched_skills == ["SQL"]
    assert opening.missing_keywords == ["AWS"]


def test_refreshed_date_does_not_make_an_opening_young() -> None:
    opening = build_opening(_row(0, first_seen_days=20), NOW, NOW)
    assert (opening.age_days, opening.band, opening.renewed) == (20, "selective", True)


def test_missing_publication_date_uses_first_sighting() -> None:
    opening = build_opening(_row(None, first_seen_days=9), NOW, NOW)
    assert (opening.age_days, opening.renewed) == (9, False)


@pytest.mark.parametrize(
    ("unseen_days", "is_active", "closed"),
    [(1, True, False), (2, True, True), (0, False, True)],
)
def test_possibly_closed(unseen_days: int, is_active: bool, closed: bool) -> None:
    row = _row(9, 9, last_seen_at=NOW - timedelta(days=unseen_days), is_active=is_active)
    assert build_opening(row, NOW, NOW).possibly_closed is closed


@pytest.mark.parametrize("source", ["linkedin", "indeed"])
@pytest.mark.parametrize(("is_active", "closed"), [(True, False), (False, True)])
def test_openings_seen_once_close_only_when_job_hunter_expires_them(
    is_active: bool, closed: bool, source: str
) -> None:
    row = _row(9, 9, last_seen_at=NOW - timedelta(days=8), is_active=is_active)
    row["job"]["source"] = source
    assert build_opening(row, NOW, NOW).possibly_closed is closed


def test_paused_hunts_do_not_close_openings() -> None:
    last_hunt = NOW - timedelta(days=6)
    row = _row(9, 9, last_seen_at=last_hunt)
    assert build_opening(row, last_hunt, NOW).possibly_closed is False


@pytest.fixture
def configured(api_client: TestClient) -> TestClient:
    api_client.app.dependency_overrides[get_settings] = lambda: Settings(
        job_hunter_database_url="postgresql://user:s3cret@127.0.0.1:1/db"
    )
    return api_client


def test_endpoint_without_address_says_not_configured(api_client: TestClient) -> None:
    api_client.app.dependency_overrides[get_settings] = lambda: Settings(job_hunter_database_url="")
    assert api_client.get("/api/openings").json() == {
        "configured": False,
        "last_hunt_at": None,
        "openings": [],
    }
    response = api_client.put(f"/api/openings/{ID}/status", json={"status": "applied"})
    assert response.status_code == 409


def test_endpoint_lists_openings(configured: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.api.openings.read_openings", lambda url: (NOW, [_row(3)]))
    body = configured.get("/api/openings").json()
    assert body["configured"] is True
    assert body["openings"][0]["title"] == "Data Engineer Junior"


def test_endpoint_refuses_unknown_status(configured: TestClient) -> None:
    response = configured.put(f"/api/openings/{ID}/status", json={"status": "hired"})
    assert response.status_code == 422


@pytest.mark.parametrize(
    "address", ["not an address s3cret", "postgresql://u:s3cret@127.0.0.1:1/d"]
)
def test_errors_never_show_the_address(address: str) -> None:
    with pytest.raises(JobHunterError) as info:
        read_openings(address)
    assert "s3cret" not in info.value.message


@pytest.fixture
def database() -> Iterator[str]:
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL is not set")
    drop = "DROP TABLE IF EXISTS openings, ledger_state"
    with psycopg.connect(url) as connection:
        connection.execute(drop)
        connection.execute(SCHEMA)
        row = _row(3)
        row |= {"job": json.dumps(row["job"]), "match": json.dumps(row["match"])}
        names = ", ".join(row)
        values = ", ".join(f"%({name})s" for name in row)
        connection.execute(f"INSERT INTO openings ({names}) VALUES ({values})", row)
        connection.execute(
            "INSERT INTO ledger_state (updated_at, last_hunt_at, last_sources)"
            " VALUES (%s, %s, '[]')",
            [NOW, NOW],
        )
    yield url
    with psycopg.connect(url) as connection:
        connection.execute(drop)


def test_database_reads_and_saves_a_status(database: str) -> None:
    later = NOW + timedelta(hours=1)
    save_status(database, ID, "applied", later)
    last_hunt_at, rows = read_openings(database)
    opening = build_opening(rows[0], last_hunt_at, NOW)
    assert (opening.status, opening.status_changed_at) == ("applied", later)
    with psycopg.connect(database) as connection:
        assert connection.execute("SELECT updated_at FROM ledger_state").fetchone() == (later,)


def test_database_same_status_changes_nothing(database: str) -> None:
    save_status(database, ID, "new", NOW + timedelta(hours=1))
    with psycopg.connect(database) as connection:
        assert connection.execute("SELECT updated_at FROM ledger_state").fetchone() == (NOW,)


def test_database_unknown_opening(database: str) -> None:
    with pytest.raises(JobHunterError) as info:
        save_status(database, "ffffffffffffffff", "applied", NOW)
    assert info.value.status_code == 404


def test_database_without_tables(database: str) -> None:
    with psycopg.connect(database) as connection:
        connection.execute("DROP TABLE openings, ledger_state")
    with pytest.raises(JobHunterError) as info:
        read_openings(database)
    assert "job-hunter hunt" in info.value.message
