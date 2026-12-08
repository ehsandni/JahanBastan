"""Hotel list metadata supports mobile filters without per-hotel detail requests."""

from app.schemas.catalog import HotelSummary


def test_hotel_list_preserves_filter_metadata() -> None:
    hotel = HotelSummary.model_validate(
        {
            "id": 1,
            "slug": "sample",
            "name": "Sample",
            "star_rating": 5,
            "guest_rating": None,
            "summary": "Sample",
            "address": None,
            "image_id": None,
            "gallery_image_ids": [],
            "base_price": None,
            "currency": "IRT",
            "is_featured": False,
            "destination": {
                "id": 1,
                "slug": "city",
                "title": "City",
                "country": "Country",
                "city": "City",
                "summary": "City",
                "image_id": None,
                "best_travel_time": None,
                "is_featured": False,
            },
            "amenities_description": "استخر|وای‌فای",
            "dining_description": "صبحانه|شام",
            "service_category": "ساحلی",
            "service_type": "UALL",
        }
    ).model_dump(by_alias=True)
    assert hotel["amenitiesDescription"] == "استخر|وای‌فای"
    assert hotel["diningDescription"] == "صبحانه|شام"
    assert hotel["serviceCategory"] == "ساحلی"
    assert hotel["serviceType"] == "UALL"
