from __future__ import annotations

import json
from typing import Any

from app.contracts.profile_v1 import (
    AchievementV1,
    ProfileContractV1,
    SkillCatalogEntryV1,
)
from app.services.diff_engine import _format_achievement_bullet

JSON_RESUME_SCHEMA_URL = (
    "https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json"
)

NETWORK_NAMES: dict[str, str] = {
    "linkedin": "LinkedIn",
    "github": "GitHub",
    "microsoft_learn": "Microsoft Learn",
    "kaggle": "Kaggle",
    "huggingface": "Hugging Face",
    "orcid": "ORCID",
    "google_scholar": "Google Scholar",
}

PROFICIENCY_LEVELS: dict[int, str] = {
    1: "Beginner",
    2: "Basic",
    3: "Intermediate",
    4: "Advanced",
    5: "Expert",
}


def _prune(value: Any) -> Any:
    """Drop empty strings, None, empty lists and empty objects, recursively."""
    if isinstance(value, dict):
        cleaned = {k: _prune(v) for k, v in value.items()}
        return {k: v for k, v in cleaned.items() if v not in ("", None, [], {})}
    if isinstance(value, list):
        cleaned_list = [_prune(v) for v in value]
        return [v for v in cleaned_list if v not in ("", None, [], {})]
    return value


def _order_by_ids[T: Any](items: list[T], ids: list[str]) -> list[T]:
    index = {item_id: pos for pos, item_id in enumerate(ids)}
    return sorted((i for i in items if i.id in index), key=lambda i: index[i.id])


def _full_date(value: str) -> str:
    """Certificate dates must be YYYY-MM-DD in the schema, so pad a month to its first day."""
    return f"{value}-01" if len(value) == 7 else value


def _highlights(achievements: list[AchievementV1]) -> list[str]:
    bullets = [_format_achievement_bullet(a.model_dump()) for a in achievements]
    return [b.removeprefix("- ") for b in bullets]


def _basics(contract: ProfileContractV1, headline: str, summary: str) -> dict[str, Any]:
    identity = contract.identity
    links = identity.links
    profiles = [
        {"network": NETWORK_NAMES.get(key, key.replace("_", " ").title()), "url": url}
        for key, url in links.items()
        if key != "portfolio"
    ]
    return {
        "name": identity.full_name,
        "label": headline,
        "email": identity.email,
        "phone": identity.phone,
        "summary": summary,
        "location": {"address": identity.location},
        "url": links.get("portfolio"),
        "profiles": profiles,
    }


def _skill_entry(skill: SkillCatalogEntryV1) -> dict[str, Any]:
    return {
        "name": skill.name,
        "level": PROFICIENCY_LEVELS[skill.proficiency],
        "keywords": skill.aliases,
    }


def build_json_resume(
    contract: ProfileContractV1,
    view_slug: str | None = None,
) -> dict[str, Any]:
    """Map a ProfileContractV1 to a JSON Resume 1.0.0 document.

    With a view slug, the view's headline, summary, selection and order apply.
    Raises KeyError when the slug is not in the contract.
    """
    identity = contract.identity
    view = contract.views[view_slug] if view_slug else None
    headline = (view and view.custom_headline) or identity.default_headline
    summary = (view and view.custom_summary) or identity.summary

    # A view without a selection means the whole profile, as in cv-generator.
    if view is None or not view.include_ids:
        experiences = contract.experiences
        projects = [p for p in contract.projects if view is None or p.status != "archived"]
        education = contract.education
        certifications = [
            c for c in contract.certifications if view is None or c.status != "expired"
        ]
        skills = contract.skills_catalog
        achievement_ids: list[str] | None = None
    else:
        by_type = view.include_ids_by_type
        experiences = _order_by_ids(contract.experiences, by_type.experiences)
        projects = _order_by_ids(contract.projects, by_type.projects)
        education = _order_by_ids(contract.education, by_type.education)
        certifications = _order_by_ids(contract.certifications, by_type.certifications)
        skills = _order_by_ids(contract.skills_catalog, by_type.skills)
        achievement_ids = by_type.achievements

    def visible(achs: list[AchievementV1]) -> list[AchievementV1]:
        return achs if achievement_ids is None else _order_by_ids(achs, achievement_ids)

    document = {
        "$schema": JSON_RESUME_SCHEMA_URL,
        "basics": _basics(contract, headline, summary),
        "work": [
            {
                "name": e.company,
                "position": e.role_title,
                "location": e.location,
                "startDate": e.start_date,
                "endDate": None if e.is_current else e.end_date,
                "summary": e.short_context,
                "highlights": _highlights(visible(e.achievements)),
            }
            for e in experiences
        ],
        "projects": [
            {
                "name": p.name,
                "description": p.description or p.tagline,
                "highlights": _highlights(visible(p.achievements)),
                "keywords": p.skills,
                "url": p.demo_url or p.repo_url,
            }
            for p in projects
        ],
        "education": [
            {
                "institution": ed.institution,
                "area": ed.field_of_study,
                "studyType": ed.degree,
                "startDate": ed.start_date,
                "endDate": ed.end_date,
            }
            for ed in education
        ],
        "certificates": [
            {
                "name": c.name,
                "date": _full_date(c.issue_date),
                "issuer": c.issuer,
                "url": c.credential_url,
            }
            for c in certifications
        ],
        "skills": [_skill_entry(s) for s in skills],
        "languages": [
            {"language": lang.name, "fluency": "Native" if lang.level == "native" else lang.level}
            for lang in identity.languages
        ],
        "meta": {"version": "v1.0.0"},
    }
    return _prune(document)


def serialize_json_resume(document: dict[str, Any]) -> str:
    """Serialize deterministically: same input gives byte-identical text."""
    return json.dumps(document, indent=2, ensure_ascii=False) + "\n"
