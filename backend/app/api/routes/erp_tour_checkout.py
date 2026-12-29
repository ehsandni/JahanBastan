"""Authenticated checkout for local Avina tour pre-invoices."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request, Response

from app.api.dependencies.auth import CurrentCustomer, DatabaseSession, TrustedOrigin
from app.integrations.avina import AvinaError, avina_client
from app.repositories.erp_checkout import ErpCheckoutRepository
from app.schemas.erp_tour_checkout import (
    ErpTourCheckout,
    ErpTourOffer,
    ErpTourPreInvoiceRead,
    ErpTourReview,
)
from app.services.erp_tour_checkout import ErpTourCheckoutService
from app.services.online_sales import require_online_sales_enabled
from app.services.site_coupon import preview_coupon

router = APIRouter(prefix="/account/erp-tour-checkouts", tags=["erp-tour-checkout"])


@router.get("/offers/{publication_id}")
async def offer(
    publication_id: UUID,
    session: DatabaseSession,
    _customer: CurrentCustomer,
    response: Response,
) -> ErpTourOffer:
    response.headers["Cache-Control"] = "private, no-store"
    await require_online_sales_enabled(session)
    await session.commit()
    return (await ErpTourCheckoutService(session).offer(publication_id)).display


@router.post("/review")
async def review(
    request: Request,
    payload: ErpTourCheckout,
    session: DatabaseSession,
    customer: CurrentCustomer,
    _trusted: TrustedOrigin,
    response: Response,
) -> ErpTourReview:
    response.headers["Cache-Control"] = "private, no-store"
    await require_online_sales_enabled(session)
    await session.commit()
    review = await ErpTourCheckoutService(session).review(payload)
    if payload.coupon:
        if payload.quote_version != review.quote_version:
            raise HTTPException(
                409, "قیمت تغییر کرده است. خلاصه خرید را دوباره بررسی کنید."
            )
        review.coupon = await preview_coupon(
            avina_client,
            payload.coupon.code,
            request.state.verified_phone,
            review.totals,
            "TOUR",
        )
    return review


@router.post("")
async def create(
    request: Request,
    payload: ErpTourCheckout,
    session: DatabaseSession,
    customer: CurrentCustomer,
    _trusted: TrustedOrigin,
    response: Response,
    idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> ErpTourPreInvoiceRead:
    response.headers["Cache-Control"] = "private, no-store"
    await require_online_sales_enabled(session)
    return await ErpTourCheckoutService(session).create(
        customer.id,
        idempotency_key,
        payload,
        request.state.verified_phone if payload.coupon else None,
    )


@router.get("")
async def recent(
    session: DatabaseSession, customer: CurrentCustomer, response: Response
) -> list[ErpTourPreInvoiceRead]:
    response.headers["Cache-Control"] = "private, no-store"
    return await ErpTourCheckoutService(session).recent(customer.id)


@router.get("/{key}")
async def read(
    key: UUID, session: DatabaseSession, customer: CurrentCustomer, response: Response
) -> ErpTourPreInvoiceRead:
    response.headers["Cache-Control"] = "private, no-store"
    return await ErpTourCheckoutService(session).read(customer.id, key)


@router.post("/{key}/retry")
async def retry(
    key: UUID,
    session: DatabaseSession,
    customer: CurrentCustomer,
    _trusted: TrustedOrigin,
    response: Response,
) -> ErpTourPreInvoiceRead:
    response.headers["Cache-Control"] = "private, no-store"
    await require_online_sales_enabled(session)
    return await ErpTourCheckoutService(session).retry(customer.id, key)


async def insurance_order(session, customer_id: int, key: UUID):
    row = await ErpCheckoutRepository(session).owned(key, customer_id, "tour")
    if row is None or not row.erp_contract_id:
        raise HTTPException(404, "بیمه‌نامه پیدا نشد.")
    return row.external_id


@router.get("/{key}/insurance")
async def insurance_status(
    key: UUID, session: DatabaseSession, customer: CurrentCustomer, response: Response
):
    external = await insurance_order(session, customer.id, key)
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return await avina_client.request("GET", f"orders/{external}/tour-insurance")
    except AvinaError as error:
        raise HTTPException(
            404 if error.status in (403, 404) else 503, "بیمه‌نامه در دسترس نیست."
        ) from error


@router.get("/{key}/insurance/{policy_id}")
async def insurance_download(
    key: UUID, policy_id: UUID, session: DatabaseSession, customer: CurrentCustomer
):
    external = await insurance_order(session, customer.id, key)
    try:
        content = await avina_client.insurance_pdf(external, str(policy_id))
    except AvinaError as error:
        raise HTTPException(
            404 if error.status in (403, 404) else 503, "بیمه‌نامه در دسترس نیست."
        ) from error
    return Response(
        content,
        media_type="application/pdf",
        headers={
            "Cache-Control": "private, no-store",
            "Content-Disposition": 'attachment; filename="tour-insurance.pdf"',
            "X-Content-Type-Options": "nosniff",
        },
    )
