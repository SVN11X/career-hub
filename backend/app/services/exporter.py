from __future__ import annotations

import hashlib
import json
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel
from sqlmodel import Session, select

from app.contracts.profile_v1 import (
    AchievementV1,
    CertificationV1,
    EducationV1,
    ExperienceV1,
    IdentityV1,
    LanguageV1,
    ProfileContractV1,
    ProjectV1,
    SkillCatalogEntryV1,
    TargetViewV1,
    ViewIncludeByTypeV1,
)
from app.models import (
    Achievement,
    Certification,
    Education,
    Experience,
    ItemSkill,
    Profile,
    Project,
    Skill,
    TargetView,
    ViewSelection,
)

# About and the experience description limits were read from the LinkedIn editor counters on 2026-12-21.
# The headline and role title limits come from third-party guides (AuthoredUp, Evaboot). The editor shows
# no counter for them, and it accepted a 202 character headline.
LINKEDIN_HEADLINE_LIMIT = 220
LINKEDIN_ABOUT_LIMIT = 2600
LINKEDIN_ROLE_TITLE_LIMIT = 100
LINKEDIN_EXPERIENCE_DESCRIPTION_LIMIT = 2000

# Compared without case and accents. Edit this list to tune the weak-opener rule.
WEAK_ACHIEVEMENT_OPENERS = (
    "ayude",
    "apoye",
    "participe",
    "colabore en",
    "responsable de",
    "encargado de",
    "a cargo de",
    "trabaje en",
    "fui parte de",
    "helped",
    "assisted",
    "worked on",
    "responsible for",
    "participated in",
    "involved in",
)

PROJECT_STATUS_RANK: dict[str, int] = {"active": 0, "completed": 1, "archived": 2}
ITEM_TYPE_ORDER: dict[str, int] = {
    "experience": 0,
    "achievement": 1,
    "project": 2,
    "education": 3,
    "certification": 4,
    "skill": 5,
}


@dataclass(frozen=True)
class ExportBundle:
    contract: ProfileContractV1
    payload_dict: dict[str, Any]
    payload_json: str
    payload_hash: str


class QualityWarning(BaseModel):
    code: str
    severity: Literal["warning", "error"]
    section: str
    item_id: str | None = None
    message: str


def _date_desc_key(value: str | None, fallback: str = "0000-00") -> tuple[int, str]:
    """Return a descending-sortable tuple for YYYY-MM strings."""
    text = (value or fallback).strip()
    parts = text.split("-")
    try:
        year = int(parts[0])
        month = int(parts[1]) if len(parts) > 1 else 0
        return (-year, f"{99 - min(max(month, 0), 99):02d}")
    except ValueError:
        return (0, text)


def _format_utc_iso(dt: datetime | None = None) -> str:
    target = dt or datetime.now(UTC)
    if target.tzinfo is None:
        target = target.replace(tzinfo=UTC)
    return target.astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def serialize_contract_json(payload_dict: dict[str, Any]) -> str:
    """Serialize contract dictionary deterministically with sort_keys=True and indent=2."""
    return json.dumps(payload_dict, sort_keys=True, indent=2, ensure_ascii=False) + "\n"


def compute_payload_hash(payload_dict: dict[str, Any]) -> str:
    """Compute SHA-256 hash over canonical payload excluding generated_at."""
    hashable = {k: v for k, v in payload_dict.items() if k != "generated_at"}
    canonical = serialize_contract_json(hashable)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def ensure_default_profile(session: Session) -> Profile:
    """Return existing primary profile or create a clean empty local profile."""
    profile = session.exec(select(Profile).order_by(Profile.id)).first()
    if profile is not None:
        return profile
    profile = Profile(
        id="primary",
        full_name="",
        default_headline="",
        summary="",
        location="",
        email="",
        phone="",
        links_json="{}",
    )
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return profile


