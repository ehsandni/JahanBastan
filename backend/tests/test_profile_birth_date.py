"""The mobile Jalali selectors keep the existing date-only profile contract."""

import asyncio
from datetime import UTC, date, datetime

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.models import CustomerUser
from app.repositories.customer_commerce import CustomerCommerceRepository
from app.schemas.account import CustomerAccount, CustomerAccountUpdate


@pytest.mark.parametrize("value", ["1990-03-21", "2000-02-29", "2021-03-20", None, ""])
def test_mobile_birth_date_is_saved_and_read_back_without_a_timezone_shift(value):
    # Only the customer table is created, in memory. No configured server is used.
    engine = create_engine("sqlite://")

    @event.listens_for(engine, "connect")
    def provide_postgres_now(connection, _record):
        connection.create_function(
            "now", 0, lambda: datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
        )

    CustomerUser.__table__.create(engine)
    try:
        with Session(engine) as session:
            customer = CustomerUser(
                id=1,
                email="profile-test@example.com",
                full_name="Test Profile",
                password_hash="unused-test-value",
                birth_date=date(1980, 1, 1),
            )
            session.add(customer)
            session.commit()
            payload = CustomerAccountUpdate.model_validate(
                {"fullName": "Test Profile", "birthDate": value}
            )

            class ProfileSession:
                async def flush(self):
                    session.flush()

            repository = CustomerCommerceRepository(ProfileSession())
            asyncio.run(
                repository.update_profile(
                    customer, **payload.model_dump(by_alias=False)
                )
            )
            session.commit()
            session.expunge_all()
            restored = session.get(CustomerUser, 1)
            expected = date.fromisoformat(value) if value else None
            assert restored.birth_date == expected
            public = CustomerAccount.model_validate(restored).model_dump(
                mode="json", by_alias=True
            )
            assert public["birthDate"] == (value or None)
    finally:
        engine.dispose()


@pytest.mark.parametrize(
    "value", ["1990-02-30", "1990-01", "1400/12/30", {"year": 1369}]
)
def test_invalid_or_partial_birth_dates_are_rejected(value):
    with pytest.raises(ValidationError):
        CustomerAccountUpdate.model_validate({"birthDate": value})


def test_omitting_birth_date_remains_distinct_from_clearing_it():
    assert "birth_date" not in CustomerAccountUpdate.model_validate({}).model_fields_set
    assert (
        "birth_date"
        in CustomerAccountUpdate.model_validate({"birthDate": None}).model_fields_set
    )
