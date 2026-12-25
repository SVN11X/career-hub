"""Add spoken languages to the profile

Revision ID: 0004_profile_languages
Revises: 0003_certification_cost
Create Date: 2026-12-25 00:00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_profile_languages"
down_revision: str | None = "0003_certification_cost"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The default also lets a version of the app from before this column keep saving.
    with op.batch_alter_table("profiles") as batch_op:
        batch_op.add_column(
            sa.Column("languages_json", sa.String(), nullable=False, server_default="[]")
        )


def downgrade() -> None:
    with op.batch_alter_table("profiles") as batch_op:
        batch_op.drop_column("languages_json")
