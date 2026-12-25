from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import Column, ForeignKey, Index, String, UniqueConstraint
from sqlmodel import Field, SQLModel

ParentType = Literal["experience", "project"]
ProjectStatus = Literal["active", "completed", "archived"]
CertificationStatus = Literal["active", "in_progress", "expired"]
SkillCategory = Literal["language", "cloud", "data", "ai", "framework", "tool", "soft"]
ItemSkillType = Literal["achievement", "project", "certification"]

VALID_PARENT_TYPES: frozenset[str] = frozenset({"experience", "project"})
VALID_PROJECT_STATUSES: frozenset[str] = frozenset({"active", "completed", "archived"})
VALID_CERT_STATUSES: frozenset[str] = frozenset({"active", "in_progress", "expired"})
VALID_SKILL_CATEGORIES: frozenset[str] = frozenset(
    {"language", "cloud", "data", "ai", "framework", "tool", "soft"}
)
VALID_ITEM_SKILL_TYPES: frozenset[str] = frozenset({"achievement", "project", "certification"})


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(UTC)


class Profile(SQLModel, table=True):
    __tablename__ = "profiles"

    id: str = Field(default="primary", primary_key=True)
    full_name: str = Field(default="")
    default_headline: str = Field(default="")
    summary: str = Field(default="")
    location: str = Field(default="")
    email: str = Field(default="")
    phone: str = Field(default="")
    links_json: str = Field(default="{}")
    languages_json: str = Field(default="[]", sa_column_kwargs={"server_default": "[]"})
    updated_at: datetime = Field(default_factory=utc_now)

    def get_links(self) -> dict[str, str]:
        try:
            data = json.loads(self.links_json or "{}")
        except json.JSONDecodeError:
            return {}
        if not isinstance(data, dict):
            return {}
        return {str(k): str(v) for k, v in data.items() if v is not None and str(v).strip()}

    def set_links(self, links: dict[str, str | None]) -> None:
        cleaned = {
            str(k): str(v).strip() for k, v in links.items() if v is not None and str(v).strip()
        }
        self.links_json = json.dumps(cleaned, sort_keys=True, ensure_ascii=False)

    def get_languages(self) -> list[dict[str, str]]:
        return json.loads(self.languages_json)

    def set_languages(self, languages: list[dict[str, str]]) -> None:
        self.languages_json = json.dumps(languages, ensure_ascii=False)


class Experience(SQLModel, table=True):
    __tablename__ = "experiences"

    id: str = Field(default_factory=generate_id, primary_key=True)
    profile_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
    company: str
    role_title: str
    employment_type: str = Field(default="full_time")
    location: str = Field(default="")
    start_date: str
    end_date: str | None = Field(default=None)
    is_current: bool = Field(default=False)
    short_context: str = Field(default="")


class Achievement(SQLModel, table=True):
    __tablename__ = "achievements"
    __table_args__ = (Index("ix_achievements_parent", "parent_type", "parent_id"),)

    id: str = Field(default_factory=generate_id, primary_key=True)
    parent_type: str
    parent_id: str = Field(index=True)
    action_text: str
    metric_value: str | None = Field(default=None)
    impact_summary: str | None = Field(default=None)
    priority_weight: int = Field(default=0)
    achieved_on: str | None = Field(default=None)


class Project(SQLModel, table=True):
    __tablename__ = "projects"

    id: str = Field(default_factory=generate_id, primary_key=True)
    profile_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
    name: str
    tagline: str = Field(default="")
    description: str = Field(default="")
    repo_url: str = Field(default="")
    demo_url: str | None = Field(default=None)
    status: str = Field(default="active")
    is_featured_github: bool = Field(default=False)


class Education(SQLModel, table=True):
    __tablename__ = "education"

    id: str = Field(default_factory=generate_id, primary_key=True)
    profile_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
    institution: str
    degree: str
    field_of_study: str
    start_date: str
    end_date: str | None = Field(default=None)
    thesis_title: str | None = Field(default=None)
    honors: str | None = Field(default=None)


class Certification(SQLModel, table=True):
    __tablename__ = "certifications"

    id: str = Field(default_factory=generate_id, primary_key=True)
    profile_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
    name: str
    issuer: str
    issue_date: str
    expiry_date: str | None = Field(default=None)
    credential_id: str | None = Field(default=None)
    credential_url: str | None = Field(default=None)
    status: str = Field(default="active")
    cost: str | None = Field(default=None)


class Skill(SQLModel, table=True):
    __tablename__ = "skills"

    id: str = Field(default_factory=generate_id, primary_key=True)
    name: str = Field(sa_column=Column(String, nullable=False, unique=True, index=True))
    category: str = Field(default="tool")
    proficiency: int = Field(default=3, ge=1, le=5)
    aliases_json: str = Field(default="[]")

    def get_aliases(self) -> list[str]:
        try:
            data = json.loads(self.aliases_json or "[]")
        except json.JSONDecodeError:
            return []
        if not isinstance(data, list):
            return []
        return sorted({str(item).strip() for item in data if str(item).strip()})

    def set_aliases(self, aliases: list[str]) -> None:
        cleaned = sorted({str(item).strip() for item in aliases if str(item).strip()})
        self.aliases_json = json.dumps(cleaned, ensure_ascii=False)


class ItemSkill(SQLModel, table=True):
    __tablename__ = "item_skills"
    __table_args__ = (
        UniqueConstraint("item_type", "item_id", "skill_id", name="uq_item_skills_composite"),
        Index("ix_item_skills_item", "item_type", "item_id"),
    )

    id: str = Field(default_factory=generate_id, primary_key=True)
    item_type: str
    item_id: str = Field(index=True)
    skill_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("skills.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
