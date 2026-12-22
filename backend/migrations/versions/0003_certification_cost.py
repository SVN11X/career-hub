"""Add cost to certifications

Revision ID: 0003_certification_cost
Revises: 0002_achievement_dates
Create Date: 2026-12-21 00:00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_certification_cost"
down_revision: str | None = "0002_achievement_dates"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("certifications") as batch_op:
        batch_op.add_column(sa.Column("cost", sa.String(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("certifications") as batch_op:
        batch_op.drop_column("cost")