def compile_profile_contract(
    session: Session,
    *,
    generated_at: datetime | None = None,
) -> ExportBundle:
    """Compile all relational career entities into a deterministic ProfileContractV1."""
    profile = ensure_default_profile(session)

    skills = list(session.exec(select(Skill)).all())
    skill_by_id = {skill.id: skill for skill in skills}

    item_skills = list(session.exec(select(ItemSkill)).all())
    skill_names_by_item: dict[tuple[str, str], list[str]] = defaultdict(list)
    for link in item_skills:
        skill_obj = skill_by_id.get(link.skill_id)
        if skill_obj is not None:
            skill_names_by_item[(link.item_type, link.item_id)].append(skill_obj.name)
    for key, values in skill_names_by_item.items():
        skill_names_by_item[key] = sorted(set(values), key=str.lower)

    achievements = list(session.exec(select(Achievement)).all())
    achievements_by_parent: dict[tuple[str, str], list[Achievement]] = defaultdict(list)
    for ach in achievements:
        achievements_by_parent[(ach.parent_type, ach.parent_id)].append(ach)

    def build_achievements(parent_type: str, parent_id: str) -> list[AchievementV1]:
        items = sorted(
            achievements_by_parent.get((parent_type, parent_id), []),
            key=lambda a: (-a.priority_weight, a.id),
        )
        return [
            AchievementV1(
                id=a.id,
                action_text=a.action_text,
                metric_value=a.metric_value,
                impact_summary=a.impact_summary,
                priority_weight=a.priority_weight,
                achieved_on=a.achieved_on,
                skills=skill_names_by_item.get(("achievement", a.id), []),
            )
            for a in items
        ]

    experiences_raw = list(
        session.exec(select(Experience).where(Experience.profile_id == profile.id)).all()
    )
    experiences_sorted = sorted(
        experiences_raw,
        key=lambda e: (
            0 if e.is_current else 1,
            _date_desc_key(e.end_date, "9999-12" if e.is_current else "0000-00"),
            _date_desc_key(e.start_date),
            e.id,
        ),
    )
    experiences_v1 = [
        ExperienceV1(
            id=e.id,
            company=e.company,
            role_title=e.role_title,
            employment_type=e.employment_type,
            location=e.location,
            start_date=e.start_date,
            end_date=e.end_date,
            is_current=e.is_current,
            short_context=e.short_context,
            achievements=build_achievements("experience", e.id),
        )
        for e in experiences_sorted
    ]

    projects_raw = list(session.exec(select(Project).where(Project.profile_id == profile.id)).all())
    projects_sorted = sorted(
        projects_raw,
        key=lambda p: (
            0 if p.is_featured_github else 1,
            PROJECT_STATUS_RANK.get(p.status, 99),
            p.name.lower(),
            p.id,
        ),
    )
    projects_v1 = [
        ProjectV1(
            id=p.id,
            name=p.name,
            tagline=p.tagline,
            description=p.description,
            repo_url=p.repo_url,
            demo_url=p.demo_url,
            status=p.status,  # type: ignore[arg-type]
            is_featured_github=p.is_featured_github,
            skills=skill_names_by_item.get(("project", p.id), []),
            achievements=build_achievements("project", p.id),
        )
        for p in projects_sorted
    ]

    education_raw = list(
        session.exec(select(Education).where(Education.profile_id == profile.id)).all()
    )
    education_sorted = sorted(
        education_raw,
        key=lambda ed: (
            _date_desc_key(ed.end_date, "9999-12"),
            _date_desc_key(ed.start_date),
            ed.id,
        ),
    )
    education_v1 = [
        EducationV1(
            id=ed.id,
            institution=ed.institution,
            degree=ed.degree,
            field_of_study=ed.field_of_study,
            start_date=ed.start_date,
            end_date=ed.end_date,
            thesis_title=ed.thesis_title,
            honors=ed.honors,
        )
        for ed in education_sorted
    ]

    certifications_raw = list(
        session.exec(select(Certification).where(Certification.profile_id == profile.id)).all()
    )
    certifications_sorted = sorted(
        certifications_raw,
        key=lambda c: (_date_desc_key(c.issue_date), c.id),
    )
    certifications_v1 = [
        CertificationV1(
            id=c.id,
            name=c.name,
            issuer=c.issuer,
            issue_date=c.issue_date,
            expiry_date=c.expiry_date,
            credential_id=c.credential_id,
            credential_url=c.credential_url,
            status=c.status,  # type: ignore[arg-type]
            cost=c.cost,  # type: ignore[arg-type]
            skills=skill_names_by_item.get(("certification", c.id), []),
        )
        for c in certifications_sorted
    ]

    skills_sorted = sorted(
        skills,
        key=lambda s: (s.category, -s.proficiency, s.name.lower(), s.id),
    )
    skills_catalog_v1 = [
        SkillCatalogEntryV1(
            id=s.id,
            name=s.name,
            category=s.category,  # type: ignore[arg-type]
            proficiency=s.proficiency,
            aliases=s.get_aliases(),
        )
        for s in skills_sorted
    ]

    valid_ids_by_type: dict[str, set[str]] = {
        "experience": {e.id for e in experiences_v1},
        "achievement": {a.id for exp in experiences_v1 for a in exp.achievements}
        | {a.id for proj in projects_v1 for a in proj.achievements},
        "project": {p.id for p in projects_v1},
        "education": {ed.id for ed in education_v1},
        "certification": {c.id for c in certifications_v1},
        "skill": {s.id for s in skills_catalog_v1},
    }

    views_raw = sorted(session.exec(select(TargetView)).all(), key=lambda v: (v.slug, v.id))
    selections_raw = list(session.exec(select(ViewSelection)).all())
    selections_by_view: dict[str, list[ViewSelection]] = defaultdict(list)
    for sel in selections_raw:
        selections_by_view[sel.view_id].append(sel)

    views_map: dict[str, TargetViewV1] = {}
    for view in views_raw:
        visible_sels = [
            s
            for s in selections_by_view.get(view.id, [])
            if s.is_visible and s.item_id in valid_ids_by_type.get(s.item_type, set())
        ]
        visible_sels.sort(
            key=lambda s: (
                s.sort_order,
                ITEM_TYPE_ORDER.get(s.item_type, 99),
                s.item_id,
            )
        )

        include_ids: list[str] = []
        seen_ids: set[str] = set()
        grouped: dict[str, list[str]] = {
            "experience": [],
            "achievement": [],
            "project": [],
            "education": [],
            "certification": [],
            "skill": [],
        }
        for sel in visible_sels:
            if sel.item_id not in seen_ids:
                include_ids.append(sel.item_id)
                seen_ids.add(sel.item_id)
            if sel.item_type in grouped:
                grouped[sel.item_type].append(sel.item_id)

        views_map[view.slug] = TargetViewV1(
            id=view.id,
            slug=view.slug,
            display_name=view.display_name,
            custom_headline=view.custom_headline,
            custom_summary=view.custom_summary,
            cv_template=view.cv_template,
            is_default=view.is_default,
            include_ids=include_ids,
            include_ids_by_type=ViewIncludeByTypeV1(
                experiences=grouped["experience"],
                achievements=grouped["achievement"],
                projects=grouped["project"],
                education=grouped["education"],
                certifications=grouped["certification"],
                skills=grouped["skill"],
            ),
        )

    contract = ProfileContractV1(
        schema_version="1.0.0",
        generated_at=_format_utc_iso(generated_at),
        identity=IdentityV1(
            id=profile.id,
            full_name=profile.full_name,
            default_headline=profile.default_headline,
            summary=profile.summary,
            location=profile.location,
            email=profile.email,
            phone=profile.phone,
            links=dict(sorted(profile.get_links().items())),
            languages=[LanguageV1(**item) for item in profile.get_languages()],
        ),
        experiences=experiences_v1,
        projects=projects_v1,
        education=education_v1,
        certifications=certifications_v1,
        skills_catalog=skills_catalog_v1,
        views=views_map,
    )

    payload_dict = contract.model_dump(mode="json")
    payload_json = serialize_contract_json(payload_dict)
    payload_hash = compute_payload_hash(payload_dict)

    return ExportBundle(
        contract=contract,
        payload_dict=payload_dict,
        payload_json=payload_json,
        payload_hash=payload_hash,
    )


