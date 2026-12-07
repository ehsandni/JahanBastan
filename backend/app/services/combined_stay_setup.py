"""Create missing stays only from explicit, validated workbook definitions."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import replace
from typing import TYPE_CHECKING

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Hotel,
    PublicationStatus,
    TourCombinedPackage,
    TourCombinedPackageHotel,
)
from app.repositories.combined_excel import load_import_hotels
from app.services.combined_hotel_names import combined_hotel_key
from app.services.excel_pricing import WorkbookValidationError
from app.services.import_hotel_choices import ImportHotelChoices

if TYPE_CHECKING:
    from app.services.combined_excel import CombinedImportRow


async def prepare_stays(
    session: AsyncSession,
    tour_id: int,
    rows: list[CombinedImportRow],
    packages: list[TourCombinedPackage],
    *,
    choices: ImportHotelChoices | None = None,
) -> int:
    from app.services.combined_excel import _matching_assignments

    choices = choices or ImportHotelChoices()
    pending = [
        i
        for i, row in enumerate(rows)
        if sum(_matching_assignments(row, p) is not None for p in packages) != 1
    ]
    errors = []
    if not pending:
        choices.validate_used(errors)
        if errors:
            raise WorkbookValidationError(errors)
        return 0
    hotels = await load_import_hotels(session)
    by_name: dict[str, list[Hotel]] = {}
    for hotel in hotels:
        if hotel.status == PublicationStatus.ARCHIVED:
            continue
        by_name.setdefault(combined_hotel_key(hotel.name), []).append(hotel)
    configured_cities = defaultdict(set)
    observed_cities = defaultdict(set)
    nights_by_city = defaultdict(set)
    for package in packages:
        for i, stay in enumerate(package.hotels):
            configured_cities[len(package.hotels), i].add(stay.hotel.destination_id)
            nights_by_city[len(package.hotels), stay.hotel.destination_id].add(
                stay.nights
            )
    route_pairs = {
        frozenset(stay.hotel.destination_id for stay in p.hotels)
        for p in packages
        if len(p.hotels) == 2
    }
    pair_cities = next(iter(route_pairs)) if len(route_pairs) == 1 else frozenset()
    for row in rows:
        for i, entry in enumerate(row.hotels):
            matches = by_name.get(combined_hotel_key(entry.hotel_name or ""), [])
            if len(matches) == 1:
                observed_cities[len(row.hotels), i].add(matches[0].destination_id)

    planned = {}
    for index in pending:
        row = rows[index]
        resolved = []
        patterns = {
            tuple(h.nights for h in p.hotels)
            for p in packages
            if len(p.hotels) == len(row.hotels)
        }
        inherited = next(iter(patterns)) if len(patterns) == 1 else None
        for position, entry in enumerate(row.hotels):
            candidates = by_name.get(combined_hotel_key(entry.hotel_name or ""), [])
            slot = (len(row.hotels), position)
            configured = configured_cities[slot]
            observed = observed_cities[slot]
            cities = (configured & observed) or configured or observed
            review_conflict = False
            # Two-city workbooks can list the stays in the opposite order to the tour.
            if len(row.hotels) == 2 and len(pair_cities) == 2:
                sibling = row.hotels[1 - position]
                sibling_cities = {
                    h.destination_id
                    for h in by_name.get(
                        combined_hotel_key(sibling.hotel_name or ""), []
                    )
                } & pair_cities
                own_cities = {h.destination_id for h in candidates} & pair_cities
                if len(sibling_cities) == 1 and own_cities != sibling_cities:
                    cities = pair_cities - sibling_cities
                elif len(own_cities) == 1 and not sibling_cities:
                    cities = own_cities
                elif len(sibling_cities) == 1 and own_cities == sibling_cities:
                    # Two exact names in one city conflict with the two-city route.
                    cities = configured or pair_cities
                    review_conflict = len(cities) > 1
                else:
                    cities = (pair_cities & (configured | observed)) or pair_cities
            candidates = [h for h in candidates if h.destination_id in cities]
            if len(candidates) == 1 and not review_conflict:
                hotel = candidates[0]
            else:
                hotel = choices.resolve(
                    entry.row_number,
                    entry.hotel_name or "",
                    cities - {None},
                    hotels,
                    errors,
                )
                if hotel is None:
                    continue
            if entry.nights is None:
                if len(row.hotels) == 2 and len(pair_cities) == 2:
                    nights = nights_by_city[2, hotel.destination_id]
                    if len(nights) == 1:
                        entry = replace(entry, nights=next(iter(nights)))
                elif inherited is not None:
                    entry = replace(entry, nights=inherited[position])
            resolved.append((entry, hotel))
        if len(resolved) != len(row.hotels):
            continue
        if (
            len(resolved) == 2
            and len(pair_cities) == 2
            and {h.destination_id for _, h in resolved} != pair_cities
        ):
            errors.append(
                {
                    "row": row.row_number,
                    "message": "از هر یک از دو شهر مسیر یک هتل انتخاب کنید.",
                }
            )
            continue
        rows[index] = replace(
            row,
            hotels=tuple(
                replace(original, selected_hotel_id=hotel.id)
                for original, (_, hotel) in zip(row.hotels, resolved, strict=True)
            ),
        )
        if any(_matching_assignments(rows[index], p) for p in packages):
            continue
        missing_nights = [
            entry.row_number for entry, _ in resolved if entry.nights is None
        ]
        if missing_nights:
            errors.extend(
                {
                    "row": n,
                    "message": "تعداد شب این اقامت را در تنظیمات تور مشخص کنید.",
                }
                for n in missing_nights
            )
            continue
        key = tuple(sorted(hotel.id for _, hotel in resolved))
        if len(set(key)) != len(key):
            errors.append(
                {"row": row.row_number, "message": "یک هتل در ترکیب تکرار شده است."}
            )
            continue
        signature = tuple((h.id, e.nights, e.service_type) for e, h in resolved)
        if key in planned and planned[key][0] != signature:
            errors.append(
                {
                    "row": row.row_number,
                    "message": "اقامت یک ترکیب در تاریخ‌های فایل یکسان نیست.",
                }
            )
        planned[key] = (signature, resolved)
    choices.validate_used(errors)
    if len(packages) + len(planned) > 100:
        errors.append({"row": 1, "message": "حداکثر ۱۰۰ ترکیب در هر تور مجاز است."})
    if errors:
        await session.rollback()
        raise WorkbookValidationError(errors)
    if not planned:
        return 0
    next_order = max((p.display_order for p in packages), default=-1) + 1
    for _, resolved in planned.values():
        package = TourCombinedPackage(
            tour_id=tour_id,
            title=" + ".join(h.name for _, h in resolved)[:160],
            display_order=next_order,
            hotels=[
                TourCombinedPackageHotel(
                    hotel=h,
                    hotel_id=h.id,
                    nights=e.nights,
                    board_type=e.service_type,
                    display_order=i,
                )
                for i, (e, h) in enumerate(resolved)
            ],
        )
        session.add(package)
        packages.append(package)
        next_order += 1
    return len(planned)
