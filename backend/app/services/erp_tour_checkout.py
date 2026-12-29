"""Quote published Avina tours and register customer-owned contract drafts."""

import json
import re
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any, Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import PositiveInt, TypeAdapter, ValidationError
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.buyer_name import BUYER_NAME_REQUIRED, valid_buyer_name
from app.core.travel_dates import TEHRAN
from app.integrations.avina import (
    AvinaClient,
    AvinaError,
    avina_client,
    contract_identifier,
    contract_receipt,
    linked_contract_number,
    person_payload,
)
from app.models import ErpFlightCheckout
from app.repositories.erp_checkout import ErpCheckoutRepository
from app.schemas.erp_tour_checkout import (
    ErpTourAmount,
    ErpTourCheckout,
    ErpTourFlightLeg,
    ErpTourOffer,
    ErpTourPreInvoiceRead,
    ErpTourReview,
    ErpTourRoom,
)
from app.services.erp_flight_checkout import _fingerprint
from app.services.rubi_catalog import departure_has_passed
from app.services.site_coupon import confirmed_coupon

UNAVAILABLE = "این تور یا اتاق برای خرید آنلاین در دسترس نیست."
_ROOM_IDENTITY = TypeAdapter(
    tuple[Literal[2], str, PositiveInt, list[tuple[int, int]], str]
)
_LEGACY_ROOM_IDENTITY = TypeAdapter(tuple[str, str, PositiveInt, list[tuple[int, int]]])


@dataclass
class TourOffer:
    display: ErpTourOffer
    source_version: int
    tour_version: int
    sales_version: int | None
    package_version: int | None
    resource_id: str
    legs: list[dict[str, Any]]
    services: dict[str, Any]


def _money(amount: Decimal, currency: str) -> ErpTourAmount:
    if not re.fullmatch(r"[A-Z]{3}", currency) or not (
        amount.is_finite() and 0 <= amount <= Decimal("1000000000000000000000")
    ):
        raise ValueError("invalid price")
    quantized = amount.quantize(Decimal("1") if currency == "IRR" else Decimal("0.01"))
    if amount != quantized:
        raise ValueError("invalid currency precision")
    return ErpTourAmount(currency_code=currency, amount=format(quantized, "f"))


