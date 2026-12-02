"""Persist editorial operation results and reversible local-field edits."""

import sqlalchemy as sa
from alembic import op

revision = "20261202_seo_operations"
down_revision = "20261202_recruitment_questions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "seo_operations",
        sa.Column("request_id", sa.String(160), primary_key=True),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("previous_fields", sa.JSON(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_table("seo_operations")
