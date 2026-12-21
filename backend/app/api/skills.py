from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.api import validate_skill_category
from app.db import get_session
from app.models import Skill, delete_skill_cascade, generate_id

router = APIRouter(prefix="/api/skills", tags=["skills"])


class SkillCreate(BaseModel):
    id: str | None = None
    name: str = Field(min_length=1)
    category: str = "tool"
    proficiency: int = Field(default=3, ge=1, le=5)
    aliases: list[str] = Field(default_factory=list)


class SkillUpdate(BaseModel):
    name: str = Field(min_length=1)
    category: str = "tool"
    proficiency: int = Field(default=3, ge=1, le=5)
    aliases: list[str] = Field(default_factory=list)


class SkillRead(BaseModel):
    id: str
    name: str
    category: str
    proficiency: int
    aliases: list[str]


def _to_read(skill: Skill) -> SkillRead:
    return SkillRead(
        id=skill.id,
        name=skill.name,
        category=skill.category,
        proficiency=skill.proficiency,
        aliases=skill.get_aliases(),
    )


@router.get("", response_model=list[SkillRead])
def list_skills(session: Session = Depends(get_session)) -> list[SkillRead]:
    skills = list(session.exec(select(Skill)).all())
    skills.sort(key=lambda s: (s.category, -s.proficiency, s.name.lower(), s.id))
    return [_to_read(s) for s in skills]


@router.post("", response_model=SkillRead, status_code=status.HTTP_201_CREATED)
def create_skill(
    payload: SkillCreate,
    session: Session = Depends(get_session),
) -> SkillRead:
    validate_skill_category(payload.category)
    clean_name = payload.name.strip()
    existing = next(
        (
            s
            for s in session.exec(select(Skill)).all()
            if s.name.strip().lower() == clean_name.lower()
        ),
        None,
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe una skill con el nombre '{existing.name}'.",
        )

    skill = Skill(
        id=payload.id or generate_id(),
        name=clean_name,
        category=payload.category,
        proficiency=payload.proficiency,
    )
    skill.set_aliases(payload.aliases)
    session.add(skill)
    session.commit()
    session.refresh(skill)
    return _to_read(skill)


@router.put("/{skill_id}", response_model=SkillRead)
def update_skill(
    skill_id: str,
    payload: SkillUpdate,
    session: Session = Depends(get_session),
) -> SkillRead:
    validate_skill_category(payload.category)
    skill = session.get(Skill, skill_id)
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill no encontrada.")

    clean_name = payload.name.strip()
    duplicate = next(
        (
            s
            for s in session.exec(select(Skill)).all()
            if s.id != skill_id and s.name.strip().lower() == clean_name.lower()
        ),
        None,
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe otra skill con el nombre '{duplicate.name}'.",
        )

    skill.name = clean_name
    skill.category = payload.category
    skill.proficiency = payload.proficiency
    skill.set_aliases(payload.aliases)
    session.add(skill)
    session.commit()
    session.refresh(skill)
    return _to_read(skill)


@router.delete("/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_skill(skill_id: str, session: Session = Depends(get_session)) -> Response:
    deleted = delete_skill_cascade(session, skill_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill no encontrada.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
