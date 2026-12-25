from __future__ import annotations

from fastapi.testclient import TestClient
from sqlmodel import Session

from app.contracts.profile_v1 import ViewIncludeByTypeV1
from app.services.exporter import compile_profile_contract
from app.services.json_resume import (
    JSON_RESUME_SCHEMA_URL,
    build_json_resume,
    serialize_json_resume,
)
from scripts.seed import seed_database


def _contract(session: Session):
    seed_database(session)
    return compile_profile_contract(session).contract


def test_maps_master_profile_sections(db_session: Session) -> None:
    contract = _contract(db_session)
    doc = build_json_resume(contract)

    assert doc["$schema"] == JSON_RESUME_SCHEMA_URL
    basics = doc["basics"]
    assert basics["name"] == contract.identity.full_name
    assert basics["label"] == contract.identity.default_headline
    assert basics["location"] == {"address": contract.identity.location}
    assert {p["network"] for p in basics["profiles"]} <= {
        "LinkedIn",
        "GitHub",
        "Microsoft Learn",
        "Kaggle",
        "Hugging Face",
        "ORCID",
        "Google Scholar",
    }
    assert len(doc["work"]) == len(contract.experiences)
    first = doc["work"][0]
    assert first["name"] == contract.experiences[0].company
    assert first["position"] == contract.experiences[0].role_title
    assert all(not h.startswith("- ") for h in first["highlights"])
    assert len(doc["projects"]) == len(contract.projects)
    assert len(doc["education"]) == len(contract.education)
    assert len(doc["certificates"]) == len(contract.certifications)
    assert all(len(c["date"]) == 10 for c in doc["certificates"])
    assert len(doc["skills"]) == len(contract.skills_catalog)
    assert doc["skills"][0]["level"] in {"Beginner", "Basic", "Intermediate", "Advanced", "Expert"}


def test_view_applies_headline_summary_and_selection(db_session: Session) -> None:
    contract = _contract(db_session)
    view = contract.views["data-ai"]
    doc = build_json_resume(contract, "data-ai")

    assert doc["basics"]["label"] == (view.custom_headline or contract.identity.default_headline)
    by_type = view.include_ids_by_type
    wanted = [e for e in by_type.experiences]
    companies = {e.id: e.company for e in contract.experiences}
    assert [w["name"] for w in doc["work"]] == [companies[i] for i in wanted]
    assert len(doc["skills"]) == len(by_type.skills)
    shown = sum(len(w.get("highlights", [])) for w in doc["work"])
    allowed = {a.id for e in contract.experiences for a in e.achievements} & set(
        by_type.achievements
    )
    assert shown <= len(allowed)


def test_view_without_selection_has_every_active_item(db_session: Session) -> None:
    contract = _contract(db_session)
    view = contract.views["data-ai"].model_copy(
        update={"include_ids": [], "include_ids_by_type": ViewIncludeByTypeV1()}
    )
    archived = contract.projects[0].model_copy(update={"id": "old", "status": "archived"})
    expired = contract.certifications[0].model_copy(update={"id": "old", "status": "expired"})
    whole = contract.model_copy(
        update={
            "views": {"data-ai": view},
            "projects": [*contract.projects, archived],
            "certifications": [*contract.certifications, expired],
        }
    )

    doc = build_json_resume(whole, "data-ai")

    assert len(doc["work"]) == len(contract.experiences)
    assert len(doc["skills"]) == len(contract.skills_catalog)
    assert len(doc["projects"]) == len(contract.projects)
    assert len(doc["certificates"]) == len(contract.certifications)


def test_empty_fields_are_left_out(db_session: Session) -> None:
    contract = _contract(db_session)
    contract.identity.phone = ""
    contract.identity.links = {}
    contract.experiences[0].end_date = None
    contract.experiences[0].is_current = True
    doc = build_json_resume(contract)

    assert "phone" not in doc["basics"]
    assert "profiles" not in doc["basics"]
    assert "url" not in doc["basics"]
    assert "endDate" not in doc["work"][0]

    def has_empty(value: object) -> bool:
        if isinstance(value, dict):
            return any(v in ("", None, [], {}) or has_empty(v) for v in value.values())
        if isinstance(value, list):
            return any(v in ("", None, [], {}) or has_empty(v) for v in value)
        return False

    assert not has_empty(doc)


def test_output_is_deterministic(db_session: Session) -> None:
    contract = _contract(db_session)
    first = serialize_json_resume(build_json_resume(contract, "data-ai"))
    second = serialize_json_resume(build_json_resume(contract, "data-ai"))
    assert first == second
    assert first.endswith("\n")


def test_endpoint_downloads_view_and_master(api_client: TestClient, db_session: Session) -> None:
    seed_database(db_session)

    response = api_client.get("/api/sync/json-resume", params={"view_slug": "data-ai"})
    assert response.status_code == 200
    assert response.headers["content-disposition"] == 'attachment; filename="resume-data-ai.json"'
    assert response.json()["$schema"] == JSON_RESUME_SCHEMA_URL

    master = api_client.get("/api/sync/json-resume")
    assert master.status_code == 200
    assert "resume.json" in master.headers["content-disposition"]


def test_endpoint_unknown_view_is_404(api_client: TestClient, db_session: Session) -> None:
    seed_database(db_session)
    response = api_client.get("/api/sync/json-resume", params={"view_slug": "nope"})
    assert response.status_code == 404
    assert response.json()["detail"] == "Vista no encontrada."
