from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlmodel import Session

from app.config import get_settings
from app.contracts.profile_v1 import CertificationV1
from app.models import PublishSnapshot
from app.services.diff_engine import compute_diff_against_latest
from app.services.exporter import compile_profile_contract

BASE = {"name": "DP-700", "issuer": "Microsoft", "issue_date": "2026-01"}


def test_cost_round_trip(api_client: TestClient) -> None:
    created = api_client.post("/api/certifications", json={**BASE, "cost": "paid"})
    assert created.status_code == 201, created.text
    assert created.json()["cost"] == "paid"

    cert_id = created.json()["id"]
    updated = api_client.put(f"/api/certifications/{cert_id}", json={**BASE, "cost": "free"})
    assert updated.json()["cost"] == "free"
    listed = api_client.get("/api/certifications").json()
    assert [c["cost"] for c in listed if c["id"] == cert_id] == ["free"]

    cleared = api_client.put(f"/api/certifications/{cert_id}", json=BASE)
    assert cleared.json()["cost"] is None


@pytest.mark.parametrize("value", ["premium", "", "PAID"])
def test_invalid_cost_is_rejected(api_client: TestClient, value: str) -> None:
    response = api_client.post("/api/certifications", json={**BASE, "cost": value})
    assert response.status_code == 422


def test_contract_omits_empty_cost_and_includes_set_cost() -> None:
    fields = {**BASE, "id": "c1", "status": "active", "skills": []}
    assert "cost" not in CertificationV1(**fields).model_dump(mode="json")
    assert CertificationV1(**fields, cost="paid").model_dump(mode="json")["cost"] == "paid"


def test_export_without_cost_is_unchanged_and_with_cost_passes_through(
    api_client: TestClient, db_session: Session
) -> None:
    api_client.post("/api/certifications", json=BASE)
    before = compile_profile_contract(db_session)
    assert all("cost" not in c for c in before.payload_dict["certifications"])

    api_client.post("/api/certifications", json={**BASE, "name": "PL-300", "cost": "paid"})
    after = compile_profile_contract(db_session)
    by_name = {c["name"]: c for c in after.payload_dict["certifications"]}
    assert by_name["PL-300"]["cost"] == "paid"
    assert "cost" not in by_name["DP-700"]


def test_cost_change_alone_adds_no_linkedin_block_but_is_detected(
    api_client: TestClient, db_session: Session
) -> None:
    cert_id = api_client.post("/api/certifications", json=BASE).json()["id"]
    first = compile_profile_contract(db_session)
    db_session.add(
        PublishSnapshot(
            schema_version=first.contract.schema_version,
            payload_hash=first.payload_hash,
            payload_json=first.payload_json,
            diff_summary_md="",
            mode="dry_run",
        )
    )
    db_session.commit()

    api_client.put(f"/api/certifications/{cert_id}", json={**BASE, "cost": "free"})
    second = compile_profile_contract(db_session)
    assert second.payload_hash != first.payload_hash
    diff = compute_diff_against_latest(db_session, second)
    assert diff.has_changes is True
    assert diff.linkedin_blocks == []
    assert "certifications" not in diff.changed_sections


def test_migration_adds_and_drops_cost_column(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    backend = Path(__file__).resolve().parents[1]
    db_url = f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    cfg = Config(str(backend / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend / "migrations"))
    try:
        command.upgrade(cfg, "0003_certification_cost")
        cols = {c["name"] for c in inspect(create_engine(db_url)).get_columns("certifications")}
        assert "cost" in cols
        command.downgrade(cfg, "0002_achievement_dates")
        cols = {c["name"] for c in inspect(create_engine(db_url)).get_columns("certifications")}
        assert "cost" not in cols
    finally:
        get_settings.cache_clear()