def _is_valid_http_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def _is_past(expiry_date: str | None, today: date) -> bool:
    """True when a YYYY-MM or YYYY-MM-DD date is before today. A month counts until its last day."""
    if not expiry_date:
        return False
    parts = expiry_date.strip().split("-")
    try:
        year, month = int(parts[0]), int(parts[1])
        if len(parts) == 3:
            return date(year, month, int(parts[2])) < today
        return (year, month) < (today.year, today.month)
    except (ValueError, IndexError):
        return False


def _fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text.strip().lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _starts_with_weak_opener(action_text: str) -> bool:
    folded = _fold(action_text)
    return any(
        folded == opener or folded.startswith(opener + " ") for opener in WEAK_ACHIEVEMENT_OPENERS
    )


def _linkedin_experience_description(exp: ExperienceV1, achievements: list[AchievementV1]) -> str:
    """Text pasted into LinkedIn's description field: context plus bullets, no header or location."""
    # diff_engine imports this module, so the bullet formatter is imported on use.
    from app.services.diff_engine import _format_achievement_bullet

    lines = [exp.short_context.strip()] if exp.short_context.strip() else []
    lines.extend(_format_achievement_bullet(a.model_dump()) for a in achievements)
    return "\n".join(lines)


def compute_quality_warnings(
    contract: ProfileContractV1,
    view_slug: str | None = None,
    today: date | None = None,
) -> list[QualityWarning]:
    """Run content & structural quality checks for the PreviewPane.

    `today` defaults to the current UTC date and exists so tests can fix the clock.
    """
    current_date = today or datetime.now(UTC).date()
    warnings: list[QualityWarning] = []

    if not contract.identity.full_name.strip():
        warnings.append(
            QualityWarning(
                code="missing_full_name",
                severity="error",
                section="identity",
                message="El perfil no tiene nombre completo definido.",
            )
        )
    if not contract.identity.default_headline.strip():
        warnings.append(
            QualityWarning(
                code="missing_headline",
                severity="warning",
                section="identity",
                message="Falta el titular profesional por defecto.",
            )
        )
    if not contract.identity.summary.strip():
        warnings.append(
            QualityWarning(
                code="missing_summary",
                severity="warning",
                section="identity",
                message="El resumen profesional (Acerca de) está vacío.",
            )
        )
    if not contract.identity.email.strip() or "@" not in contract.identity.email:
        warnings.append(
            QualityWarning(
                code="invalid_email",
                severity="warning",
                section="identity",
                message="El email de contacto está ausente o tiene formato inválido.",
            )
        )

    headline_length = len(contract.identity.default_headline)
    if headline_length > LINKEDIN_HEADLINE_LIMIT:
        warnings.append(
            QualityWarning(
                code="linkedin_headline_too_long",
                severity="warning",
                section="identity",
                message=(
                    f"El titular tiene {headline_length} caracteres y LinkedIn permite "
                    f"{LINKEDIN_HEADLINE_LIMIT}."
                ),
            )
        )
    about_length = len(contract.identity.summary)
    if about_length > LINKEDIN_ABOUT_LIMIT:
        warnings.append(
            QualityWarning(
                code="linkedin_about_too_long",
                severity="warning",
                section="identity",
                message=(
                    f"El resumen (Acerca de) tiene {about_length} caracteres y LinkedIn permite "
                    f"{LINKEDIN_ABOUT_LIMIT}."
                ),
            )
        )

    for link_key, url in contract.identity.links.items():
        if url and not _is_valid_http_url(url):
            warnings.append(
                QualityWarning(
                    code="invalid_profile_url",
                    severity="error",
                    section="identity",
                    item_id=link_key,
                    message=f"Un enlace del perfil no es válido ({url}). Debe iniciar con http:// o https://.",
                )
            )

    active_view = contract.views.get(view_slug) if view_slug else None
    # A view without a selection means the whole profile, as in cv-generator.
    included_set = set(active_view.include_ids) if active_view and active_view.include_ids else None

    for exp in contract.experiences:
        if included_set is not None and exp.id not in included_set:
            continue
        visible_achievements = (
            [a for a in exp.achievements if a.id in included_set]
            if included_set is not None
            else exp.achievements
        )
        if len(exp.role_title) > LINKEDIN_ROLE_TITLE_LIMIT:
            warnings.append(
                QualityWarning(
                    code="linkedin_role_title_too_long",
                    severity="warning",
                    section="experiences",
                    item_id=exp.id,
                    message=(
                        f"El cargo '{exp.role_title[:40]}...' tiene {len(exp.role_title)} caracteres "
                        f"y LinkedIn permite {LINKEDIN_ROLE_TITLE_LIMIT}."
                    ),
                )
            )
        for ach in visible_achievements:
            if not (ach.metric_value or "").strip() and not any(
                ch.isdigit() for ch in f"{ach.action_text} {ach.impact_summary or ''}"
            ):
                warnings.append(
                    QualityWarning(
                        code="achievement_no_metric",
                        severity="warning",
                        section="experiences",
                        item_id=ach.id,
                        message=(
                            f"El logro '{ach.action_text[:60]}' de '{exp.role_title} @ {exp.company}' "
                            "no tiene métrica ni cifra."
                        ),
                    )
                )
            if _starts_with_weak_opener(ach.action_text):
                warnings.append(
                    QualityWarning(
                        code="achievement_weak_opener",
                        severity="warning",
                        section="experiences",
                        item_id=ach.id,
                        message=(
                            f"El logro '{ach.action_text[:60]}' de '{exp.role_title} @ {exp.company}' "
                            "empieza con un verbo débil. Usa un verbo de acción concreto."
                        ),
                    )
                )
        description_length = len(_linkedin_experience_description(exp, visible_achievements))
        if description_length > LINKEDIN_EXPERIENCE_DESCRIPTION_LIMIT:
            warnings.append(
                QualityWarning(
                    code="linkedin_experience_description_too_long",
                    severity="warning",
                    section="experiences",
                    item_id=exp.id,
                    message=(
                        f"La descripción de '{exp.role_title} @ {exp.company}' tiene "
                        f"{description_length} caracteres y LinkedIn permite "
                        f"{LINKEDIN_EXPERIENCE_DESCRIPTION_LIMIT}."
                    ),
                )
            )
        if not visible_achievements:
            warnings.append(
                QualityWarning(
                    code="experience_no_achievements",
                    severity="warning",
                    section="experiences",
                    item_id=exp.id,
                    message=f"La experiencia '{exp.role_title} @ {exp.company}' no tiene logros visibles.",
                )
            )
        elif len(visible_achievements) > 6:
            warnings.append(
                QualityWarning(
                    code="experience_too_many_bullets",
                    severity="warning",
                    section="experiences",
                    item_id=exp.id,
                    message=(
                        f"'{exp.role_title} @ {exp.company}' tiene {len(visible_achievements)} bullets "
                        "visibles (recomendado máximo 6 por cargo)."
                    ),
                )
            )

    for proj in contract.projects:
        if included_set is not None and proj.id not in included_set:
            continue
        if proj.repo_url and not _is_valid_http_url(proj.repo_url):
            warnings.append(
                QualityWarning(
                    code="invalid_project_repo_url",
                    severity="error",
                    section="projects",
                    item_id=proj.id,
                    message=f"Proyecto '{proj.name}': repo_url inválida ({proj.repo_url}).",
                )
            )
        if proj.demo_url and not _is_valid_http_url(proj.demo_url):
            warnings.append(
                QualityWarning(
                    code="invalid_project_demo_url",
                    severity="error",
                    section="projects",
                    item_id=proj.id,
                    message=f"Proyecto '{proj.name}': demo_url inválida ({proj.demo_url}).",
                )
            )

    for cert in contract.certifications:
        if included_set is not None and cert.id not in included_set:
            continue
        if cert.credential_url and not _is_valid_http_url(cert.credential_url):
            warnings.append(
                QualityWarning(
                    code="invalid_certification_url",
                    severity="error",
                    section="certifications",
                    item_id=cert.id,
                    message=f"Certificación '{cert.name}': credential_url inválida ({cert.credential_url}).",
                )
            )
        if cert.status == "active" and _is_past(cert.expiry_date, current_date):
            warnings.append(
                QualityWarning(
                    code="certification_expired",
                    severity="warning",
                    section="certifications",
                    item_id=cert.id,
                    message=(
                        f"Certificación '{cert.name}' figura como activa pero venció "
                        f"({cert.expiry_date})."
                    ),
                )
            )

    return warnings
