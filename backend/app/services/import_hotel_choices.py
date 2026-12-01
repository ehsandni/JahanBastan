"""Operator-confirmed choices for unresolved workbook hotel names."""

from __future__ import annotations

import hashlib
import re
from difflib import SequenceMatcher
from typing import Any

from app.models import Hotel, PublicationStatus


def _words(value: str) -> str:
    return " ".join(re.findall(r"[^\W_]+", value.casefold()))


def _similarity(source: str, name: str) -> float:
    candidate = _words(name)
    if not source or not candidate:
        return 0
    ratio = SequenceMatcher(None, source, candidate).ratio()
    common = set(source.split()) & set(candidate.split())
    overlap = len(common) / len(set(source.split()) | set(candidate.split()))
    return ratio + 0.4 * overlap + 0.45 * (f" {source} " in f" {candidate} ")


class ImportHotelChoices:
    def __init__(self, scope: str = "", selected: dict[str, int] | None = None) -> None:
        self.scope = scope
        self.selected = selected or {}
        self.used: set[str] = set()
        self.cache: dict[str, list[Hotel]] = {}

    def resolve(
        self,
        row: int,
        name: str,
        city_id: int | None,
        hotels: list[Hotel],
        errors: list[dict[str, Any]],
    ) -> Hotel | None:
        if not name or city_id is None:
            errors.append(
                {
                    "row": row,
                    "message": f"نام یا شهر اقامت «{name}» مشخص نیست.",
                }
            )
            return None
        key = hashlib.sha256(f"{self.scope}|{city_id}|{name}".encode()).hexdigest()
        if key not in self.cache:
            source = _words(name)
            eligible = (
                h
                for h in hotels
                if h.destination_id == city_id
                and h.status != PublicationStatus.ARCHIVED
            )
            self.cache[key] = sorted(
                eligible, key=lambda h: (-_similarity(source, h.name), h.name, h.id)
            )[:8]
        candidates = self.cache[key]
        for hotel in candidates:
            if self.selected.get(key) == hotel.id:
                self.used.add(key)
                return hotel
        errors.append(
            {
                "row": row,
                "message": (
                    f"هتل «{name}» تطبیق یکتا ندارد؛ هتل همین شهر را انتخاب کنید."
                    if candidates
                    else f"برای «{name}» هتل قابل انتخابی در این شهر ثبت نشده است."
                ),
                "matchKey": key,
                "sourceName": name,
                "candidates": [
                    {
                        "id": h.id,
                        "name": h.name,
                        "code": h.hotel_code,
                        "city": h.city or (h.destination.city if h.destination else ""),
                    }
                    for h in candidates
                ],
            }
        )
        return None

    def validate_used(self, errors: list[dict[str, Any]]) -> None:
        if self.selected.keys() - self.used:
            errors.append(
                {
                    "row": 1,
                    "message": "انتخاب‌ها را پاک کنید و دوباره پیش‌نمایش بگیرید.",
                }
            )
