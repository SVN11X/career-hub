from __future__ import annotations

from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    model_serializer,
)


class StrictContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class LanguageV1(StrictContractModel):
    name: str = Field(min_length=1)
    level: Literal["native", "A1", "A2", "B1", "B2", "C1", "C2"]


class IdentityV1(StrictContractModel):
    id: str
    full_name: str
    default_headline: str
    summary: str
    location: str
    email: str
    phone: str
    links: dict[str, str] = Field(default_factory=dict)
    languages: list[LanguageV1] = Field(default_factory=list)

    @model_serializer(mode="wrap")
    def _omit_empty_languages(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        data = handler(self)
        if not data.get("languages"):
            data.pop("languages", None)
        return data


class AchievementV1(StrictContractModel):
    id: str
    action_text: str
    metric_value: str | None = None
    impact_summary: str | None = None
    priority_weight: int = 0
    achieved_on: str | None = None
    skills: list[str] = Field(default_factory=list)

    @model_serializer(mode="wrap")
    def _omit_empty_date(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        data = handler(self)
        if data.get("achieved_on") is None:
            data.pop("achieved_on", None)
        return data


class ExperienceV1(StrictContractModel):
    id: str
    company: str
    role_title: str
    employment_type: str
    location: str
    start_date: str
    end_date: str | None = None
    is_current: bool
    short_context: str
    achievements: list[AchievementV1] = Field(default_factory=list)


class ProjectV1(StrictContractModel):
    id: str
    name: str
    tagline: str
    description: str
    repo_url: str
    demo_url: str | None = None
    status: Literal["active", "completed", "archived"]
    is_featured_github: bool
    skills: list[str] = Field(default_factory=list)
    achievements: list[AchievementV1] = Field(default_factory=list)


class EducationV1(StrictContractModel):
    id: str
    institution: str
    degree: str
    field_of_study: str
    start_date: str
    end_date: str | None = None
    thesis_title: str | None = None
    honors: str | None = None


class CertificationV1(StrictContractModel):
    id: str
    name: str
    issuer: str
    issue_date: str
    expiry_date: str | None = None
    credential_id: str | None = None
    credential_url: str | None = None
    status: Literal["active", "in_progress", "expired"]
    cost: Literal["paid", "free"] | None = None
    skills: list[str] = Field(default_factory=list)

    @model_serializer(mode="wrap")
    def _omit_empty_cost(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        data = handler(self)
        if data.get("cost") is None:
            data.pop("cost", None)
        return data


class SkillCatalogEntryV1(StrictContractModel):
    id: str
    name: str
    category: Literal["language", "cloud", "data", "ai", "framework", "tool", "soft"]
    proficiency: int = Field(ge=1, le=5)
    aliases: list[str] = Field(default_factory=list)


class ViewIncludeByTypeV1(StrictContractModel):
    experiences: list[str] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    education: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)


class TargetViewV1(StrictContractModel):
    id: str
    slug: str
    display_name: str
    custom_headline: str | None = None
    custom_summary: str | None = None
    cv_template: str = "classic"
    is_default: bool = False
    include_ids: list[str] = Field(default_factory=list)
    include_ids_by_type: ViewIncludeByTypeV1 = Field(default_factory=ViewIncludeByTypeV1)


class ProfileContractV1(StrictContractModel):
    schema_version: Literal["1.0.0"] = "1.0.0"
    generated_at: str
    identity: IdentityV1
    experiences: list[ExperienceV1] = Field(default_factory=list)
    projects: list[ProjectV1] = Field(default_factory=list)
    education: list[EducationV1] = Field(default_factory=list)
    certifications: list[CertificationV1] = Field(default_factory=list)
    skills_catalog: list[SkillCatalogEntryV1] = Field(default_factory=list)
    views: dict[str, TargetViewV1] = Field(default_factory=dict)
