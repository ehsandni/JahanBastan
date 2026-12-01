"""Store applications submitted from the careers page."""

import sqlalchemy as sa
from alembic import op

revision = "20261201_job_applications"
down_revision = "20261123_avina_visa_profiles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "job_applications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("phone", sa.String(16), nullable=False),
        sa.Column("email", sa.String(254)),
        sa.Column("position", sa.String(120), nullable=False),
        sa.Column("city", sa.String(100)),
        sa.Column("experience", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_job_applications_created_at", "job_applications", ["created_at"]
    )


def downgrade() -> None:
    op.drop_table("job_applications")