def _source_offer(product: dict[str, Any], now: datetime) -> TourOffer:
    if (
        product.get("kind") != "tour"
        or product.get("enabled") is not True
        or product.get("previewOnly")
        or product.get("salesStopped")
        or product.get("capacityStopped")
    ):
        raise ValueError("inactive publication")

    tour = product["tour"]
    package = tour["package"]
    if (
        tour.get("isActive") is False
        or tour.get("isDeleted") is True
        or package.get("publicationStatus") == "DRAFT"
    ):
        raise ValueError("inactive departure")
    source_version = product.get("version")
    tour_version = tour.get("version")
    if any(
        type(value) is not int or value < 1 for value in (source_version, tour_version)
    ):
        raise ValueError("missing sale revision")
    capacity = tour.get("remainingCapacity")
    if capacity is not None and (type(capacity) is not int or capacity <= 0):
        raise ValueError("sold-out tour")
    outbound = tour["outbound"]
    returning = tour.get("returning")
    legs = [outbound, returning] if returning else [outbound]
    if any(
        leg.get("supplyType") == "FLOATING" or leg.get("status") not in (None, "ACTIVE")
        for leg in legs
    ):
        raise ValueError("price-only publication")
    times = [datetime.fromisoformat(leg["departureAt"]) for leg in legs]
    arrivals = [datetime.fromisoformat(leg["arrivalAt"]) for leg in legs]
    if any(value.utcoffset() is None or value <= now for value in times) or any(
        arrival.utcoffset() is None or arrival <= departure
        for arrival, departure in zip(arrivals, times, strict=True)
    ):
        raise ValueError("missing or past departure")
    if returning and (
        times[1] < arrivals[0]
        or returning["originId"] != outbound["destinationId"]
        or returning["destinationId"] != outbound["originId"]
    ):
        raise ValueError("invalid return route")

    departure_date = times[0].astimezone(TEHRAN).date()
    return_date = times[1].astimezone(TEHRAN).date() if returning else None
    rooms: list[ErpTourRoom] = []
    seen_rooms: set[tuple[UUID, str]] = set()
    for row in product["rooms"]:
        code = row["roomCode"]
        price_publication_id = UUID(row["publicationId"])
        hotel_id = row["hotelId"]
        try:
            identity = json.loads(code)
            if isinstance(identity, dict) and identity.get("combined") == 1:
                identity = json.loads(identity["identity"])
            _version, room_type, adults, bands, board = _ROOM_IDENTITY.validate_python(
                identity
            )
        except ValidationError:
            try:
                legacy_hotel, room_type, adults, bands = (
                    _LEGACY_ROOM_IDENTITY.validate_json(code)
                )
            except ValidationError:
                continue
            if legacy_hotel != hotel_id:
                continue
            board = None
        if (
            not hotel_id
            or not room_type
            or len(room_type) > 160
            or adults > 20
            or len(bands) > 20
            or (board is not None and len(board) > 120)
            or any(not 0 <= lo < hi <= 15 for lo, hi in bands)
        ):
            raise ValueError("invalid room occupancy")
        key = (price_publication_id, code)
        if key in seen_rooms:
            raise ValueError("duplicate price identity")
        check_in, check_out = (
            date.fromisoformat(row[key]) for key in ("checkIn", "checkOut")
        )
        if check_out <= check_in or departure_has_passed(
            None, now=now, departure_on=check_in
        ):
            continue
        prices = [
            _money(Decimal(rate["amount"]), rate["currencyCode"])
            for rate in row["prices"]
        ]
        if not prices:
            continue
        seen_rooms.add(key)
        rooms.append(
            ErpTourRoom(
                price_publication_id=price_publication_id,
                room_code=code,
                hotel_id=hotel_id,
                room_type_id=room_type,
                board=board,
                name=row["roomTypeName"],
                hotel_name=row["hotelName"],
                check_in=check_in,
                check_out=check_out,
                adults=adults,
                child_age_ranges=bands,
                prices=prices,
            )
        )
    if not rooms:
        raise ValueError("no available fixed room")

    return TourOffer(
        display=ErpTourOffer(
            publication_id=UUID(product["id"]),
            title=(product.get("presentation") or {}).get("title")
            or tour.get("name")
            or package["name"],
            route_label=f"{outbound['originName']} به {outbound['destinationName']}",
            departure_date=departure_date,
            return_date=return_date,
            passport_required=any(leg.get("international") is True for leg in legs),
            flights=[
                ErpTourFlightLeg(
                    origin=leg["originName"],
                    destination=leg["destinationName"],
                    departure_at=departure,
                    arrival_at=arrival,
                    carrier=leg.get("carrierName") or "",
                    number=str(leg.get("serviceNumber") or ""),
                )
                for leg, departure, arrival in zip(legs, times, arrivals, strict=True)
            ],
            rooms=rooms,
        ),
        source_version=source_version,
        tour_version=tour_version,
        sales_version=tour.get("salesVersion"),
        package_version=package.get("version"),
        resource_id=str(tour["id"]),
        legs=[
            {
                key: leg[key]
                for key in (
                    "id",
                    "originId",
                    "destinationId",
                    "departureAt",
                    "arrivalAt",
                    "carrierName",
                    "serviceNumber",
                    "cabinClassCode",
                )
            }
            for leg in legs
        ],
        services={
            key: package[key]
            for key in (
                "destinationId",
                "transferOutbound",
                "transferReturn",
                "visa",
                "cityTour",
                "tourGuide",
                "insuranceId",
            )
            if package.get(key)
        }
        | {"remainingCapacity": capacity},
    )


def _age(born: date, on: date) -> int:
    return on.year - born.year - ((on.month, on.day) < (born.month, born.day))


