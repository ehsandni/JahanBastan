"""Dates from the mobile passenger selectors survive creation and list reads."""

import asyncio
from datetime import UTC, date, datetime

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.models import CustomerPassenger, CustomerUser
from app.repositories.customer_commerce import CustomerCommerceRepository
from app.schemas.account import CustomerPassengerRead, CustomerPassengerWrite


def passenger_payload(value):
    return CustomerPassengerWrite.model_validate(
        {
            "firstName": "Test",
            "lastName": "Traveler",
            "gender": "female",
            "nationalCode": "0000000001",
            "birthDate": value,
        }
    )


@pytest.mark.parametrize("value", ["1990-03-21", "2000-02-29", "2021-03-20"])
def test_passenger_creation_and_list_preserve_the_selected_date(value):
    # This database is isolated from localhost's real server and user account.
    engine = create_engine("sqlite://")

    @event.listens_for(engine, "connect")
    def provide_postgres_now(connection, _record):
        connection.create_function(
            "now", 0, lambda: datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S")
        )

    CustomerUser.__table__.create(engine)
    CustomerPassenger.__table__.create(engine)
    try:
        with Session(engine) as session:
            session.add(
                CustomerUser(
                    id=1,
                    email="passenger-test@example.com",
                    full_name="Test Profile",
                    password_hash="unused-test-value",
                )
            )
            session.commit()

            class PassengerSession:
                def add(self, passenger):
                    # SQLite does not generate PostgreSQL BigInteger identities.
                    passenger.id = 101
                    session.add(passenger)

                async def flush(self):
                    session.flush()

                async def scalars(self, statement):
                    return session.scalars(statement)

            repository = CustomerCommerceRepository(PassengerSession())
            payload = passenger_payload(value)
            asyncio.run(
                repository.create_passenger(1, **payload.model_dump(by_alias=False))
            )
            session.commit()
            session.expunge_all()
            rows = asyncio.run(repository.list_passengers(1, None))
            assert len(rows) == 1
            assert rows[0].birth_date == date.fromisoformat(value)
            public = CustomerPassengerRead.model_validate(rows[0]).model_dump(
                mode="json", by_alias=True
            )
            assert public["birthDate"] == value
            assert asyncio.run(repository.list_passengers(2, None)) == []
    finally:
        engine.dispose()


@pytest.mark.parametrize("value", [None, "", "1990-02-30", "1990-03", "1369/01/01"])
def test_required_passenger_birth_date_rejects_empty_partial_or_non_iso_dates(value):
    with pytest.raises(ValidationError):
        passenger_payload(value)
