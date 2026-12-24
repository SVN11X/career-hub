from __future__ import annotations

import re
from collections import defaultdict

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, delete, select

from app.models import (
    VALID_SKILL_CATEGORIES,
    Achievement,
    ItemSkill,
    Skill,
    generate_id,
)

# LinkedIn exports some periods with the year only, so a year alone is valid.
PERIOD_DATE_RE = re.compile(r"\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?", re.ASCII)


class SkillBrief(BaseModel):
    id: str
    name: str
    category: str


class AchievementPayload(BaseModel):
    id: str | None = None
    action_text: str = Field(min_length=1)
    metric_value: str | None = None
    impact_summary: str | None = None
    priority_weight: int = 0
    achieved_on: str | None = Field(
        default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$"
    )
    skill_ids: list[str] = Field(default_factory=list)
    skill_names: list[str] = Field(default_factory=list)


class AchievementRead(BaseModel):
    id: str
    parent_type: str
    parent_id: str
    action_text: str
    metric_value: str | None
    impact_summary: str | None
    priority_weight: int
    achieved_on: str | None = None
    skills: list[SkillBrief] = Field(default_factory=list)


class ReorderRequest(BaseModel):
    ids: list[str] = Field(min_length=1)


def resolve_or_create_skill_ids(
    session: Session,
    *,
    skill_ids: list[str] | None = None,
    skill_names: list[str] | None = None,
) -> list[str]:
    """Resolve existing skill IDs and find-or-create skills by name (case-insensitive)."""
    all_skills = list(session.exec(select(Skill)).all())
    by_id = {s.id: s for s in all_skills}
    by_lower_name = {s.name.strip().lower(): s for s in all_skills}

    resolved: list[str] = []
    seen: set[str] = set()

    for sid in skill_ids or []:
        if sid not in by_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Skill no encontrada: {sid}",
            )
        if sid not in seen:
            resolved.append(sid)
            seen.add(sid)

    for raw_name in skill_names or []:
        clean_name = raw_name.strip()
        if not clean_name:
            continue
        lower = clean_name.lower()
        existing = by_lower_name.get(lower)
        if existing is None:
            new_skill = Skill(
                id=generate_id(),
                name=clean_name,
                category="tool",
                proficiency=3,
                aliases_json="[]",
            )
            session.add(new_skill)
            session.flush()
            by_id[new_skill.id] = new_skill
            by_lower_name[lower] = new_skill
            existing = new_skill
        if existing.id not in seen:
            resolved.append(existing.id)
            seen.add(existing.id)

    return resolved


def sync_item_skills(
    session: Session,
    *,
    item_type: str,
    item_id: str,
    skill_ids: list[str] | None = None,
    skill_names: list[str] | None = None,
) -> list[SkillBrief]:
    """Replace all ItemSkill links for a given (item_type, item_id)."""
    resolved_ids = resolve_or_create_skill_ids(
        session,
        skill_ids=skill_ids,
        skill_names=skill_names,
    )
    session.exec(
        delete(ItemSkill).where(
            ItemSkill.item_type == item_type,
            ItemSkill.item_id == item_id,
        )
    )
    session.flush()

    for sid in resolved_ids:
        session.add(ItemSkill(item_type=item_type, item_id=item_id, skill_id=sid))
    session.flush()

    return get_skills_for_item(session, item_type=item_type, item_id=item_id)


def load_skills_map(session: Session, *, item_type: str) -> dict[str, list[SkillBrief]]:
    """Batch-load SkillBrief lists grouped by item_id for an item_type."""
    skills = {s.id: s for s in session.exec(select(Skill)).all()}
    links = list(session.exec(select(ItemSkill).where(ItemSkill.item_type == item_type)).all())
    grouped: dict[str, list[SkillBrief]] = defaultdict(list)
    for link in links:
        skill = skills.get(link.skill_id)
        if skill is not None:
            grouped[link.item_id].append(
                SkillBrief(id=skill.id, name=skill.name, category=skill.category)
            )
    for briefs in grouped.values():
        briefs.sort(key=lambda s: s.name.lower())
    return grouped


def get_skills_for_item(session: Session, *, item_type: str, item_id: str) -> list[SkillBrief]:
    links = list(
        session.exec(
            select(ItemSkill).where(
                ItemSkill.item_type == item_type,
                ItemSkill.item_id == item_id,
            )
        ).all()
    )
    if not links:
        return []
    skill_ids = [link.skill_id for link in links]
    skills = list(session.exec(select(Skill).where(Skill.id.in_(skill_ids))).all())  # type: ignore[attr-defined]
    briefs = [SkillBrief(id=s.id, name=s.name, category=s.category) for s in skills]
    briefs.sort(key=lambda s: s.name.lower())
    return briefs


def build_achievement_read(
    ach: Achievement,
    skills_by_ach: dict[str, list[SkillBrief]],
) -> AchievementRead:
    return AchievementRead(
        id=ach.id,
        parent_type=ach.parent_type,
        parent_id=ach.parent_id,
        action_text=ach.action_text,
        metric_value=ach.metric_value,
        impact_summary=ach.impact_summary,
        priority_weight=ach.priority_weight,
        achieved_on=ach.achieved_on,
        skills=skills_by_ach.get(ach.id, []),
    )


def period_date(value: str) -> str:
    """The date of a period without outer spaces. Raises 422 when the format is wrong."""
    text = value.strip()
    if not PERIOD_DATE_RE.fullmatch(text):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Fecha inválida '{text}'. Usa el formato AAAA-MM, por ejemplo 2024-07.",
        )
    return text


def optional_period_date(value: str | None) -> str | None:
    return period_date(value) if value and value.strip() else None


def validate_skill_category(category: str) -> str:
    if category not in VALID_SKILL_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Categoría inválida '{category}'. Valores permitidos: {sorted(VALID_SKILL_CATEGORIES)}",
        )
    return category
