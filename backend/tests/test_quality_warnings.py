from __future__ import annotations

from app.contracts.profile_v1 import (
    AchievementV1,
    ExperienceV1,
    IdentityV1,
    ProfileContractV1,
    TargetViewV1,
)
from app.services.exporter import (
    LINKEDIN_ABOUT_LIMIT,
    LINKEDIN_EXPERIENCE_DESCRIPTION_LIMIT,
    LINKEDIN_HEADLINE_LIMIT,
    LINKEDIN_ROLE_TITLE_LIMIT,
    QualityWarning,
    compute_quality_warnings,
)


def _achievement(
    action_text: str = "Reduje el tiempo de carga en 40%",
    metric_value: str | None = "40%",
    impact_summary: str | None = None,
    achievement_id: str = "ach-1",
) -> AchievementV1:
    return AchievementV1(
        id=achievement_id,
        action_text=action_text,
        metric_value=metric_value,
        impact_summary=impact_summary,
    )


def _experience(
    role_title: str = "Ingeniero de datos",
    short_context: str = "Equipo de plataforma.",
    achievements: list[AchievementV1] | None = None,
) -> ExperienceV1:
    return ExperienceV1(
        id="exp-1",
        company="Acme",
        role_title=role_title,
        employment_type="full_time",
        location="Lima",
        start_date="2022-01",
        is_current=True,
        short_context=short_context,
        achievements=[_achievement()] if achievements is None else achievements,
    )


def _contract(
    headline: str = "Ingeniero de datos",
    summary: str = "Resumen breve.",
    experiences: list[ExperienceV1] | None = None,
    views: dict[str, TargetViewV1] | None = None,
) -> ProfileContractV1:
    return ProfileContractV1(
        generated_at="2026-12-21T00:00:00Z",
        identity=IdentityV1(
            id="primary",
            full_name="Ana Perez",
            default_headline=headline,
            summary=summary,
            location="Lima",
            email="ana@example.com",
            phone="",
        ),
        experiences=[_experience()] if experiences is None else experiences,
        views=views or {},
    )


def _by_code(warnings: list[QualityWarning], code: str) -> list[QualityWarning]:
    return [w for w in warnings if w.code == code]


def test_clean_contract_has_no_warnings() -> None:
    assert compute_quality_warnings(_contract()) == []


def test_headline_at_limit_is_fine_and_over_limit_warns() -> None:
    at_limit = _contract(headline="x" * LINKEDIN_HEADLINE_LIMIT)
    assert _by_code(compute_quality_warnings(at_limit), "linkedin_headline_too_long") == []

    over = _contract(headline="x" * (LINKEDIN_HEADLINE_LIMIT + 1))
    found = _by_code(compute_quality_warnings(over), "linkedin_headline_too_long")
    assert len(found) == 1
    assert found[0].severity == "warning"
    assert found[0].section == "identity"
    assert str(LINKEDIN_HEADLINE_LIMIT + 1) in found[0].message
    assert str(LINKEDIN_HEADLINE_LIMIT) in found[0].message


def test_about_over_limit_warns() -> None:
    at_limit = _contract(summary="x" * LINKEDIN_ABOUT_LIMIT)
    assert _by_code(compute_quality_warnings(at_limit), "linkedin_about_too_long") == []

    over = _contract(summary="x" * (LINKEDIN_ABOUT_LIMIT + 1))
    found = _by_code(compute_quality_warnings(over), "linkedin_about_too_long")
    assert len(found) == 1
    assert str(LINKEDIN_ABOUT_LIMIT + 1) in found[0].message


def test_role_title_over_limit_warns_with_item_id() -> None:
    at_limit = _contract(experiences=[_experience(role_title="x" * LINKEDIN_ROLE_TITLE_LIMIT)])
    assert _by_code(compute_quality_warnings(at_limit), "linkedin_role_title_too_long") == []

    over = _contract(experiences=[_experience(role_title="x" * (LINKEDIN_ROLE_TITLE_LIMIT + 1))])
    found = _by_code(compute_quality_warnings(over), "linkedin_role_title_too_long")
    assert len(found) == 1
    assert found[0].item_id == "exp-1"
    assert found[0].section == "experiences"


def test_experience_description_counts_context_and_bullets_without_header() -> None:
    # "- " + action + " [m]" is the pasted bullet. Header and location are separate fields.
    long_action = "a" * 1990
    exp = _experience(
        role_title="y" * 90,
        short_context="Contexto.",
        achievements=[_achievement(action_text=long_action, metric_value="9")],
    )
    found = _by_code(
        compute_quality_warnings(_contract(experiences=[exp])),
        "linkedin_experience_description_too_long",
    )
    # "Contexto." (9) + newline (1) + "- " (2) + 1990 + " [9]" (4) = 2006
    assert len(found) == 1
    assert "2006" in found[0].message
    assert str(LINKEDIN_EXPERIENCE_DESCRIPTION_LIMIT) in found[0].message
    assert found[0].item_id == "exp-1"


def test_experience_description_at_limit_does_not_warn() -> None:
    # "Contexto." (9) + newline (1) + "- " (2) + action + " [9]" (4) = 2000
    exp = _experience(
        short_context="Contexto.",
        achievements=[_achievement(action_text="a" * 1984, metric_value="9")],
    )
    assert (
        _by_code(
            compute_quality_warnings(_contract(experiences=[exp])),
            "linkedin_experience_description_too_long",
        )
        == []
    )
