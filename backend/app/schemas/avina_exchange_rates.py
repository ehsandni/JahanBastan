"""Approved sell-rate projection shared by the Avina site APIs."""

from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field


class AvinaSellRate(BaseModel):
    currencyCode: Literal["USD", "EUR", "TRY"]
    quoteCurrencyCode: Literal["IRR"]
    rateType: Literal["SELL"]
    rate: Decimal = Field(gt=0, max_digits=25, decimal_places=10)
    validFrom: AwareDatetime
    validTo: AwareDatetime | None


class AvinaExchangeRates(BaseModel):
    data: list[AvinaSellRate] = Field(max_length=3)
