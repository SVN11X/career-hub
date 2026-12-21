from __future__ import annotations

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.models import Achievement, ItemSkill, ViewSelection


def test_profile_and_skills_crud(api_client: TestClient) -> None:
    # Auto-creates default profile on GET
    resp = api_client.get("/api/profile")
    assert resp.status_code == 200
    assert resp.json()["id"] == "primary"

    update_resp = api_client.put(
        "/api/profile",
        json={
            "full_name": "Ada Lovelace",
            "default_headline": "Staff Systems Engineer",
            "summary": "Building deterministic software.",
            "location": "London, UK",
            "email": "ada@example.com",
            "phone": "+44 1234",
            "links": {
                "github": "https://github.com/ada",
                "linkedin": "https://linkedin.com/in/ada",
            },
        },
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["full_name"] == "Ada Lovelace"
    assert update_resp.json()["links"]["github"] == "https://github.com/ada"

    # Skills CRUD + case-insensitive duplicate guard
    s_create = api_client.post(
        "/api/skills",
        json={
            "name": "Python",
            "category": "language",
            "proficiency": 5,
            "aliases": ["Py3", "CPython"],
        },
    )
    assert s_create.status_code == 201
    skill_id = s_create.json()["id"]
    assert s_create.json()["aliases"] == ["CPython", "Py3"]

    dup = api_client.post(
        "/api/skills",
        json={"name": "python", "category": "language", "proficiency": 4, "aliases": []},
    )
    assert dup.status_code == 409

    s_update = api_client.put(
        f"/api/skills/{skill_id}",
        json={"name": "Python 3", "category": "language", "proficiency": 5, "aliases": ["Python"]},
    )
    assert s_update.status_code == 200
    assert s_update.json()["name"] == "Python 3"


def test_experience_achievements_reorder_views_and_cascade_delete(
    api_client: TestClient,
    db_session: Session,
) -> None:
    # Create experience
    exp_resp = api_client.post(
        "/api/experiences",
        json={
            "company": "Acme Corp",
            "role_title": "Senior Engineer",
            "employment_type": "full_time",
            "location": "Remote",
            "start_date": "2022-01",
            "is_current": True,
            "short_context": "Core API team",
        },
    )
    assert exp_resp.status_code == 201
    exp_id = exp_resp.json()["id"]

    # Add two achievements with on-the-fly skill creation
    ach1_resp = api_client.post(
        f"/api/experiences/{exp_id}/achievements",
        json={
            "action_text": "Cut latency in half",
            "metric_value": "-50% p95",
            "impact_summary": "Faster checkout",
            "priority_weight": 10,
            "skill_names": ["Go", "Redis"],
        },
    )
    assert ach1_resp.status_code == 201
    ach1_id = ach1_resp.json()["id"]
    assert [s["name"] for s in ach1_resp.json()["skills"]] == ["Go", "Redis"]

    ach2_resp = api_client.post(
        f"/api/experiences/{exp_id}/achievements",
        json={
            "action_text": "Built observability pipeline",
            "priority_weight": 5,
            "skill_names": ["OpenTelemetry"],
        },
    )
    assert ach2_resp.status_code == 201
    ach2_id = ach2_resp.json()["id"]

    # Reorder so ach2 comes before ach1
    reorder_resp = api_client.put(
        f"/api/experiences/{exp_id}/achievements/reorder",
        json={"ids": [ach2_id, ach1_id]},
    )
    assert reorder_resp.status_code == 200
    assert [a["id"] for a in reorder_resp.json()] == [ach2_id, ach1_id]

    # Create target view and attach experience + achievement
    view_resp = api_client.post(
        "/api/views",
        json={
            "slug": "backend",
            "display_name": "Backend View",
            "custom_headline": "Backend Specialist",
            "is_default": True,
        },
    )
    assert view_resp.status_code == 201
    view_id = view_resp.json()["id"]

    sel_resp = api_client.put(
        f"/api/views/{view_id}/selections",
        json={
            "selections": [
                {"item_type": "experience", "item_id": exp_id, "sort_order": 1, "is_visible": True},
                {
                    "item_type": "achievement",
                    "item_id": ach1_id,
                    "sort_order": 2,
                    "is_visible": True,
                },
            ]
        },
    )
    assert sel_resp.status_code == 200
    assert len(sel_resp.json()["selections"]) == 2

    # Clone view and verify selections are duplicated
    clone_resp = api_client.post(
        "/api/views",
        json={
            "slug": "backend-v2",
            "display_name": "Backend Copy",
            "clone_from_view_id": view_id,
        },
    )
    assert clone_resp.status_code == 201
    assert len(clone_resp.json()["selections"]) == 2

    # Delete experience -> MUST cascade delete achievements, item_skills, and view_selections
    del_resp = api_client.delete(f"/api/experiences/{exp_id}")
    assert del_resp.status_code == 204

    remaining_achs = list(db_session.exec(select(Achievement)).all())
    remaining_item_skills = list(
        db_session.exec(select(ItemSkill).where(ItemSkill.item_type == "achievement")).all()
    )
    remaining_view_sels = list(
        db_session.exec(
            select(ViewSelection).where(ViewSelection.item_id.in_([exp_id, ach1_id, ach2_id]))  # type: ignore[attr-defined]
        ).all()
    )
    assert remaining_achs == []
    assert remaining_item_skills == []
    assert remaining_view_sels == []


def test_projects_education_certifications_crud_and_cascade(
    api_client: TestClient,
    db_session: Session,
) -> None:
    proj_resp = api_client.post(
        "/api/projects",
        json={
            "name": "Telemetry CLI",
            "tagline": "Fast trace viewer",
            "description": "CLI tool in Python",
            "repo_url": "https://github.com/example/telemetry-cli",
            "status": "active",
            "is_featured_github": True,
            "skill_names": ["Python", "CLI"],
        },
    )
    assert proj_resp.status_code == 201
    proj_id = proj_resp.json()["id"]

    p_ach = api_client.post(
        f"/api/projects/{proj_id}/achievements",
        json={"action_text": "Reached 500 GitHub stars", "skill_names": ["Python"]},
    )
    assert p_ach.status_code == 201

    edu_resp = api_client.post(
        "/api/education",
        json={
            "institution": "MIT",
            "degree": "B.Sc.",
            "field_of_study": "Computer Science",
            "start_date": "2014-09",
            "end_date": "2018-05",
        },
    )
    assert edu_resp.status_code == 201
    edu_id = edu_resp.json()["id"]

    cert_resp = api_client.post(
        "/api/certifications",
        json={
            "name": "CKAD",
            "issuer": "CNCF",
            "issue_date": "2024-02",
            "status": "active",
            "skill_names": ["Kubernetes"],
        },
    )
    assert cert_resp.status_code == 201
    cert_id = cert_resp.json()["id"]

    # Delete project -> cascades project achievements and item_skills
    assert api_client.delete(f"/api/projects/{proj_id}").status_code == 204
    assert list(db_session.exec(select(Achievement)).all()) == []
    assert (
        list(
            db_session.exec(
                select(ItemSkill).where(
                    ItemSkill.item_type == "project", ItemSkill.item_id == proj_id
                )
            ).all()
        )
        == []
    )

    assert api_client.delete(f"/api/education/{edu_id}").status_code == 204
    assert api_client.delete(f"/api/certifications/{cert_id}").status_code == 204
