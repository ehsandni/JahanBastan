"""Deliver confirmed support contacts to the Avina marketing intake."""

import asyncio
import hashlib
import hmac
import json
import logging
import os
import time
from datetime import UTC

import httpx

from app.db.session import session_factory
from app.repositories.support_leads import (
    PendingReviewLead,
    PendingSupportLead,
    claim_review_lead,
    claim_support_lead,
    finish_support_lead,
)

_LEAD_URL = "https://avinaofficial.ir/api/v1/site-commerce/jahan-bastan/support-lead"
_SIGNATURE_SCOPE = "support-lead.v1.jahan-bastan"
logger = logging.getLogger(__name__)


async def send_support_lead(
    client: httpx.AsyncClient, job: PendingSupportLead | PendingReviewLead, secret: str
) -> bool:
    body = json.dumps(
        {
            "questionId": job.event_key,
            "fullName": job.full_name,
            "phone": job.phone,
            "askedAt": job.asked_at.astimezone(UTC).isoformat().replace("+00:00", "Z"),
        },
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode()
    timestamp = str(int(time.time()))
    prefix = f"{_SIGNATURE_SCOPE}.{timestamp}.".encode()
    signature = hmac.new(secret.encode(), prefix + body, hashlib.sha256).hexdigest()
    try:
        async with asyncio.timeout(12):
            response = await client.post(
                _LEAD_URL,
                content=body,
                headers={
                    "Content-Type": "application/json",
                    "x-erp-timestamp": timestamp,
                    "x-erp-signature": signature,
                },
            )
    except (httpx.HTTPError, TimeoutError):
        return False
    return response.is_success


async def deliver_pending_support_leads() -> None:
    secret = os.getenv("JAHAN_BASTAN_CATALOG_WEBHOOK_SECRET", "")
    if len(secret) < 32:
        return
    async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
        while True:
            pause = 5
            for claim in (claim_support_lead, claim_review_lead):
                try:
                    async with session_factory() as session:
                        job = await claim(session)
                    if job is not None:
                        delivered = await send_support_lead(client, job, secret)
                        async with session_factory() as session:
                            await finish_support_lead(session, job, delivered=delivered)
                        pause = 1
                except Exception:
                    logger.warning(
                        "Avina website lead delivery is temporarily unavailable"
                    )
            await asyncio.sleep(pause)
