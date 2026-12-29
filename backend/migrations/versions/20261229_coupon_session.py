"""Record the SMS-verified phone only for sessions issued after OTP verification."""

import sqlalchemy as sa
from alembic import op

revision = "20261229_coupon_session"
down_revision = "20261202_seo_operations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "customer_sessions", sa.Column("verified_phone", sa.String(32), nullable=True)
    )
    columns = {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns("customer_passengers")
    }
    if "nationality" not in columns:
        op.add_column("customer_passengers", sa.Column("nationality", sa.String(3)))


def downgrade() -> None:
    op.drop_column("customer_sessions", "verified_phone")
