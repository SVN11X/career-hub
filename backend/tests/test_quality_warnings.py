from __future__ import annotations

from datetime import date

from app.contracts.profile_v1 import (
    AchievementV1,
    CertificationV1,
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


def _only(achievement: AchievementV1) -> ProfileContractV1:
    return _contract(experiences=[_experience(achievements=[achievement])])


def test_achievement_without_metric_or_digit_warns() -> None:
    weak = _achievement(
        action_text="Mejoré el pipeline de datos", metric_value=None, impact_summary="Más rápido"
    )
    found = _by_code(compute_quality_warnings(_only(weak)), "achievement_no_metric")
    assert len(found) == 1
    assert found[0].severity == "warning"
    assert found[0].item_id == "ach-1"


def test_achievement_with_metric_or_digit_does_not_warn() -> None:
    with_metric = _achievement(action_text="Mejoré el pipeline", metric_value="40%")
    with_digit_in_action = _achievement(action_text="Migré 12 servicios", metric_value=None)
    with_digit_in_impact = _achievement(
        action_text="Mejoré el pipeline", metric_value=None, impact_summary="Bajó a 3 minutos"
    )
    for ach in (with_metric, with_digit_in_action, with_digit_in_impact):
        assert _by_code(compute_quality_warnings(_only(ach)), "achievement_no_metric") == []


def test_blank_metric_value_counts_as_missing() -> None:
    ach = _achievement(action_text="Mejoré el pipeline", metric_value="  ")
    assert len(_by_code(compute_quality_warnings(_only(ach)), "achievement_no_metric")) == 1


def test_weak_openers_warn_ignoring_case_and_accents() -> None:
    openers = [
        "Ayude con el despliegue 5",
        "APOYÉ al equipo 5",
        "Participé en reuniones 5",
        "Colaboré en el proyecto 5",
        "Responsable de la plataforma 5",
        "Encargado de soporte 5",
        "A cargo de la migración 5",
        "Trabajé en el backend 5",
        "Fui parte de un equipo 5",
        "Helped with deployment 5",
        "Assisted the team 5",
        "Worked on the backend 5",
        "Responsible for the platform 5",
        "Participated in meetings 5",
        "Involved in the migration 5",
    ]
    for text in openers:
        found = _by_code(
            compute_quality_warnings(_only(_achievement(action_text=text))),
            "achievement_weak_opener",
        )
        assert len(found) == 1, text


def test_strong_opener_does_not_warn() -> None:
    found = _by_code(
        compute_quality_warnings(_only(_achievement(action_text="Ayudantía no cuenta 5"))),
        "achievement_weak_opener",
    )
    assert found == []
    strong = _achievement(action_text="Diseñé la plataforma 5")
    assert _by_code(compute_quality_warnings(_only(strong)), "achievement_weak_opener") == []


def test_achievement_checks_respect_the_view_filter() -> None:
    bad = _achievement(
        action_text="Ayudé con tareas", metric_value=None, achievement_id="ach-hidden"
    )
    good = _achievement(achievement_id="ach-shown")
    view = TargetViewV1(
        id="v1",
        slug="data",
        display_name="Data",
        include_ids=["exp-1", "ach-shown"],
    )
    contract = _contract(experiences=[_experience(achievements=[bad, good])], views={"data": view})

    unfiltered = compute_quality_warnings(contract)
    filtered = compute_quality_warnings(contract, view_slug="data")

    assert len(_by_code(unfiltered, "achievement_weak_opener")) == 1
    assert _by_code(filtered, "achievement_weak_opener") == []
    assert _by_code(filtered, "achievement_no_metric") == []


def test_view_without_selection_checks_the_whole_profile() -> None:
    bad = _achievement(action_text="Ayudé con tareas", metric_value=None, achievement_id="ach-1")
    view = TargetViewV1(id="v1", slug="all", display_name="All")
    contract = _contract(experiences=[_experience(achievements=[bad])], views={"all": view})

    assert _by_code(compute_quality_warnings(contract, view_slug="all"), "achievement_weak_opener")


TODAY = date(2026, 12, 21)


def _certification(
    status: str = "active", expiry_date: str | None = None, cert_id: str = "cert-1"
) -> CertificationV1:
    return CertificationV1(
        id=cert_id,
        name="AWS SAA",
        issuer="AWS",
        issue_date="2023-01",
        expiry_date=expiry_date,
        status=status,  # type: ignore[arg-type]
    )


def _with_cert(cert: CertificationV1) -> ProfileContractV1:
    return _contract().model_copy(update={"certifications": [cert]})


def test_active_certification_with_past_expiry_warns() -> None:
    for expiry in ("2026-11", "2026-11-30", "2020-01-01"):
        contract = _with_cert(_certification(expiry_date=expiry))
        found = _by_code(compute_quality_warnings(contract, today=TODAY), "certification_expired")
        assert len(found) == 1, expiry
        assert found[0].severity == "warning"
        assert found[0].section == "certifications"
        assert found[0].item_id == "cert-1"
        assert expiry in found[0].message


def test_certification_not_yet_expired_does_not_warn() -> None:
    for expiry in ("2026-12", "2026-12-21", "2027-01", "2030-06-15"):
        contract = _with_cert(_certification(expiry_date=expiry))
        assert (
            _by_code(compute_quality_warnings(contract, today=TODAY), "certification_expired") == []
        ), expiry


def test_certification_without_expiry_or_not_active_does_not_warn() -> None:
    cases = [
        _certification(expiry_date=None),
        _certification(status="expired", expiry_date="2020-01"),
        _certification(status="in_progress", expiry_date="2020-01"),
        _certification(expiry_date="not-a-date"),
    ]
    for cert in cases:
        found = _by_code(
            compute_quality_warnings(_with_cert(cert), today=TODAY), "certification_expired"
        )
        assert found == []


def test_expired_certification_check_defaults_to_the_current_date() -> None:
    contract = _with_cert(_certification(expiry_date="2000-01"))
    assert len(_by_code(compute_quality_warnings(contract), "certification_expired")) == 1


def test_expired_certification_respects_the_view_filter() -> None:
    view = TargetViewV1(id="v1", slug="data", display_name="Data", include_ids=["exp-1"])
    contract = _with_cert(_certification(expiry_date="2020-01")).model_copy(
        update={"views": {"data": view}}
    )
    filtered = compute_quality_warnings(contract, view_slug="data", today=TODAY)
    assert _by_code(filtered, "certification_expired") == []
