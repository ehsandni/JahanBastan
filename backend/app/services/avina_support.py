"""Send only authenticated site support conversations through the Avina website API."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.integrations.avina import AvinaClient


class AvinaSupportMessage(BaseModel):
    id: str
    sender: Literal["support", "customer"] = Field(alias="from")
    text: str
    occurredAt: datetime


class AvinaSupportConversation(BaseModel):
    trackingNumber: str
    status: str
    messages: list[AvinaSupportMessage] = Field(max_length=100)


class AvinaSupportReply(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    idempotency_key: UUID
    text: str = Field(min_length=2, max_length=2000)


async def read_conversation(
    client: AvinaClient, external_id: str
) -> AvinaSupportConversation:
    response = await client.support("GET", f"/{external_id}/conversation")
    return AvinaSupportConversation.model_validate(response.get("data"))


async def sync_conversation(
    client: AvinaClient,
    *,
    ticket_id: int,
    subject: str,
    description: str,
    created_at: datetime,
    reply: AvinaSupportReply | None,
) -> AvinaSupportConversation:
    external_id = f"account-ticket-{ticket_id}"
    await client.support(
        "POST",
        payload={
            "externalId": external_id,
            "subject": subject,
            "description": description[:2000],
            "occurredAt": created_at.isoformat(),
        },
    )
    for index, offset in enumerate(range(2000, len(description), 1900), start=1):
        text = description[offset : offset + 1900].strip()
        if text:
            await client.support(
                "POST",
                f"/{external_id}/comments",
                payload={
                    "externalCommentId": f"initial-continuation-{index}",
                    "text": f"ادامه پیام\n{text}",
                    "occurredAt": created_at.isoformat(),
                },
            )
    if reply is not None:
        await client.support(
            "POST",
            f"/{external_id}/comments",
            payload={
                "externalCommentId": str(reply.idempotency_key),
                "text": reply.text,
                "occurredAt": datetime.now(UTC).isoformat(),
            },
        )
    return await read_conversation(client, external_id)
