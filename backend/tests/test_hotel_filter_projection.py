"""Regression coverage for the lightweight hotel filter directory."""

from typing import cast
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.api.routes.catalog import list_hotels
from app.schemas.catalog import HotelFilterList


@pytest.mark.asyncio
@pytest.mark.parametrize("size", [1, 100])
async def test_filter_cards_have_constant_query_count(size: int) -> None:
    # Intentionally omit all price, gallery and description tables/columns.
    # Any accidental read from those tables should fail this test.
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE destinations (id INTEGER PRIMARY KEY, title TEXT, "
            "slug TEXT, country TEXT, status TEXT)"
        )
        conn.exec_driver_sql(
            "CREATE TABLE hotels (id INTEGER PRIMARY KEY, name TEXT, slug TEXT, "
            "destination_id INTEGER, star_rating INTEGER, region TEXT, "
            "image_id INTEGER, "
            "service_type TEXT, service_category TEXT, amenities_description TEXT, "
            "dining_description TEXT, is_featured BOOLEAN, status TEXT, "
            "max_guests INTEGER)"
        )
        conn.exec_driver_sql(
            "INSERT INTO destinations VALUES "
            "(1, 'City', 'city', 'Country', 'published')"
        )
        conn.exec_driver_sql(
            "INSERT INTO hotels VALUES (?, 'Hotel', ?, 1, 5, 'Beach', 10, "
            "'BB', 'resort', 'pool', NULL, 0, 'published', 3)",
            [(index, f"hotel-{index}") for index in range(1, 102)],
        )
        conn.exec_driver_sql("UPDATE hotels SET status='draft' WHERE id=1")

    statements: list[str] = []
    event.listen(
        engine,
        "before_cursor_execute",
        lambda conn, cursor, sql, *args: statements.append(sql),
    )
    with Session(engine) as session:
        # Exercise the actual ORM loader options and serialization in memory.
        adapter = AsyncMock(spec=AsyncSession)
        adapter.scalar.side_effect = session.scalar
        adapter.scalars.side_effect = session.scalars
        page = await list_hotels(
            cast(AsyncSession, adapter),
            page_size=size,
            offset=0,
            destination_slug="city",
            min_stars=4,
            q=None,
            country=None,
            passenger_count=2,
            view="filters",
        )
        assert isinstance(page, HotelFilterList)
        assert page.total == 100
        assert len(page.items) == size
        row = page.model_dump(by_alias=True)["items"][0]
        assert row["slug"] == "hotel-2"
        assert row["destination"]["slug"] == "city"
        assert row["amenitiesDescription"] == "pool"
        assert row["serviceType"] == "BB"
        assert "basePrice" not in row
        assert len(statements) == 2

    engine.dispose()
