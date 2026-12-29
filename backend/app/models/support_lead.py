"""Durable delivery state linked to the original support question."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SupportLeadDelivery(Base):
    __tablename__ = "support_lead_deliveries"
    __table_args__ = (
        Index(
            "ix_support_lead_pending",
            "available_at",
            postgresql_where=text("delivered_at IS NULL"),
        ),
    )

    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("customer_support_requests.id", ondelete="CASCADE"),
        primary_key=True,
    )
    question_id: Mapped[int] = mapped_column(
        ForeignKey("support_messages.id", ondelete="CASCADE"), nullable=False
    )
    attempts: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    available_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ReviewLeadDelivery(Base):
    __tablename__ = "review_lead_deliveries"
    __table_args__ = (
        Index(
            "ix_review_lead_pending",
            "available_at",
            postgresql_where=text("delivered_at IS NULL"),
        ),
    )

    review_id: Mapped[int] = mapped_column(
        ForeignKey("product_reviews.id", ondelete="CASCADE"), primary_key=True
    )
    phone: Mapped[str] = mapped_column(String(16))
    attempts: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    available_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
