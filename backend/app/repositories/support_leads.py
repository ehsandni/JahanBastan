"""Claim pending leads without holding a database transaction during delivery."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    CustomerSupportRequest,
    ProductReview,
    ReviewLeadDelivery,
    SupportLeadDelivery,
    SupportMessage,
)


@dataclass(frozen=True)
class PendingSupportLead:
    conversation_id: int
    question_id: int
    full_name: str
    phone: str
    asked_at: datetime
    attempt: int

    @property
    def event_key(self) -> str:
        return f"support-message-{self.question_id}"


@dataclass(frozen=True)
class PendingReviewLead:
    review_id: int
    full_name: str
    phone: str
    asked_at: datetime
    attempt: int

    @property
    def event_key(self) -> str:
        return f"review-{self.review_id}"


async def claim_review_lead(session: AsyncSession) -> PendingReviewLead | None:
    now = datetime.now(UTC)
    async with session.begin():
        row = (
            await session.execute(
                select(
                    ReviewLeadDelivery,
                    ProductReview.author_name_snapshot,
                    ProductReview.created_at,
                )
                .join(ProductReview, ProductReview.id == ReviewLeadDelivery.review_id)
                .where(
                    ReviewLeadDelivery.delivered_at.is_(None),
                    ReviewLeadDelivery.available_at <= now,
                )
                .order_by(ReviewLeadDelivery.available_at, ReviewLeadDelivery.review_id)
                .limit(1)
                .with_for_update(of=ReviewLeadDelivery, skip_locked=True)
            )
        ).one_or_none()
        if row is None:
            return None
        delivery, full_name, created_at = row
        delivery.attempts += 1
        delivery.available_at = now + timedelta(minutes=2)
        return PendingReviewLead(
            delivery.review_id,
            full_name.strip()[:150],
            delivery.phone,
            created_at,
            delivery.attempts,
        )


async def claim_support_lead(session: AsyncSession) -> PendingSupportLead | None:
    now = datetime.now(UTC)
    async with session.begin():
        result = await session.execute(
            select(
                SupportLeadDelivery,
                CustomerSupportRequest.visitor_name,
                CustomerSupportRequest.visitor_phone,
                SupportMessage.created_at,
            )
            .join(
                CustomerSupportRequest,
                CustomerSupportRequest.id == SupportLeadDelivery.conversation_id,
            )
            .join(SupportMessage, SupportMessage.id == SupportLeadDelivery.question_id)
            .where(
                SupportLeadDelivery.delivered_at.is_(None),
                SupportLeadDelivery.available_at <= now,
                CustomerSupportRequest.visitor_name.is_not(None),
                CustomerSupportRequest.visitor_phone.is_not(None),
            )
            .order_by(
                SupportLeadDelivery.available_at, SupportLeadDelivery.conversation_id
            )
            .limit(1)
            .with_for_update(of=SupportLeadDelivery, skip_locked=True)
        )
        row = result.one_or_none()
        if row is None:
            return None
        delivery, full_name, phone, asked_at = row
        delivery.attempts += 1
        delivery.available_at = now + timedelta(minutes=2)
        return PendingSupportLead(
            delivery.conversation_id,
            delivery.question_id,
            full_name,
            phone,
            asked_at,
            delivery.attempts,
        )


async def finish_support_lead(
    session: AsyncSession,
    job: PendingSupportLead | PendingReviewLead,
    *,
    delivered: bool,
) -> None:
    now = datetime.now(UTC)
    values = (
        {"delivered_at": now}
        if delivered
        else {
            "available_at": now
            + timedelta(seconds=min(30 * 2 ** min(job.attempt - 1, 7), 3600))
        }
    )
    if isinstance(job, PendingReviewLead):
        model = ReviewLeadDelivery
        identity = model.review_id == job.review_id
    else:
        model = SupportLeadDelivery
        identity = model.conversation_id == job.conversation_id
    async with session.begin():
        await session.execute(
            update(model)
            .where(
                identity,
                model.attempts == job.attempt,
                model.delivered_at.is_(None),
            )
            .values(**values)
        )
