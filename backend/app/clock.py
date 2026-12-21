"""The demo runs on Hà Nội time; every "today" and "now" comes from here."""

from datetime import date, datetime, timedelta, timezone

HANOI = timezone(timedelta(hours=7), "ICT")


def now() -> datetime:
    return datetime.now(HANOI)


def today() -> date:
    return now().date()
