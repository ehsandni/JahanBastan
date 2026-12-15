"""Image identities come only from the same unambiguous published hotel profile."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.repositories.rubi_catalog import attach_hotel_profiles
from app.services.rubi_catalog import PublicTourHotel


def profile(number: int, code: str | None):
    return SimpleNamespace(
        id=number,
        image_id=number * 10,
        slug=f"profile-{number}",
        name=f"Hotel {number}",
        hotel_code=code,
        avina_identification_code=None,
        english_name=None,
        city="Izmir",
        title="Izmir",
        country="Turkey",
    )


def rows(items):
    result = Mock()
    result.all.return_value = items
    return result


@pytest.mark.asyncio
@pytest.mark.parametrize("count", [1, 100])
async def test_hotel_cards_use_published_gallery_in_two_bounded_queries(count: int):
    hotels = [
        PublicTourHotel(id=str(i), name="A", identificationCode="matched")
        for i in range(count)
    ]
    session = AsyncMock()
    session.execute.side_effect = [
        rows([profile(1, "matched"), profile(2, "other")]),
        rows([(1, 10), (1, 16), (1, 12)]),
    ]

    await attach_hotel_profiles(session, [SimpleNamespace(hotels=hotels)])

    assert session.execute.await_count == 2
    assert all(h.profileSlug == "profile-1" for h in hotels)
    assert all(h.profileImageIds == [10, 16, 12] for h in hotels)
    profile_query, gallery_query = [
        str(c.args[0]) for c in session.execute.await_args_list
    ]
    assert "hotels.status" in profile_query and "destinations.status" in profile_query
    assert "hotel_images.display_order" in gallery_query


@pytest.mark.asyncio
async def test_ambiguous_hotel_is_not_linked_to_unrelated_profile_or_gallery():
    hotel = PublicTourHotel(id="a", name="A", identificationCode="duplicate")
    session = AsyncMock()
    session.execute.return_value = rows(
        [profile(1, "duplicate"), profile(2, "duplicate")]
    )
    await attach_hotel_profiles(session, [SimpleNamespace(hotels=[hotel])])
    assert session.execute.await_count == 1
    assert hotel.profileSlug is None
    assert hotel.profileImageIds == []


@pytest.mark.asyncio
async def test_profile_name_matches_only_with_the_same_city_and_country():
    city = {"name": "Izmir", "country": {"name": "Turkey"}}
    hotel = PublicTourHotel(id="room", name="Hotel-1", city=city)
    other = PublicTourHotel(
        id="unknown", name="Hotel 1", city={**city, "name": "Bodrum"}
    )
    session = AsyncMock()
    session.execute.side_effect = [rows([profile(1, None)]), rows([])]
    await attach_hotel_profiles(session, [SimpleNamespace(hotels=[hotel, other])])
    assert hotel.profileSlug == "profile-1"
    assert hotel.profileImageIds == [10]
    assert other.profileSlug is None
    assert other.profileImageIds == []
