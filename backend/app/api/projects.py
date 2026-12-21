from __future__ import annotations

from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.api import (
    AchievementPayload,
    AchievementRead,
    ReorderRequest,
    SkillBrief,
    build_achievement_read,
    load_skills_map,
    sync_item_skills,
)
from app.db import get_session
from app.models import (
    VALID_PROJECT_STATUSES,
    Achievement,
    Project,
    delete_achievement_cascade,
    delete_project_cascade,
    generate_id,
)
from app.services.exporter import PROJECT_STATUS_RANK, ensure_default_profile

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectPayload(BaseModel):
    id: str | None = None
    name: str = Field(min_length=1)
    tagline: str = ""
    description: str = ""
    repo_url: str = ""
    demo_url: str | None = None
    status: str = "active"
    is_featured_github: bool = False
    skill_ids: list[str] = Field(default_factory=list)
    skill_names: list[str] = Field(default_factory=list)


class ProjectRead(BaseModel):
    id: str
    profile_id: str
    name: str
    tagline: str
    description: str
    repo_url: str
    demo_url: str | None
    status: str
    is_featured_github: bool
    skills: list[SkillBrief] = Field(default_factory=list)
    achievements: list[AchievementRead] = Field(default_factory=list)


def _validate_status(project_status: str) -> str:
    if project_status not in VALID_PROJECT_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Estado de proyecto inválido: {project_status}",
        )
    return project_status


def _load_project_read(session: Session, project: Project) -> ProjectRead:
    achs = list(
        session.exec(
            select(Achievement).where(
                Achievement.parent_type == "project",
                Achievement.parent_id == project.id,
            )
        ).all()
    )
    achs.sort(key=lambda a: (-a.priority_weight, a.id))
    proj_skills = load_skills_map(session, item_type="project").get(project.id, [])
    ach_skills = load_skills_map(session, item_type="achievement")
    return ProjectRead(
        id=project.id,
        profile_id=project.profile_id,
        name=project.name,
        tagline=project.tagline,
        description=project.description,
        repo_url=project.repo_url,
        demo_url=project.demo_url,
        status=project.status,
        is_featured_github=project.is_featured_github,
        skills=proj_skills,
        achievements=[build_achievement_read(a, ach_skills) for a in achs],
    )


@router.get("", response_model=list[ProjectRead])
def list_projects(session: Session = Depends(get_session)) -> list[ProjectRead]:
    profile = ensure_default_profile(session)
    projects = list(session.exec(select(Project).where(Project.profile_id == profile.id)).all())
    projects.sort(
        key=lambda p: (
            0 if p.is_featured_github else 1,
            PROJECT_STATUS_RANK.get(p.status, 99),
            p.name.lower(),
            p.id,
        )
    )

    all_achs = list(
        session.exec(select(Achievement).where(Achievement.parent_type == "project")).all()
    )
    achs_by_proj: dict[str, list[Achievement]] = defaultdict(list)
    for ach in all_achs:
        achs_by_proj[ach.parent_id].append(ach)

    proj_skills_map = load_skills_map(session, item_type="project")
    ach_skills_map = load_skills_map(session, item_type="achievement")

    result: list[ProjectRead] = []
    for project in projects:
        sorted_achs = sorted(
            achs_by_proj.get(project.id, []),
            key=lambda a: (-a.priority_weight, a.id),
        )
        result.append(
            ProjectRead(
                id=project.id,
                profile_id=project.profile_id,
                name=project.name,
                tagline=project.tagline,
                description=project.description,
                repo_url=project.repo_url,
                demo_url=project.demo_url,
                status=project.status,
                is_featured_github=project.is_featured_github,
                skills=proj_skills_map.get(project.id, []),
                achievements=[build_achievement_read(a, ach_skills_map) for a in sorted_achs],
            )
        )
    return result


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectPayload,
    session: Session = Depends(get_session),
) -> ProjectRead:
    _validate_status(payload.status)
    profile = ensure_default_profile(session)
    project = Project(
        id=payload.id or generate_id(),
        profile_id=profile.id,
        name=payload.name.strip(),
        tagline=payload.tagline.strip(),
        description=payload.description.strip(),
        repo_url=payload.repo_url.strip(),
        demo_url=payload.demo_url.strip() if payload.demo_url else None,
        status=payload.status,
        is_featured_github=payload.is_featured_github,
    )
    session.add(project)
    session.flush()
    sync_item_skills(
        session,
        item_type="project",
        item_id=project.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(project)
    return _load_project_read(session, project)


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: str, session: Session = Depends(get_session)) -> ProjectRead:
    project = session.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")
    return _load_project_read(session, project)


@router.put("/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: str,
    payload: ProjectPayload,
    session: Session = Depends(get_session),
) -> ProjectRead:
    _validate_status(payload.status)
    project = session.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")

    project.name = payload.name.strip()
    project.tagline = payload.tagline.strip()
    project.description = payload.description.strip()
    project.repo_url = payload.repo_url.strip()
    project.demo_url = payload.demo_url.strip() if payload.demo_url else None
    project.status = payload.status
    project.is_featured_github = payload.is_featured_github
    session.add(project)
    sync_item_skills(
        session,
        item_type="project",
        item_id=project.id,
        skill_ids=payload.skill_ids,
        skill_names=payload.skill_names,
    )
    session.commit()
    session.refresh(project)
    return _load_project_read(session, project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, session: Session = Depends(get_session)) -> Response:
    deleted = delete_project_cascade(session, project_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{project_id}/achievements",
    response_model=AchievementRead,
    status_code=status.HTTP_201_CREATED,
)
def create_project_achievement(
    project_id: str,
    payload: AchievementPayload,
    session: Session = Depends(get_session),
) -> AchievementRead:
    project = session.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")

    ach = Achievement(
        id=payload.id or generate_id(),
        parent_type="project",
        parent_id=project_id,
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


@router.put("/{project_id}/achievements/reorder", response_model=list[AchievementRead])
def reorder_project_achievements(
    project_id: str,
    payload: ReorderRequest,
    session: Session = Depends(get_session),
) -> list[AchievementRead]:
    project = session.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")

    achs = list(
        session.exec(
            select(Achievement).where(
                Achievement.parent_type == "project",
                Achievement.parent_id == project_id,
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
    return _load_project_read(session, project).achievements


@router.put("/{project_id}/achievements/{achievement_id}", response_model=AchievementRead)
def update_project_achievement(
    project_id: str,
    achievement_id: str,
    payload: AchievementPayload,
    session: Session = Depends(get_session),
) -> AchievementRead:
    ach = session.get(Achievement, achievement_id)
    if ach is None or ach.parent_type != "project" or ach.parent_id != project_id:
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
        skills=skills,
    )


@router.delete(
    "/{project_id}/achievements/{achievement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project_achievement(
    project_id: str,
    achievement_id: str,
    session: Session = Depends(get_session),
) -> Response:
    ach = session.get(Achievement, achievement_id)
    if ach is None or ach.parent_type != "project" or ach.parent_id != project_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Logro no encontrado.")
    delete_achievement_cascade(session, achievement_id)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
