from __future__ import annotations

from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.api import (
    AchievementPayload,
    AchievementRead,
    ReorderRequest,
    build_achievement_read,
    get_skills_for_item,
    load_skills_map,
    sync_item_skills,
)
from app.db import get_session
from app.models import (
    Achievement,
    Experience,
    delete_achievement_cascade,
    delete_experience_cascade,
    generate_id,
)
from app.services.exporter import ensure_default_profile

router = APIRouter(prefix="/api/experiences", tags=["experiences"])


class ExperiencePayload(BaseModel):
    id: str | None = None
    company: str = Field(min_length=1)
    role_title: str = Field(min_length=1)
    employment_type: str = "full_time"
    location: str = ""
    start_date: str = Field(min_length=4)
    end_date: str | None = None
    is_current: bool = False
    short_context: str = ""


class ExperienceRead(BaseModel):
    id: str
    profile_id: str
    company: str
    role_title: str
    employment_type: str
    location: str
    start_date: str
    end_date: str | None
    is_current: bool
    short_context: str
    achievements: list[AchievementRead] = Field(default_factory=list)


def _load_experience_read(session: Session, exp: Experience) -> ExperienceRead:
    achs = list(
        session.exec(
            select(Achievement).where(
                Achievement.parent_type == "experience",
                Achievement.parent_id == exp.id,
            )
        ).all()
    )
    achs.sort(key=lambda a: (-a.priority_weight, a.id))
    skills_by_ach = load_skills_map(session, item_type="achievement")
    return ExperienceRead(
        id=exp.id,
        profile_id=exp.profile_id,
        company=exp.company,
        role_title=exp.role_title,
        employment_type=exp.employment_type,
        location=exp.location,
        start_date=exp.start_date,
        end_date=exp.end_date,
        is_current=exp.is_current,
        short_context=exp.short_context,
        achievements=[build_achievement_read(a, skills_by_ach) for a in achs],
    )


@router.get("", response_model=list[ExperienceRead])
def list_experiences(session: Session = Depends(get_session)) -> list[ExperienceRead]:
    profile = ensure_default_profile(session)
    experiences = list(
        session.exec(select(Experience).where(Experience.profile_id == profile.id)).all()
    )
    # Sort descending by current/end_date/start_date, ascending by id
    experiences.sort(
        key=lambda e: (
            0 if e.is_current else 1,
            -(
                int((e.end_date or ("9999-12" if e.is_current else "0000-00")).replace("-", "")[:6])
                if (e.end_date or "0000-00").replace("-", "")[:6].isdigit()
                else 0
            ),
            -(
                int(e.start_date.replace("-", "")[:6])
                if e.start_date.replace("-", "")[:6].isdigit()
                else 0
            ),
            e.id,
        )
    )

    all_achs = list(
        session.exec(select(Achievement).where(Achievement.parent_type == "experience")).all()
    )
    achs_by_exp: dict[str, list[Achievement]] = defaultdict(list)
    for ach in all_achs:
        achs_by_exp[ach.parent_id].append(ach)

    skills_by_ach = load_skills_map(session, item_type="achievement")

    result: list[ExperienceRead] = []
    for exp in experiences:
        sorted_achs = sorted(achs_by_exp.get(exp.id, []), key=lambda a: (-a.priority_weight, a.id))
        result.append(
            ExperienceRead(
                id=exp.id,
                profile_id=exp.profile_id,
                company=exp.company,
                role_title=exp.role_title,
                employment_type=exp.employment_type,
                location=exp.location,
                start_date=exp.start_date,
                end_date=exp.end_date,
                is_current=exp.is_current,
                short_context=exp.short_context,
                achievements=[build_achievement_read(a, skills_by_ach) for a in sorted_achs],
            )
        )
    return result


@router.post("", response_model=ExperienceRead, status_code=status.HTTP_201_CREATED)
def create_experience(
    payload: ExperiencePayload,
    session: Session = Depends(get_session),
) -> ExperienceRead:
    profile = ensure_default_profile(session)
    exp = Experience(
        id=payload.id or generate_id(),
        profile_id=profile.id,
        company=payload.company.strip(),
        role_title=payload.role_title.strip(),
        employment_type=payload.employment_type.strip() or "full_time",
        location=payload.location.strip(),
        start_date=payload.start_date.strip(),
        end_date=None
        if payload.is_current
        else (payload.end_date.strip() if payload.end_date else None),
        is_current=payload.is_current,
        short_context=payload.short_context.strip(),
    )
    session.add(exp)
    session.commit()
    session.refresh(exp)
    return _load_experience_read(session, exp)


@router.get("/{experience_id}", response_model=ExperienceRead)
def get_experience(
    experience_id: str,
    session: Session = Depends(get_session),
) -> ExperienceRead:
    exp = session.get(Experience, experience_id)
    if exp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Experiencia no encontrada."
        )
    return _load_experience_read(session, exp)


