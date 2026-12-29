"""Small, centralised helpers for converting catalog amounts to Toman."""

import asyncio
from collections.abc import Mapping
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal, InvalidOperation

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.avina import AvinaError, avina_client
from app.schemas.avina_exchange_rates import AvinaExchangeRates


async def avina_rates_toman(session: AsyncSession) -> dict[str, Decimal]:
    if "avina_rates_toman" not in session.info:
        try:
            # Site settings also serve the public layout, whose fetch times out at 4s.
            async with asyncio.timeout(3):
                payload = await avina_client.request("GET", "exchange-rates")
            rows = AvinaExchangeRates.model_validate(payload).data
        except (AvinaError, TimeoutError, ValidationError):
            rows = []
        session.info["avina_rates_toman"] = {
            row.currencyCode: row.rate / 10 for row in rows
        }
    return session.info["avina_rates_toman"]


async def effective_exchange_rates(
    session: AsyncSession, links: Mapping[str, object] | None
) -> dict[str, Decimal]:
    if avina_client.configured:
        return await avina_rates_toman(session)
    return exchange_rates_from_links(links)


def exchange_rates_from_links(links: Mapping[str, object] | None) -> dict[str, Decimal]:
    """Read the manually managed rates from site settings.

    Rates are stored as Toman per one unit of the foreign currency. Missing or
    invalid values are intentionally left at zero so callers can keep an item
    pending review instead of silently applying a wrong rate.
    """

    links = links or {}

    def read(key: str) -> Decimal:
        try:
            value = Decimal(str(links.get(key, "0")))
        except (InvalidOperation, TypeError, ValueError):
            return Decimal("0")
        return value if value > 0 else Decimal("0")

    return {"USD": read("exchangeRateUsdIrt"), "EUR": read("exchangeRateEurIrt")}


def round_foreign_currency_up(amount: Decimal, currency: str | None) -> Decimal:
    """Round USD/EUR prices upward to the next whole currency unit."""

    code = (currency or "IRT").upper()
    if code in {"USD", "EUR"}:
        return amount.to_integral_value(rounding=ROUND_CEILING)
    return amount


def to_toman(
    amount: Decimal | int | float | str,
    currency: str | None,
    rates: Mapping[str, Decimal],
) -> Decimal | None:
    """Convert an amount to IRT/Toman, or return ``None`` when unavailable."""

    try:
        value = Decimal(str(amount))
    except (InvalidOperation, TypeError, ValueError):
        return None
    code = (currency or "IRT").upper()
    if code in {"IRT", "TOMAN", "تومان"}:
        return value.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if code in {"IRR", "RIAL", "ریال"}:
        # Catalog imports commonly keep hotel add-ons in Rial while checkout
        # totals are stored in Toman. Ten Rial equals one Toman.
        return (value / Decimal("10")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if code not in {"USD", "EUR", "TRY"}:
        return None
    rate = rates.get(code, Decimal("0"))
    if rate <= 0:
        return None
    rounded_value = round_foreign_currency_up(value, code)
    return (rounded_value * rate).quantize(Decimal("1"), rounding=ROUND_CEILING)


def item_total_to_toman(item: object, rates: Mapping[str, Decimal]) -> Decimal | None:
    """Resolve a cart/booking item, including split hotel + flight pricing."""

    price_amount = getattr(item, "price_amount", None)
    currency = getattr(item, "currency", None)
    if price_amount is not None and currency:
        return to_toman(price_amount, currency, rates)

    components = (
        (getattr(item, "hotel_amount", None), getattr(item, "hotel_currency", None)),
        (getattr(item, "flight_amount", None), getattr(item, "flight_currency", None)),
    )
    if not any(amount is not None for amount, _ in components):
        return None
    total = Decimal("0")
    for amount, code in components:
        if amount is None:
            continue
        converted = to_toman(amount, code, rates)
        if converted is None:
            return None
        total += converted
    return total.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
