"""Canonical public labels for imported records with stable storage identifiers."""

import re
from typing import Literal
from unicodedata import normalize
from urllib.parse import quote

ProfileKind = Literal["country", "city", "hotel", "visa"]
_HEX = r"[0-9a-f]"
_UUID = rf"{_HEX}{{8}}-{_HEX}{{4}}-{_HEX}{{4}}-{_HEX}{{4}}-{_HEX}{{12}}"
_LEGACY_KEYS = {
    kind: re.compile(rf"{kind}-{key}", re.IGNORECASE)
    for kind, key in (
        ("country", _UUID),
        ("city", _UUID),
        ("hotel", rf"{_HEX}{{32}}"),
        ("visa", rf"{_HEX}{{32}}"),
    )
}


def slug_label(value: str) -> str:
    normal = normalize("NFKC", value).casefold().translate(str.maketrans("يك", "یک"))
    words = "".join(char if char.isalnum() else "-" for char in normal)
    return "-".join(part for part in words.split("-") if part)[:72].rstrip("-")


def profile_slug(
    kind: ProfileKind, stored: str, name: str, english: str | None = None
) -> str:
    if not _LEGACY_KEYS[kind].fullmatch(stored):
        return stored
    label = slug_label(english if isinstance(english, str) else "") or slug_label(name)
    return f"{label}--{stored}" if label else stored


def profile_storage_slug(kind: ProfileKind, public: str) -> str:
    label, separator, stored = public.rpartition("--")
    if separator and label and _LEGACY_KEYS[kind].fullmatch(stored):
        return stored
    return public


def public_path(section: str, slug: str) -> str:
    return f"/{section}/{quote(slug, safe='')}/"
