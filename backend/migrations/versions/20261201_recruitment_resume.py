"""Keep an optional private resume with its application."""

import sqlalchemy as sa
from alembic import op

revision = "20261201_recruitment_resume"
down_revision = "20261201_job_applications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "job_applications", sa.Column("resume_pdf", sa.LargeBinary(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("job_applications", "resume_pdf")
