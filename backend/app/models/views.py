from __future__ import annotations

from typing import Literal

from sqlalchemy import Column, ForeignKey, Index, String, UniqueConstraint
from sqlmodel import Field, SQLModel

from app.models.entities import generate_id

ViewItemType = Literal[
    "experience",
    "achievement",
    "project",
    "education",
    "certification",
    "skill",
]

VALID_VIEW_ITEM_TYPES: frozenset[str] = frozenset(
    {"experience", "achievement", "project", "education", "certification", "skill"}
)


class TargetView(SQLModel, table=True):
    __tablename__ = "target_views"

    id: str = Field(default_factory=generate_id, primary_key=True)
    slug: str = Field(sa_column=Column(String, nullable=False, unique=True, index=True))
    display_name: str
    custom_headline: str | None = Field(default=None)
    custom_summary: str | None = Field(default=None)
    cv_template: str = Field(default="classic")
    is_default: bool = Field(default=False)


class ViewSelection(SQLModel, table=True):
    __tablename__ = "view_selections"
    __table_args__ = (
        UniqueConstraint("view_id", "item_type", "item_id", name="uq_view_selections_composite"),
        Index("ix_view_selections_item", "item_type", "item_id"),
    )

    id: str = Field(default_factory=generate_id, primary_key=True)
    view_id: str = Field(
        sa_column=Column(
            String,
            ForeignKey("target_views.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    )
    item_type: str
    item_id: str = Field(index=True)
    sort_order: int = Field(default=0)
    is_visible: bool = Field(default=True)
