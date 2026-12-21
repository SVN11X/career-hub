from __future__ import annotations

import hashlib
import json

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.models import PublishSnapshot
from app.services.diff_engine import compute_diff_against_latest
from app.services.exporter import compile_profile_contract
from scripts.seed import seed_database

LEGACY_ACHIEVEMENT_KEYS = {
    "id",
    "action_text",
    "metric_value",
    "impact_summary",
    "priority_weight",
    "skills",
}


def _first_experience_id(api_client: TestClient) -> str:
    created = api_client.post(
        "/api/experiences",
        json={
            "company": "Acme",
            "role_title": "Engineer",
            "employment_type": "full_time",
            "location": "Remoto",
            "start_date": "2024-01",
            "is_current": True,
            "short_context": "Contexto",
        },
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _achievement_url(experience_id: str) -> str:
    return f"/api/experiences/{experience_id}/achievements"


def test_create_and_update_achievement_with_date(api_client: TestClient) -> None:
    exp_id = _first_experience_id(api_client)
    created = api_client.post(
        _achievement_url(exp_id), json={"action_text": "Lancé algo", "achieved_on": "2026-12"}
    )
    assert created.status_code == 201
    assert created.json()["achieved_on"] == "2026-12"

    ach_id = created.json()["id"]
    updated = api_client.put(
        f"{_achievement_url(exp_id)}/{ach_id}",
        json={"action_text": "Lancé algo", "achieved_on": "2026-12-21"},
    )
    assert updated.status_code == 200
    assert updated.json()["achieved_on"] == "2026-12-21"

    listed = api_client.get("/api/experiences").json()
    assert listed[0]["achievements"][0]["achieved_on"] == "2026-12-21"

    cleared = api_client.put(
        f"{_achievement_url(exp_id)}/{ach_id}", json={"action_text": "Lancé algo"}
    )
    assert cleared.json()["achieved_on"] is None


def test_project_achievement_accepts_date(api_client: TestClient) -> None:
    project = api_client.post(
        "/api/projects",
        json={
            "name": "Proyecto",
            "tagline": "t",
            "description": "d",
            "repo_url": "https://github.com/example/repo",
            "status": "active",
        },
    )
    assert project.status_code == 201, project.text
    created = api_client.post(
        f"/api/projects/{project.json()['id']}/achievements",
        json={"action_text": "Publiqué", "achieved_on": "2026-11"},
    )
    assert created.status_code == 201
    assert created.json()["achieved_on"] == "2026-11"


@pytest.mark.parametrize("value", ["2026", "2026-13", "2026-1", "26-12", "2026-12-32", "hoy"])
def test_invalid_achievement_date_is_rejected(api_client: TestClient, value: str) -> None:
    exp_id = _first_experience_id(api_client)
    response = api_client.post(
        _achievement_url(exp_id), json={"action_text": "Algo", "achieved_on": value}
    )
    assert response.status_code == 422


def test_contract_omits_empty_date_and_keeps_hash(db_session: Session) -> None:
    seed_database(db_session)
    bundle = compile_profile_contract(db_session)

    assert "achieved_on" not in bundle.payload_json
    achievements = [
        ach
        for group in ("experiences", "projects")
        for item in bundle.payload_dict[group]
        for ach in item["achievements"]
    ]
    assert achievements
    assert all(set(ach) == LEGACY_ACHIEVEMENT_KEYS for ach in achievements)

    hashable = {k: v for k, v in bundle.payload_dict.items() if k != "generated_at"}
    legacy_canonical = json.dumps(hashable, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    assert bundle.payload_hash == hashlib.sha256(legacy_canonical.encode("utf-8")).hexdigest()


def test_contract_includes_date_when_set(api_client: TestClient, db_session: Session) -> None:
    exp_id = _first_experience_id(api_client)
    api_client.post(
        _achievement_url(exp_id), json={"action_text": "Con fecha", "achieved_on": "2026-12"}
    )
    api_client.post(_achievement_url(exp_id), json={"action_text": "Sin fecha"})
    bundle = compile_profile_contract(db_session)
    by_text = {a["action_text"]: a for a in bundle.payload_dict["experiences"][0]["achievements"]}
    assert by_text["Con fecha"]["achieved_on"] == "2026-12"
    assert "achieved_on" not in by_text["Sin fecha"]


def test_date_only_change_makes_no_linkedin_block_but_is_detected(
    api_client: TestClient, db_session: Session
) -> None:
    exp_id = _first_experience_id(api_client)
    created = api_client.post(_achievement_url(exp_id), json={"action_text": "Logro estable"})
    ach_id = created.json()["id"]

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

    api_client.put(
        f"{_achievement_url(exp_id)}/{ach_id}",
        json={"action_text": "Logro estable", "achieved_on": "2026-12"},
    )
    second = compile_profile_contract(db_session)
    assert second.payload_hash != first.payload_hash

    diff = compute_diff_against_latest(db_session, second)
    assert diff.has_changes is True
    assert diff.linkedin_blocks == []
    assert "experiences" not in diff.changed_sections

    api_client.put(
        f"{_achievement_url(exp_id)}/{ach_id}",
        json={"action_text": "Logro editado", "achieved_on": "2026-12"},
    )
    third = compile_profile_contract(db_session)
    diff_text = compute_diff_against_latest(db_session, third)
    assert [b.section_key for b in diff_text.linkedin_blocks] == ["experiences"]
