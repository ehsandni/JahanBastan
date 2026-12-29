"""The local calendar used for catalog records without a departure timezone."""

from datetime import datetime
from zoneinfo import ZoneInfo

TEHRAN = ZoneInfo("Asia/Tehran")


def travel_now() -> datetime:
    return datetime.now(TEHRAN)
