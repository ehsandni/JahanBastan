import re
from datetime import datetime

from pydantic import UUID4, ConfigDict, EmailStr, Field, field_validator

from app.schemas.support import SupportSchema


class ApplicationInput(SupportSchema):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=150)
    phone: str = Field(min_length=10, max_length=32)

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str) -> str:
        digits = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
        number = re.sub(r"[\s()-]", "", value.translate(digits))
        if number.startswith("00"):
            number = "+" + number[2:]
        elif re.fullmatch(r"0[1-9][0-9]{9}", number):
            number = "+98" + number[1:]
        elif re.fullmatch(r"9[0-9]{9}", number):
            number = "+98" + number
        if not re.fullmatch(r"\+[1-9][0-9]{9,14}", number):
            raise ValueError("invalid phone number")
        return number

    id: UUID4
    position: str = Field(min_length=1, max_length=120)
    email: EmailStr | None = Field(default=None, max_length=254)
    city: str | None = Field(default=None, max_length=100)
    experience: str = Field(min_length=1, max_length=4000)


class ApplicationRead(ApplicationInput):
    model_config = ConfigDict(from_attributes=True)
    created_at: datetime
    has_resume: bool
