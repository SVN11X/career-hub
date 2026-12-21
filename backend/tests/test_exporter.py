from __future__ import annotations

import json
from datetime import UTC, datetime

from sqlmodel import Session

from app.contracts.profile_v1 import ProfileContractV1
from app.models import Achievement, Experience, Profile, Project, ViewSelection
from app.services.exporter import (
    compile_profile_contract,
    compute_quality_warnings,
)
from scripts.seed import seed_database


def test_exporter_determinism_and_hash_excludes_generated_at(db_session: Session) -> None:
    seed_database(db_session)

    t1 = datetime(2026, 1, 10, 12, 0, 0, tzinfo=UTC)
    t2 = datetime(2026, 12, 20, 18, 30, 0, tzinfo=UTC)

    bundle_1 = compile_profile_contract(db_session, generated_at=t1)
    bundle_2 = compile_profile_contract(db_session, generated_at=t2)

    assert bundle_1.contract.generated_at == "2026-01-10T12:00:00Z"
    assert bundle_2.contract.generated_at == "2026-12-20T18:30:00Z"
    # Hash MUST be identical even though generated_at changed
    assert bundle_1.payload_hash == bundle_2.payload_hash

    # Re-compiling with same timestamp yields byte-for-byte identical JSON
    bundle_1_repeat = compile_profile_contract(db_session, generated_at=t1)
    assert bundle_1.payload_json == bundle_1_repeat.payload_json

    # Verify JSON is formatted with sort_keys=True and 2-space indent
    parsed = json.loads(bundle_1.payload_json)
    assert (
        bundle_1.payload_json
        == json.dumps(parsed, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    )

    # Strict Pydantic v2 validation succeeds on parsed payload
    validated = ProfileContractV1.model_validate(parsed)
    assert validated.schema_version == "1.0.0"


def test_exporter_ordering_and_views_projection(db_session: Session) -> None:
    seed_database(db_session)
    # Seed again to prove idempotency
    seed_database(db_session)

    bundle = compile_profile_contract(db_session)
    contract = bundle.contract

    # Experiences ordered by is_current desc, end_date desc, start_date desc
    assert [e.id for e in contract.experiences] == [
        "exp-andina-staff",
        "exp-nube-senior",
        "exp-surdata-eng",
    ]
    # Achievements ordered by priority_weight desc
    assert [a.id for a in contract.experiences[0].achievements] == [
        "ach-andina-1",
        "ach-andina-2",
        "ach-andina-3",
    ]
    # Skills inside achievements are resolved to sorted skill names
    assert contract.experiences[0].achievements[0].skills == ["dbt", "FastAPI", "Python", "SQL"]

    # Views map keyed by slug with ordered include_ids
    assert set(contract.views.keys()) == {"default", "data-ai"}
    data_ai = contract.views["data-ai"]
    assert data_ai.custom_headline is not None
    assert data_ai.include_ids_by_type.experiences == ["exp-andina-staff", "exp-surdata-eng"]
    assert data_ai.include_ids_by_type.achievements[:2] == ["ach-andina-2", "ach-andina-1"]
    assert "ach-andina-2" in data_ai.include_ids

    # Hidden selections are excluded from exported view include_ids
    hidden = ViewSelection(
        view_id="view-data-ai",
        item_type="project",
        item_id="proj-career-hub",
        sort_order=99,
        is_visible=False,
    )
    db_session.add(hidden)
    db_session.commit()

    bundle_after = compile_profile_contract(db_session)
    assert "proj-career-hub" not in bundle_after.contract.views["data-ai"].include_ids


def test_quality_warnings_detects_missing_bullets_over_six_and_bad_urls(
    db_session: Session,
) -> None:
    seed_database(db_session)

    # Add an experience with 0 achievements
    empty_exp = Experience(
        id="exp-empty",
        profile_id="primary",
        company="EmptyCo",
        role_title="Advisor",
        start_date="2022-01",
        end_date="2022-06",
        is_current=False,
    )
    db_session.add(empty_exp)

    # Add 5 more achievements to exp-andina-staff (total 8 > 6)
    for i in range(5):
        db_session.add(
            Achievement(
                id=f"ach-extra-{i}",
                parent_type="experience",
                parent_id="exp-andina-staff",
                action_text=f"Logro extra {i}",
                priority_weight=i,
            )
        )

    # Add project with invalid repo_url
    db_session.add(
        Project(
            id="proj-bad-url",
            profile_id="primary",
            name="Bad URL Project",
            repo_url="not-a-valid-url",
            status="active",
        )
    )
    db_session.commit()

    bundle = compile_profile_contract(db_session)
    warnings = compute_quality_warnings(bundle.contract)
    codes = {w.code for w in warnings}

    assert "experience_no_achievements" in codes
    assert "experience_too_many_bullets" in codes
    assert "invalid_project_repo_url" in codes


def test_invalid_profile_link_warning_names_the_url_not_the_key(db_session: Session) -> None:
    seed_database(db_session)
    profile = db_session.get(Profile, "primary")
    assert profile is not None
    profile.set_links({"microsoft_learn": "learn.microsoft.com/es-es/users/example"})
    db_session.add(profile)
    db_session.commit()

    bundle = compile_profile_contract(db_session)
    warnings = [
        w for w in compute_quality_warnings(bundle.contract) if w.code == "invalid_profile_url"
    ]

    assert len(warnings) == 1
    assert "learn.microsoft.com/es-es/users/example" in warnings[0].message
    assert "microsoft_learn" not in warnings[0].message
