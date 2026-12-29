"""Buyer inputs and authoritative local Avina tour pre-invoices."""

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import ConfigDict, EmailStr, Field, StringConstraints, field_validator

from app.schemas.erp_checkout import CouponInput, ErpCheckoutSchema

Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]


class TourCheckoutInput(ErpCheckoutSchema):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ErpTourBuyer(TourCheckoutInput):
    full_name: Name
    phone: Annotated[str, StringConstraints(pattern=r"^\+?[0-9]{8,15}$")]
    address: Annotated[str, StringConstraints(min_length=3, max_length=500)]
    postal_code: Annotated[str, StringConstraints(pattern=r"^[0-9]{10}$")] | None = None
    landline: Annotated[str, StringConstraints(pattern=r"^\+?[0-9]{8,15}$")] | None = (
        None
    )


class ErpTourPassenger(TourCheckoutInput):
    first_name: Name
    last_name: Name
    birth_date: date
    national_code: Annotated[str, StringConstraints(pattern=r"^[0-9]{10}$")] | None = (
        None
    )
    passport_number: (
        Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{4,24}$")] | None
    ) = None
    passport_first_name: Name | None = None
    passport_last_name: Name | None = None
    passport_expiry: date | None = None
    gender: Literal["female", "male"]
    nationality: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] | None = None
    phone: Annotated[str, StringConstraints(max_length=32)] | None = None
    email: EmailStr | None = None

    @field_validator("passport_number", "passport_first_name", "passport_last_name")
    @classmethod
    def uppercase_passport_data(cls, value: str | None) -> str | None:
        return value.upper() if value else None


class ErpTourRoomSelection(TourCheckoutInput):
    price_publication_id: UUID
    room_code: str = Field(min_length=1, max_length=2000)
    passenger_indexes: list[int] = Field(min_length=1, max_length=30)


class ErpTourCheckout(TourCheckoutInput):
    coupon: CouponInput | None = None
    publication_id: UUID
    buyer: ErpTourBuyer
    passengers: list[ErpTourPassenger] = Field(min_length=1, max_length=30)
    rooms: list[ErpTourRoomSelection] = Field(min_length=1, max_length=20)
    quote_version: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")


class ErpTourAmount(ErpCheckoutSchema):
    currency_code: str
    amount: str


class ErpTourRoom(ErpCheckoutSchema):
    price_publication_id: UUID
    room_code: str
    hotel_id: str
    room_type_id: str
    board: str | None = None
    name: str
    hotel_name: str
    check_in: date
    check_out: date
    adults: int
    child_age_ranges: list[tuple[int, int]]
    prices: list[ErpTourAmount]


class ErpTourFlightLeg(ErpCheckoutSchema):
    origin: str
    destination: str
    departure_at: datetime
    arrival_at: datetime
    carrier: str
    number: str


class ErpTourOffer(ErpCheckoutSchema):
    flights: list[ErpTourFlightLeg] = Field(default_factory=list)
    publication_id: UUID
    title: str
    route_label: str
    departure_date: date
    return_date: date | None
    passport_required: bool
    rooms: list[ErpTourRoom]


class ErpTourReview(ErpCheckoutSchema):
    coupon: dict[str, str] | None = None
    title: str
    route_label: str
    departure_date: date
    hotel_name: str
    room_count: int
    passenger_count: int
    totals: list[ErpTourAmount]
    quote_version: str


class ErpTourPreInvoiceRead(ErpTourReview):
    id: UUID
    pre_invoice_number: str
    contract_number: str | None = None
    state: Literal["processing", "awaiting_payment", "expired", "cancelled"]
    payment_enabled: Literal[False] = False
    created_at: datetime
    expires_at: datetime
