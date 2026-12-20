from __future__ import annotations

from datetime import datetime
from typing import Literal

from sqlmodel import Field, SQLModel

from app.models.entities import generate_id, utc_now

PublishMode = Literal["github", "dry_run"]


class PublishSnapshot(SQLModel, table=True):
    __tablename__ = "publish_snapshots"

    id: str = Field(default_factory=generate_id, primary_key=True)
    schema_version: str = Field(default="1.0.0")
    payload_hash: str = Field(index=True)
    payload_json: str
    diff_summary_md: str = Field(default="")
    github_commit_sha: str | None = Field(default=None)
    mode: str = Field(default="dry_run")
    published_at: datetime = Field(default_factory=utc_now, index=True)
