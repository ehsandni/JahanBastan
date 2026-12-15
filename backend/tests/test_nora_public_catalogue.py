"""Nora imports must round-trip through the same public routes as editor content."""

import os
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.api.routes import catalog
from app.integrations.nora.catalog import CatalogRepository, save_native
from app.models import ArticleCategory, MediaAsset
from app.repositories.rubi_catalog import attach_hotel_profiles
from app.services.rubi_catalog import PublicTourHotel


@pytest.mark.asyncio
async def test_nora_public_catalogue_round_trip() -> None:
    url = os.getenv("ERP_CHECKOUT_TEST_DATABASE_URL")
    if not url:
        pytest.skip("PostgreSQL test database is not configured")
    engine = create_async_engine(url)
    try:
        # Roll back the catalogue and its media fixtures together.
        async with AsyncSession(engine) as session:
            await verify_public_resources(session)
            await session.rollback()
    finally:
        await engine.dispose()


async def verify_public_resources(session: AsyncSession) -> None:
    key = uuid4().hex
    category = "guide-" + key
    session.add(ArticleCategory(name=category, slug=category))
    photos = [
        MediaAsset(
            storage_key=f"{key}/{index}.jpg",
            original_name="test.jpg",
            mime_type="image/jpeg",
            byte_size=100,
            width=100,
            height=100,
        )
        for index in range(2)
    ]
    session.add_all(photos)
    await session.flush()

    async def publish(resource: str, **fields: object) -> int:
        values = {"status": "published", "slug": key, **fields}
        result = await save_native(session, resource, None, values, None, "")
        assert result["saved"] and session.in_transaction()
        return int(result["id"])

    common = {
        "summary": "Public summary",
        "description": "Description for the travel guide.",
        "internalNote": "editor-only",
    }
    country = "Country " + key
    country_id = await publish("countries", name=country)
    destination_id = await publish(
        "destinations", title="Izmir", city="Izmir", country=country, **common
    )
    hotel_id = await publish(
        "hotels",
        name="Hotel Test",
        destinationId=destination_id,
        hotelCode=key,
        starRating=5,
        imageId=photos[0].id,
        galleryImageIds=[photos[1].id],
        **common,
    )
    tour_id = await publish(
        "tours",
        title="Tour Test",
        destinationId=destination_id,
        hotelId=hotel_id,
        origin="Tehran",
        durationDays=5,
        **common,
    )
    article_id = await publish(
        "editorial-content",
        title="Guide Test",
        category=category,
        destinationId=destination_id,
        authorName="Editor",
        excerpt=common["summary"],
        body=common["description"],
    )
    assert any(
        row.id == country_id for row in (await catalog.list_countries(session)).items
    )
    assert (await catalog.get_destination(session, key)).id == destination_id
    assert (await catalog.get_hotel(session, key)).id == hotel_id
    assert (await catalog.get_tour(session, key)).id == tour_id
    assert (await catalog.get_article(session, key)).id == article_id

    for kind in ("flight", "train", "bus", "visa", "other"):
        slug = f"{kind}-{key}"
        fields = {}
        if kind == "flight":
            fields = {"originAirport": "IKA", "destinationAirport": "ADB"}
        if kind == "visa":
            fields = {"visaType": "tourist", "visaProcessingTime": "5 days"}
        service_id = await publish(
            "service-offers",
            slug=slug,
            country=country,
            serviceType=kind,
            title=f"{kind} Test",
            **fields,
            **common,
        )
        service = await catalog.get_service(session, slug)
        public = service.model_dump(mode="json", by_alias=True)
        assert public["id"] == service_id and public["serviceType"] == kind
        assert public["summary"] == common["summary"]
        assert "internalNote" not in public
        if kind == "visa":
            assert public["visaProcessingTime"] == "5 days"

    # Published hotel codes can be reassigned by the city numbering trigger.
    profile = await CatalogRepository(session).record("hotels", hotel_id)
    code = profile.hotel_code
    assert code

    # Count actual SQL statements, including relationship loads, across many rooms.
    calls: list[str] = []
    connection = (await session.connection()).sync_connection

    @event.listens_for(connection, "before_cursor_execute")
    def record_statement(conn, cursor, statement, params, context, many) -> None:
        calls.append(statement)

    rooms = [
        PublicTourHotel(id=str(i), name="Hotel Test", identificationCode=code)
        for i in range(100)
    ]
    await attach_hotel_profiles(session, [SimpleNamespace(hotels=rooms)])
    assert len(calls) == 2
    assert all(room.profileSlug == key for room in rooms)
    assert all(room.profileImageIds == [p.id for p in photos] for room in rooms)
