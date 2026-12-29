"""Preview discounts using server-authoritative totals and buyer identity."""

import re
from decimal import Decimal
from typing import Literal

from fastapi import HTTPException

from app.integrations.avina import AvinaClient, AvinaError


async def preview_coupon(
    erp: AvinaClient,
    code: str,
    phone: str | None,
    totals: list,
    service: Literal["FLIGHT", "TOUR"],
) -> dict[str, str]:
    if not phone:
        raise HTTPException(403, "برای استفاده از تخفیف با پیامک وارد حساب شوید.")
    if not totals or any(t.currency_code != "IRR" for t in totals):
        raise HTTPException(422, "کد تخفیف فقط برای خرید کاملاً ریالی قابل استفاده است.")
    amount = sum(Decimal(t.amount) for t in totals)
    if not amount.is_finite() or amount <= 0 or amount != amount.to_integral_value():
        raise HTTPException(422, "مبلغ سفارش برای تخفیف معتبر نیست.")
    gross = str(int(amount))
    try:
        response = await erp.preview_coupon(
            {"code": code, "phone": phone, "gross": gross, "service": service}
        )
    except AvinaError as exc:
        if exc.code == "coupon_not_found":
            raise HTTPException(422, "کد تخفیف پیدا نشد.") from exc
        if exc.status in {400, 404, 409, 422}:
            raise HTTPException(
                422, "کد معتبر نیست یا برای این خرید قابل استفاده نیست."
            ) from exc
        raise HTTPException(503, "بررسی تخفیف ممکن نشد. دوباره تلاش کنید.") from exc
    data = response.get("data")
    if not (
        isinstance(data, dict)
        and isinstance(data.get("code"), str)
        and data["code"].strip()
        and len(data["code"]) <= 64
        and all(
            isinstance(data.get(k), str) and re.fullmatch(r"[0-9]{1,24}", data[k])
            for k in ("gross", "discount", "net")
        )
        and data["gross"] == gross
        and 0 < int(data["discount"]) <= int(gross)
        and int(data["net"]) + int(data["discount"]) == int(gross)
    ):
        raise HTTPException(502, "مبلغ تخفیف قابل تأیید نیست. دوباره تلاش کنید.")
    return {k: data[k] for k in ("code", "gross", "discount", "net")}


async def confirmed_coupon(erp, coupon, phone, totals, service):
    result = await preview_coupon(erp, coupon["code"], phone, totals, service)
    if result["discount"] != coupon.get("discount"):
        raise HTTPException(409, "تخفیف تغییر کرده است. مبلغ را دوباره بررسی کنید.")
    return {"code": result["code"], "discount": result["discount"], "phone": phone}