def _plan(offer: TourOffer, payload: ErpTourCheckout) -> dict[str, Any]:
    """Validate purchaser, travelers and selections before any call beyond catalog."""
    display = offer.display
    if not valid_buyer_name(payload.buyer.full_name):
        raise HTTPException(422, BUYER_NAME_REQUIRED)
    nationals, passports = set(), set()
    latest_birth = min(display.departure_date, datetime.now(TEHRAN).date())
    for passenger in payload.passengers:
        if passenger.birth_date > latest_birth or not (
            passenger.national_code or passenger.passport_number
        ):
            raise HTTPException(422, "تاریخ تولد و شناسه هویتی هر مسافر را بررسی کنید.")
        if (
            passenger.national_code in nationals
            or passenger.passport_number in passports
        ):
            raise HTTPException(422, "مسافر تکراری مجاز نیست.")
        if passenger.national_code:
            nationals.add(passenger.national_code)
        if passenger.passport_number:
            passports.add(passenger.passport_number)
        if display.passport_required or passenger.passport_number:
            if not (
                passenger.passport_number
                and passenger.passport_first_name
                and passenger.passport_last_name
                and passenger.passport_expiry
                and passenger.passport_expiry
                >= (display.return_date or display.departure_date)
            ):
                raise HTTPException(
                    422,
                    "شماره، نام انگلیسی و تاریخ اعتبار گذرنامه هر مسافر را بررسی کنید.",
                )

    ages_on_departure = [
        _age(row.birth_date, display.departure_date) for row in payload.passengers
    ]
    adults = sum(age >= 12 for age in ages_on_departure)
    infants = sum(age < 2 for age in ages_on_departure)
    if not adults or infants > adults:
        raise HTTPException(
            422, "حداقل یک بزرگسال و حداکثر یک نوزاد به‌ازای هر بزرگسال لازم است."
        )
    if len(ages_on_departure) - infants > (
        offer.services.get("remainingCapacity") or 30
    ):
        raise HTTPException(409, "ظرفیت تور برای این تعداد مسافر کافی نیست.")

    rooms = {
        (room.price_publication_id, room.room_code): room for room in display.rooms
    }
    selected: list[dict[str, Any]] = []
    used: set[int] = set()
    price_totals: dict[str, Decimal] = {}
    stay: tuple[str, date, date] | None = None
    for selection in payload.rooms:
        room = rooms.get((selection.price_publication_id, selection.room_code))
        if room is None:
            raise HTTPException(409, "ترکیب اتاق منتشرشده تغییر کرده است.")
        indexes = set(selection.passenger_indexes)
        if (
            len(indexes) != len(selection.passenger_indexes)
            or used & indexes
            or any(not 0 <= index < len(payload.passengers) for index in indexes)
        ):
            raise HTTPException(422, "تخصیص هر مسافر باید دقیقاً به یک اتاق باشد.")
        ages = sorted(
            _age(payload.passengers[index].birth_date, room.check_in)
            for index in indexes
        )
        child_ages = []
        for lo, hi in sorted(room.child_age_ranges, key=lambda band: band[1]):
            match = next((age for age in ages if lo <= age < min(hi, 12)), None)
            if match is None:
                raise HTTPException(422, "سن کودک با بازه اتاق انتخاب‌شده مطابقت ندارد.")
            ages.remove(match)
            child_ages.append(match)
        if len(ages) != room.adults or any(age < 12 for age in ages):
            raise HTTPException(422, "تعداد و سن مسافران با ظرفیت اتاق مطابقت ندارد.")
        room_stay = (room.hotel_id, room.check_in, room.check_out)
        if stay is not None and room_stay != stay:
            raise HTTPException(
                422, "همه اتاق‌ها باید متعلق به یک هتل و بازه اقامت باشند."
            )
        stay = room_stay
        used.update(indexes)
        selected.append(
            {
                **room.model_dump(mode="json"),
                "childAges": child_ages,
                "passengerIndexes": selection.passenger_indexes,
            }
        )
        for price in room.prices:
            price_totals[price.currency_code] = price_totals.get(
                price.currency_code, Decimal(0)
            ) + Decimal(price.amount)
    if used != set(range(len(payload.passengers))):
        raise HTTPException(422, "همه مسافران باید به اتاق تخصیص داده شوند.")

    totals = [
        _money(amount, currency) for currency, amount in sorted(price_totals.items())
    ]
    return {
        "publicationId": str(display.publication_id),
        "title": display.title,
        "routeLabel": display.route_label,
        "departureDate": display.departure_date.isoformat(),
        "returnDate": display.return_date.isoformat() if display.return_date else None,
        "resourceId": offer.resource_id,
        "sourceVersion": offer.source_version,
        "tourVersion": offer.tour_version,
        "salesVersion": offer.sales_version,
        "packageVersion": offer.package_version,
        "itinerary": offer.legs,
        "services": offer.services,
        "hotelName": selected[0]["hotelName"],
        "roomCount": len(selected),
        "passengerCount": len(payload.passengers),
        "rooms": selected,
        "totals": [amount.model_dump(mode="json") for amount in totals],
        "inventoryStatus": "NEEDS_RESERVATION_CONFIRMATION",
    }


