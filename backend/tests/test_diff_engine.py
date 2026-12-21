from __future__ import annotations

from sqlmodel import Session

from app.models import Profile, PublishSnapshot, Skill, TargetView
from app.services.diff_engine import compute_diff_against_latest
from app.services.exporter import compile_profile_contract
from scripts.seed import seed_database


def test_diff_engine_initial_then_no_changes_then_targeted_linkedin_blocks(
    db_session: Session,
) -> None:
    seed_database(db_session)

    # 1. No previous snapshot -> initial publish with all sections
    bundle_1 = compile_profile_contract(db_session)
    diff_initial = compute_diff_against_latest(db_session, bundle_1)

    assert diff_initial.is_initial_publish is True
    assert diff_initial.has_changes is True
    assert "headline" in diff_initial.changed_sections
    assert "about" in diff_initial.changed_sections
    assert "experiences" in diff_initial.changed_sections
    assert "## Titular" in diff_initial.linkedin_sync_md
    assert "## Experiencia" in diff_initial.linkedin_sync_md

    # Save snapshot
    db_session.add(
        PublishSnapshot(
            schema_version=bundle_1.contract.schema_version,
            payload_hash=bundle_1.payload_hash,
            payload_json=bundle_1.payload_json,
            diff_summary_md=diff_initial.linkedin_sync_md,
            mode="dry_run",
        )
    )
    db_session.commit()

    # 2. Recompute without mutations -> zero changes
    bundle_2 = compile_profile_contract(db_session)
    diff_none = compute_diff_against_latest(db_session, bundle_2)
    assert diff_none.has_changes is False
    assert diff_none.is_initial_publish is False
    assert diff_none.items == []
    assert diff_none.linkedin_blocks == []
    assert "Sin cambios pendientes" in diff_none.linkedin_sync_md

    # 3. Modify ONLY headline and add ONE skill -> LinkedIn markdown includes ONLY Titular and Skills
    profile = db_session.get(Profile, "primary")
    assert profile is not None
    profile.default_headline = "Principal Software & AI Architect"
    db_session.add(profile)
    db_session.add(
        Skill(
            id="skill-rust",
            name="Rust",
            category="language",
            proficiency=3,
            aliases_json='["Rustlang"]',
        )
    )
    db_session.commit()

    bundle_3 = compile_profile_contract(db_session)
    diff_updated = compute_diff_against_latest(db_session, bundle_3)

    assert diff_updated.has_changes is True
    assert set(diff_updated.changed_sections) == {"headline", "skills"}
    block_titles = [b.title for b in diff_updated.linkedin_blocks]
    assert block_titles == ["Titular", "Skills"]
    assert "## Titular" in diff_updated.linkedin_sync_md
    assert "## Skills" in diff_updated.linkedin_sync_md
    assert "Principal Software & AI Architect" in diff_updated.linkedin_sync_md
    assert "Rust" in diff_updated.linkedin_sync_md
    # Unchanged sections must NOT appear in linkedin_sync.md
    assert "## Acerca de" not in diff_updated.linkedin_sync_md
    assert "## Experiencia" not in diff_updated.linkedin_sync_md
    assert "## Proyectos" not in diff_updated.linkedin_sync_md


def test_linkedin_markdown_separates_parts_without_em_dashes(db_session: Session) -> None:
    seed_database(db_session)
    bundle = compile_profile_contract(db_session)
    md = compute_diff_against_latest(db_session, bundle).linkedin_sync_md

    assert "\u2014" not in md
    assert md.startswith("# LinkedIn Sync: bloques actualizados\n")
    assert "con FastAPI y dbt [-58% latencia p95]. Redujo el tiempo de respuesta" in md
    assert "Career Hub SSOT: Plataforma local-first" in md
    assert "AWS Certified Solutions Architect – Associate, Amazon Web Services (2024-05)" in md


def test_diff_engine_view_only_change_produces_no_linkedin_blocks(db_session: Session) -> None:
    seed_database(db_session)
    bundle_1 = compile_profile_contract(db_session)
    db_session.add(
        PublishSnapshot(
            schema_version="1.0.0",
            payload_hash=bundle_1.payload_hash,
            payload_json=bundle_1.payload_json,
            diff_summary_md="",
            mode="dry_run",
        )
    )
    db_session.commit()

    db_session.add(
        TargetView(
            id="view-backend",
            slug="backend-only",
            display_name="Backend Specialist",
            cv_template="classic",
            is_default=False,
        )
    )
    db_session.commit()

    bundle_2 = compile_profile_contract(db_session)
    diff = compute_diff_against_latest(db_session, bundle_2)

    assert diff.has_changes is True
    assert diff.changed_sections == ["views"]
    assert diff.linkedin_blocks == []
    assert "vistas internas de CV" in diff.linkedin_sync_md
