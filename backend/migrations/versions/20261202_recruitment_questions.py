"""Add the applicant questionnaire and private portrait."""

import sqlalchemy as sa
from alembic import op

revision = "20261202_recruitment_questions"
down_revision = "20261201_recruitment_resume"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("job_applications", sa.Column("answers", sa.JSON(), nullable=True))
    op.add_column(
        "job_applications", sa.Column("photo_data", sa.LargeBinary(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("job_applications", "photo_data")
    op.drop_column("job_applications", "answers")