def _selection_snapshot(payload: ErpTourCheckout) -> dict[str, Any]:
    selection = payload.model_dump(mode="json", exclude={"quote_version", "coupon"})
    for passenger in selection["passengers"]:
        for field in ("nationality", "phone", "email"):
            if passenger[field] is None:
                del passenger[field]
    return selection


class ErpTourCheckoutService:
    def __init__(self, session: AsyncSession, erp: AvinaClient = avina_client) -> None:
        self.session = session
        self.repository = ErpCheckoutRepository(session)
        self.erp = erp

    async def offer(self, publication_id: UUID) -> TourOffer:
        try:
            catalog = await self.erp.catalog()
        except AvinaError as error:
            raise HTTPException(
                503, "اطلاعات زنده تور از آوینا در دسترس نیست."
            ) from error
        product = next(
            (item for item in catalog if item.get("id") == str(publication_id)), None
        )
        if product is None:
            raise HTTPException(409, UNAVAILABLE)
        try:
            offer = _source_offer(product, datetime.now(UTC))
        except (
            KeyError,
            ValueError,
            TypeError,
            InvalidOperation,
            ValidationError,
        ) as error:
            raise HTTPException(409, UNAVAILABLE) from error
        hidden = await self.session.scalar(
            text("""
            SELECT hidden FROM avina_tour_editorial
            WHERE kind = 'tour' AND resource_id = :resource_id
        """),
            {"resource_id": offer.resource_id},
        )
        await self.session.commit()
        if hidden:
            raise HTTPException(409, UNAVAILABLE)
        return offer

    async def _review(
        self, payload: ErpTourCheckout
    ) -> tuple[dict[str, Any], ErpTourReview]:
        offer = await self.offer(payload.publication_id)
        try:
            plan = _plan(offer, payload)
        except (ValueError, InvalidOperation) as error:
            raise HTTPException(409, UNAVAILABLE) from error
        snapshot = _selection_snapshot(payload)
        version = _fingerprint({"selection": snapshot, "offer": plan})
        return plan, ErpTourReview.model_validate({**plan, "quoteVersion": version})

    async def review(self, payload: ErpTourCheckout) -> ErpTourReview:
        _, review = await self._review(payload)
        return review

    async def create(
        self,
        customer_id: int,
        key: UUID,
        payload: ErpTourCheckout,
        verified_phone: str | None = None,
    ) -> ErpTourPreInvoiceRead:
        selection = _selection_snapshot(payload)
        if payload.coupon:
            selection["coupon"] = payload.coupon.model_dump()
        fingerprint = _fingerprint({"checkoutKind": "tour", "selection": selection})
        existing = await self.repository.get(key)
        if existing is not None:
            self._resume(existing, customer_id, fingerprint)
            return await self._register_contract(existing, payload)
        plan, review = await self._review(payload)
        if payload.quote_version != review.quote_version:
            raise HTTPException(
                409, "قیمت یا انتخاب‌های تور تغییر کرده است. دوباره بررسی کنید."
            )
        sales_coupon = None
        if payload.coupon:
            sales_coupon = await confirmed_coupon(
                self.erp, selection["coupon"], verified_phone, review.totals, "TOUR"
            )
            gross = str(int(Decimal(review.totals[0].amount)))
            review.coupon = {
                "code": sales_coupon["code"],
                "discount": sales_coupon["discount"],
                "gross": gross,
                "net": str(int(gross) - int(sales_coupon["discount"])),
            }
        people = self._passengers(payload)
        try:
            identity_check = await self.erp.check_people(people)
        except AvinaError as error:
            raise HTTPException(
                503, "بررسی هویت مسافران در آوینا در دسترس نیست."
            ) from error
        if identity_check is None or len(identity_check) != len(people):
            raise HTTPException(503, "بررسی هویت مسافران در آوینا در دسترس نیست.")
        if any(not result["valid"] for result in identity_check):
            raise HTTPException(422, "مشخصات هویتی یک یا چند مسافر نیاز به اصلاح دارد.")
        now = datetime.now(UTC)
        if any(
            departure_has_passed(leg["departureAt"], now=now) is not False
            for leg in plan["itinerary"]
        ):
            raise HTTPException(409, UNAVAILABLE)
        row = await self.repository.insert(
            ErpFlightCheckout(
                id=key,
                customer_id=customer_id,
                external_id=f"JB-PRE-{key.hex.upper()}",
                request_fingerprint=fingerprint,
                state="prepared",
                request_payload={
                    "checkoutKind": "tour",
                    "selection": selection,
                    **({"salesCoupon": sales_coupon} if sales_coupon else {}),
                    "offer": plan,
                    "review": review.model_dump(mode="json"),
                },
            )
        )
        self._resume(row, customer_id, fingerprint)
        return await self._register_contract(row, payload)

    @staticmethod
    def _passengers(payload: ErpTourCheckout) -> list[dict[str, Any]]:
        return [
            person_payload(
                first_name=row.first_name,
                last_name=row.last_name,
                birth_date=row.birth_date.isoformat(),
                national_id=row.national_code,
                passport_number=row.passport_number,
                passport_expiry=row.passport_expiry.isoformat()
                if row.passport_expiry
                else None,
                passport_first=row.passport_first_name,
                passport_last=row.passport_last_name,
                nationality=row.nationality,
                gender=row.gender,
                role="passenger",
            )
            for row in payload.passengers
        ]

    async def _register_contract(
        self, row: ErpFlightCheckout, payload: ErpTourCheckout
    ) -> ErpTourPreInvoiceRead:
        invoice = self._receipt(row)
        if invoice.contract_number:
            return invoice
        external = row.external_id
        contact = payload.buyer
        try:
            try:
                response = await self.erp.status(external)
            except AvinaError as error:
                if error.status != 404:
                    raise
                if invoice.state == "expired":
                    raise HTTPException(
                        409, "مهلت این پیش‌فاکتور تمام شده است."
                    ) from error
                first, _, last = contact.full_name.partition(" ")
                buyer = person_payload(
                    first_name=first,
                    last_name=last or first,
                    birth_date=None,
                    role="customer",
                )
                buyer["displayName"] = contact.full_name
                payer = (
                    await self.erp.request(
                        "PUT", f"buyer-profile/{row.customer_id}", payload=buyer
                    )
                ).get("data") or {}
                travelers = []
                for person in self._passengers(payload):
                    saved = (await self.erp.person(person)).get("data") or {}
                    if not saved.get("id"):
                        raise HTTPException(
                            502, "شناسه مسافر از آوینا دریافت نشد."
                        ) from None
                    travelers.append(
                        {
                            "customerId": saved["id"],
                            "displayNameSnapshot": saved.get("displayName")
                            or person["displayName"],
                            "birthDate": person["birthDate"],
                        }
                    )
                if not payer.get("id"):
                    raise HTTPException(
                        502, "شناسه خریدار از آوینا دریافت نشد."
                    ) from None
                traveler_ids = {traveler["customerId"] for traveler in travelers}
                if len(traveler_ids) != len(travelers):
                    raise HTTPException(422, "مسافر تکراری مجاز نیست.") from None
                response = await self.erp.request(
                    "POST",
                    f"dated-tour-orders/{external}",
                    payload={
                        "publicationId": str(payload.publication_id),
                        "customerId": payer["id"],
                        "buyerContact": {
                            "name": contact.full_name,
                            "phone": contact.phone,
                            "address": contact.address,
                            "postalCode": contact.postal_code or "",
                            **(
                                {"landline": contact.landline}
                                if contact.landline
                                else {}
                            ),
                        },
                        "passengers": travelers,
                        "rooms": [
                            {
                                "publicationId": str(room.price_publication_id),
                                "roomCode": room.room_code,
                                "passengerIndexes": room.passenger_indexes,
                            }
                            for room in payload.rooms
                        ],
                        **(
                            {"salesCoupon": row.request_payload["salesCoupon"]}
                            if row.request_payload.get("salesCoupon")
                            else {}
                        ),
                        "expectedTotals": [
                            total.model_dump(mode="json") for total in invoice.totals
                        ],
                    },
                )
        except AvinaError as error:
            if error.status in {400, 409, 422}:
                raise HTTPException(
                    409, "آوینا نرخ یا اطلاعات تور را نپذیرفت. دوباره بررسی کنید."
                ) from error
            raise HTTPException(
                503, "ثبت قرارداد در آوینا کامل نشد. همین درخواست را دوباره بفرستید."
            ) from error

        try:
            data = contract_receipt(response, external)
        except AvinaError as error:
            raise HTTPException(502, str(error)) from error
        prior_id = contract_identifier(row.erp_contract_id)
        if prior_id and prior_id != data["contractId"]:
            raise HTTPException(502, "پاسخ ثبت قرارداد در آوینا معتبر نبود.")
        await self.repository.save_verified_receipt(row, data)
        return await self.read(row.customer_id, row.id)

    @staticmethod
    def _resume(
        row: ErpFlightCheckout, customer_id: int, fingerprint: str
    ) -> ErpTourPreInvoiceRead:
        if row.customer_id != customer_id:
            raise HTTPException(404, "پیش‌فاکتور پیدا نشد.")
        if (
            row.request_payload.get("checkoutKind") != "tour"
            or row.request_fingerprint != fingerprint
        ):
            raise HTTPException(409, "این شناسه برای سفارش دیگری به کار رفته است.")
        return ErpTourCheckoutService._receipt(row)

    @staticmethod
    def _receipt(row: ErpFlightCheckout) -> ErpTourPreInvoiceRead:
        first_departure = min(
            datetime.fromisoformat(leg["departureAt"])
            for leg in row.request_payload["offer"]["itinerary"]
        )
        expires = min(row.created_at + timedelta(minutes=15), first_departure)
        number = linked_contract_number(
            row.erp_contract_id, row.erp_contract_number, row.erp_status
        )
        if number and row.erp_status == "CANCELLED":
            state = "cancelled"
        elif expires <= datetime.now(UTC):
            state = "expired"
        else:
            state = "awaiting_payment" if number else "processing"
        return ErpTourPreInvoiceRead.model_validate(
            {
                **row.request_payload["review"],
                "id": row.id,
                "preInvoiceNumber": row.external_id,
                "contractNumber": number,
                "createdAt": row.created_at,
                "expiresAt": expires,
                "state": state,
            }
        )

    async def recent(self, customer_id: int) -> list[ErpTourPreInvoiceRead]:
        return [
            self._receipt(row)
            for row in await self.repository.recent(customer_id, "tour")
        ]

    async def read(self, customer_id: int, key: UUID) -> ErpTourPreInvoiceRead:
        row = await self.repository.owned(key, customer_id, "tour")
        if row is None:
            raise HTTPException(404, "پیش‌فاکتور پیدا نشد.")
        return self._receipt(row)

    async def retry(self, customer_id: int, key: UUID) -> ErpTourPreInvoiceRead:
        row = await self.repository.owned(key, customer_id, "tour")
        if row is None:
            raise HTTPException(404, "پیش‌فاکتور پیدا نشد.")
        try:
            selection = row.request_payload["selection"]
            payload = ErpTourCheckout.model_validate(selection)
        except (KeyError, ValidationError) as error:
            raise HTTPException(
                409, "اطلاعات این درخواست برای پیگیری کامل نیست."
            ) from error
        fingerprint = _fingerprint({"checkoutKind": "tour", "selection": selection})
        self._resume(row, customer_id, fingerprint)
        return await self._register_contract(row, payload)
