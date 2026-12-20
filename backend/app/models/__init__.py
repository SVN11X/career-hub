from __future__ import annotations

from sqlmodel import Session, delete, select

from app.models.entities import (
    VALID_CERT_STATUSES,
    VALID_ITEM_SKILL_TYPES,
    VALID_PARENT_TYPES,
    VALID_PROJECT_STATUSES,
    VALID_SKILL_CATEGORIES,
    Achievement,
    Certification,
    CertificationStatus,
    Education,
    Experience,
    ItemSkill,
    ItemSkillType,
    ParentType,
    Profile,
    Project,
    ProjectStatus,
    Skill,
    SkillCategory,
    generate_id,
    utc_now,
)
from app.models.snapshots import PublishMode, PublishSnapshot
from app.models.views import VALID_VIEW_ITEM_TYPES, TargetView, ViewItemType, ViewSelection


def delete_achievement_cascade(session: Session, achievement_id: str) -> bool:
    """Delete an achievement and all associated item_skills and view_selections."""
    achievement = session.get(Achievement, achievement_id)
    if achievement is None:
        return False
    session.exec(
        delete(ItemSkill).where(
            ItemSkill.item_type == "achievement",
            ItemSkill.item_id == achievement_id,
        )
    )
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "achievement",
            ViewSelection.item_id == achievement_id,
        )
    )
    session.delete(achievement)
    return True


def delete_experience_cascade(session: Session, experience_id: str) -> bool:
    """Delete an experience along with its achievements, item_skills, and view_selections."""
    experience = session.get(Experience, experience_id)
    if experience is None:
        return False
    child_ids = list(
        session.exec(
            select(Achievement.id).where(
                Achievement.parent_type == "experience",
                Achievement.parent_id == experience_id,
            )
        ).all()
    )
    for ach_id in child_ids:
        delete_achievement_cascade(session, ach_id)
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "experience",
            ViewSelection.item_id == experience_id,
        )
    )
    session.delete(experience)
    return True


def delete_project_cascade(session: Session, project_id: str) -> bool:
    """Delete a project along with its achievements, item_skills, and view_selections."""
    project = session.get(Project, project_id)
    if project is None:
        return False
    child_ids = list(
        session.exec(
            select(Achievement.id).where(
                Achievement.parent_type == "project",
                Achievement.parent_id == project_id,
            )
        ).all()
    )
    for ach_id in child_ids:
        delete_achievement_cascade(session, ach_id)
    session.exec(
        delete(ItemSkill).where(
            ItemSkill.item_type == "project",
            ItemSkill.item_id == project_id,
        )
    )
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "project",
            ViewSelection.item_id == project_id,
        )
    )
    session.delete(project)
    return True


def delete_education_cascade(session: Session, education_id: str) -> bool:
    """Delete an education entry and its view_selections."""
    education = session.get(Education, education_id)
    if education is None:
        return False
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "education",
            ViewSelection.item_id == education_id,
        )
    )
    session.delete(education)
    return True


def delete_certification_cascade(session: Session, certification_id: str) -> bool:
    """Delete a certification along with its item_skills and view_selections."""
    certification = session.get(Certification, certification_id)
    if certification is None:
        return False
    session.exec(
        delete(ItemSkill).where(
            ItemSkill.item_type == "certification",
            ItemSkill.item_id == certification_id,
        )
    )
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "certification",
            ViewSelection.item_id == certification_id,
        )
    )
    session.delete(certification)
    return True


def delete_skill_cascade(session: Session, skill_id: str) -> bool:
    """Delete a skill along with its item_skills and view_selections."""
    skill = session.get(Skill, skill_id)
    if skill is None:
        return False
    session.exec(delete(ItemSkill).where(ItemSkill.skill_id == skill_id))
    session.exec(
        delete(ViewSelection).where(
            ViewSelection.item_type == "skill",
            ViewSelection.item_id == skill_id,
        )
    )
    session.delete(skill)
    return True


def delete_view_cascade(session: Session, view_id: str) -> bool:
    """Delete a target view and all its view_selections."""
    view = session.get(TargetView, view_id)
    if view is None:
        return False
    session.exec(delete(ViewSelection).where(ViewSelection.view_id == view_id))
    session.delete(view)
    return True


__all__ = [
    "VALID_CERT_STATUSES",
    "VALID_ITEM_SKILL_TYPES",
    "VALID_PARENT_TYPES",
    "VALID_PROJECT_STATUSES",
    "VALID_SKILL_CATEGORIES",
    "VALID_VIEW_ITEM_TYPES",
    "Achievement",
    "Certification",
    "CertificationStatus",
    "Education",
    "Experience",
    "ItemSkill",
    "ItemSkillType",
    "ParentType",
    "Profile",
    "Project",
    "ProjectStatus",
    "PublishMode",
    "PublishSnapshot",
    "Skill",
    "SkillCategory",
    "TargetView",
    "ViewItemType",
    "ViewSelection",
    "delete_achievement_cascade",
    "delete_certification_cascade",
    "delete_education_cascade",
    "delete_experience_cascade",
    "delete_project_cascade",
    "delete_skill_cascade",
    "delete_view_cascade",
    "generate_id",
    "utc_now",
]
