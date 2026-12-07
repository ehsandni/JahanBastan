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
    # Suppliers often join or split words, e.g. "Bayview" and "Bay View".
    ratio = SequenceMatcher(
        None, source.replace(" ", ""), candidate.replace(" ", "")
    ).ratio()
    common = set(source.split()) & set(candidate.split())
    overlap = len(common) / len(set(source.split()) | set(candidate.split()))
    return ratio + 0.4 * overlap + 0.45 * (f" {source} " in f" {candidate} ")


class ImportHotelChoices:
    def __init__(self, scope: str = "", selected: dict[str, int] | None = None) -> None:
        self.scope = scope
        self.selected = selected or {}
        self.used: set[str] = set()
        self.cache: dict[tuple[int, str], list[Hotel]] = {}

    def resolve(
        self,
        row: int,
        name: str,
        city_id: int | None | set[int] | frozenset[int],
        hotels: list[Hotel],
        errors: list[dict[str, Any]],
    ) -> Hotel | None:
        cities = {city_id} if isinstance(city_id, int) else set(city_id or ())
        if not name or not cities:
            errors.append(
                {
                    "row": row,
                    "message": f"نام یا شهر اقامت «{name}» مشخص نیست.",
                }
            )
            return None
        # A shared spelling can refer to different cities on different rows.
        context = ",".join(map(str, sorted(cities)))
        if len(cities) > 1:
            context += f"|row:{row}"
        key = hashlib.sha256(f"{self.scope}|{context}|{name}".encode()).hexdigest()
        candidates = []
        city_scores = []
        source = _words(name)
        for destination_id in sorted(cities):
            cache_key = (destination_id, name)
            if cache_key not in self.cache:
                eligible = (
                    h
                    for h in hotels
                    if h.destination_id == destination_id
                    and h.status != PublicationStatus.ARCHIVED
                )
                self.cache[cache_key] = sorted(
                    eligible, key=lambda h: (-_similarity(source, h.name), h.name, h.id)
                )[:8]
            ranked = self.cache[cache_key]
            candidates.extend(ranked)
            if len(cities) > 1 and ranked:
                city_scores.append(
                    (_similarity(source, ranked[0].name), destination_id)
                )
        for hotel in candidates:
            if self.selected.get(key) == hotel.id:
                self.used.add(key)
                return hotel
        city_scores.sort(reverse=True)
        suggested_city = None
        if len(city_scores) >= 2:
            best, runner_up = city_scores[:2]
            if best[0] >= 0.9 and best[0] - runner_up[0] >= 0.25:
                suggested_city = best[1]
        errors.append(
            {
                "row": row,
                "message": (
                    f"برای «{name}» هتل ثبت‌شده را از پیشنهادها انتخاب کنید."
                    if candidates
                    else f"برای «{name}» هتل قابل انتخابی در این شهر ثبت نشده است."
                ),
                "matchKey": key,
                "sourceName": name,
                "suggestedCityId": suggested_city,
                "candidates": [
                    {
                        "id": h.id,
                        "name": h.name,
                        "code": h.hotel_code,
                        "cityId": h.destination_id,
                        "city": h.city
                        or (
                            h.destination.city or h.destination.title
                            if h.destination
                            else None
                        )
                        or "",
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
