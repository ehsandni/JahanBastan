"""Private, brand-bound interface for Rubi's editorial worker."""

from hmac import compare_digest
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response

from app.api.dependencies.auth import DatabaseSession
from app.core.config import get_settings
from app.services.seo import SeoRequest, run_operation


def require_seo_service(authorization: Annotated[str | None, Header()] = None) -> None:
    configured = get_settings().SEO_SERVICE_TOKEN
    token = configured.get_secret_value() if configured else ""
    if len(token) < 32:
        raise HTTPException(503, "SEO connector not configured")
    if not compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "SEO service authentication required")


router = APIRouter(
    prefix="/seo", tags=["seo"], dependencies=[Depends(require_seo_service)]
)


@router.post("/{operation}")
async def seo_operation(
    operation: Literal[
        "inventory",
        "context",
        "read",
        "receipt",
        "draft",
        "publish",
        "update",
        "rollback",
    ],
    payload: SeoRequest,
    session: DatabaseSession,
    response: Response,
) -> dict:
    response.headers["Cache-Control"] = "private, no-store"
    return await run_operation(session, operation, payload)