@router.put("/{experience_id}", response_model=ExperienceRead)
def update_experience(
    experience_id: str,
    payload: ExperiencePayload,
    session: Session = Depends(get_session),
) -> ExperienceRead:
    exp = session.get(Experience, experience_id)
    if exp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Experiencia no encontrada."
        )
    exp.company = payload.company.strip()
    exp.role_title = payload.role_title.strip()
    exp.employment_type = payload.employment_type.strip() or "full_time"
    exp.location = payload.location.strip()
    exp.start_date = payload.start_date.strip()
    exp.is_current = payload.is_current
    exp.end_date = (
        None if payload.is_current else (payload.end_date.strip() if payload.end_date else None)
    )
    exp.short_context = payload.short_context.strip()
    session.add(exp)
    session.commit()
    session.refresh(exp)
    return _load_experience_read(session, exp)


@router.delete("/{experience_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_experience(
    experience_id: str,
    session: Session = Depends(get_session),
) -> Response:
    deleted = delete_experience_cascade(session, experience_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Experiencia no encontrada."
        )
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{experience_id}/achievements",
    response_model=AchievementRead,
    status_code=status.HTTP_201_CREATED,
)
def create_experience_achievement(
    experience_id: str,
    payload: AchievementPayload,
    session: Session = Depends(get_session),
) -> AchievementRead:
    exp = session.get(Experience, experience_id)
    if exp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Experiencia no encontrada."
        )

    ach = Achievement(
        id=payload.id or generate_id(),
        parent_type="experience",
        parent_id=experience_id,
        action_text=payload.action_text.strip(),
        metric_value=payload.metric_value.strip() if payload.metric_value else None,
        impact_summary=payload.impact_summary.strip() if payload.impact_summary else None,
        priority_weight=payload.priority_weight,
        achieved_on=payload.achieved_on,
    )
    session.add(ach)
    session.flush()
    skills = sync_item_skills(
        session,
        item_type="achievement",
        item_id=ach.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(ach)
    return AchievementRead(
        id=ach.id,
        parent_type=ach.parent_type,
        parent_id=ach.parent_id,
        action_text=ach.action_text,
        metric_value=ach.metric_value,
        impact_summary=ach.impact_summary,
        priority_weight=ach.priority_weight,
        achieved_on=ach.achieved_on,
        skills=skills,
    )


@router.put(
    "/{experience_id}/achievements/reorder",
    response_model=list[AchievementRead],
)
def reorder_experience_achievements(
    experience_id: str,
    payload: ReorderRequest,
    session: Session = Depends(get_session),
) -> list[AchievementRead]:
    exp = session.get(Experience, experience_id)
    if exp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Experiencia no encontrada."
        )

    achs = list(
        session.exec(
            select(Achievement).where(
                Achievement.parent_type == "experience",
                Achievement.parent_id == experience_id,
            )
        ).all()
    )
    ach_map = {a.id: a for a in achs}
    total = len(payload.ids)
    for idx, ach_id in enumerate(payload.ids):
        ach = ach_map.get(ach_id)
        if ach is not None:
            ach.priority_weight = (total - idx) * 10
            session.add(ach)
    session.commit()
    return _load_experience_read(session, exp).achievements


@router.put(
    "/{experience_id}/achievements/{achievement_id}",
    response_model=AchievementRead,
)
def update_experience_achievement(
    experience_id: str,
    achievement_id: str,
    payload: AchievementPayload,
    session: Session = Depends(get_session),
) -> AchievementRead:
    ach = session.get(Achievement, achievement_id)
    if ach is None or ach.parent_type != "experience" or ach.parent_id != experience_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Logro no encontrado.")

    ach.action_text = payload.action_text.strip()
    ach.metric_value = payload.metric_value.strip() if payload.metric_value else None
    ach.impact_summary = payload.impact_summary.strip() if payload.impact_summary else None
    ach.priority_weight = payload.priority_weight
    ach.achieved_on = payload.achieved_on
    session.add(ach)
    skills = sync_item_skills(
        session,
        item_type="achievement",
        item_id=ach.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(ach)
    return AchievementRead(
        id=ach.id,
        parent_type=ach.parent_type,
        parent_id=ach.parent_id,
        action_text=ach.action_text,
        metric_value=ach.metric_value,
        impact_summary=ach.impact_summary,
        priority_weight=ach.priority_weight,
        achieved_on=ach.achieved_on,
        skills=skills or get_skills_for_item(session, item_type="achievement", item_id=ach.id),
    )


@router.delete(
    "/{experience_id}/achievements/{achievement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_experience_achievement(
    experience_id: str,
    achievement_id: str,
    session: Session = Depends(get_session),
) -> Response:
    ach = session.get(Achievement, achievement_id)
    if ach is None or ach.parent_type != "experience" or ach.parent_id != experience_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Logro no encontrado.")
    delete_achievement_cascade(session, achievement_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
