"""Review an unresolved hotel within its stay city without changing the catalogue."""

from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.models import Hotel
from app.services import combined_stay_setup as setup
from app.services.combined_excel import CombinedHotelRow, CombinedImportRow
from app.services.excel_pricing import WorkbookValidationError


async def test_operator_selects_only_city_hotel_and_reuses_existing_package(
    monkeypatch,
):
    from app.models import TourCombinedPackage, TourCombinedPackageHotel
    from app.services.combined_excel import _matching_assignments
    from app.services.import_hotel_choices import ImportHotelChoices

    hotels = [
        Hotel(
            id=1,
            name="Grand Millennium Kuala Lumpur",
            destination_id=7,
            city="Kuala Lumpur",
        ),
        Hotel(id=2, name="Hotel Mi Waterloo", destination_id=8, city="Singapore"),
        Hotel(
            id=3,
            name="Waterloo",
            destination_id=7,
            city="Kuala Lumpur",
            status="archived",
        ),
    ]
    packages = [
        TourCombinedPackage(
            hotels=[
                TourCombinedPackageHotel(hotel=h, hotel_id=h.id, nights=n)
                for h, n in zip(hotels[:2], (4, 3), strict=True)
            ]
        )
    ]
    monkeypatch.setattr(setup, "load_import_hotels", AsyncMock(return_value=hotels))
    session = SimpleNamespace(rollback=AsyncMock(), add=Mock())
    row = CombinedImportRow(
        2,
        date(2026, 12, 19),
        (
            CombinedHotelRow(2, "", "Grand millennium Kuala", "BB", None, None),
            CombinedHotelRow(3, "", "WATERLO", "BB", None, None),
        ),
        {},
    )
    with pytest.raises(WorkbookValidationError) as pending:
        await setup.prepare_stays(session, 19, [row], packages)
    issues = pending.value.errors
    assert [[h["id"] for h in issue["candidates"]] for issue in issues] == [[1], [2]]
    keys = [issue["matchKey"] for issue in issues]
    with pytest.raises(WorkbookValidationError):
        await setup.prepare_stays(
            session,
            19,
            [row],
            packages,
            choices=ImportHotelChoices(selected={keys[0]: 2, keys[1]: 1}),
        )
    rows = [row]
    assert (
        await setup.prepare_stays(
            session,
            19,
            rows,
            packages,
            choices=ImportHotelChoices(selected={keys[0]: 1, keys[1]: 2}),
        )
        == 0
    )
    assert _matching_assignments(rows[0], packages[0])[3].hotel.id == 2
    assert row.hotels[1].hotel_name == "WATERLO"
    session.add.assert_not_called()
