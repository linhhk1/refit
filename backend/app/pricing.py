"""Every price, day count and grade rule of the marketplace, as pure functions."""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from enum import StrEnum
from typing import Literal

from app.items import District


class Grade(StrEnum):
    A = "A"
    B = "B"
    C = "C"


class Slot(StrEnum):
    morning = "morning"
    afternoon = "afternoon"
    evening = "evening"


SLOT_HOURS = {Slot.morning: "8:00–11:00", Slot.afternoon: "13:00–16:00", Slot.evening: "18:00–21:00"}


class Check(StrEnum):
    """One criterion's result at inspection."""

    passed = "pass"
    defect = "defect"  # có lỗi: recorded on the tem, lowers the grade
    fail = "fail"  # không đạt: the item is refused
    na = "na"  # không áp dụng: neither passes nor fails, e.g. lights on a chair with none


COMMISSION_PCT_LOW = 15  # up to COMMISSION_STEP, taken from the seller's price
COMMISSION_PCT_HIGH = 20
COMMISSION_STEP = 200_000
PLATFORM_PCT = 5  # phí duy trì sàn, added to the buyer's price
REDUCED_PCT = 70  # the commission drops by 30% from day 15
COMMIT_DAYS = 14
SUGGEST_CUT_AFTER = 21
RETURN_DAYS = 7
FREE_DELIVERY_FROM = 500_000
# Be's motorbike rate: the first 2 km, then each km after. Night, COD and extra-stop surcharges are not applied.
BE_BASE = 15_351
BE_BASE_KM = 2
BE_PER_KM = 5_015
BULKY_SURCHARGE = 15_000  # per item too big for a motorbike
BULKY_KG = 20
BULKY_CM = 60
QC_CRITERIA = (
    "Khung chịu lực",
    "Mối mọt và ẩm mốc",
    "Ốc vít và mối nối",
    "Độ cân bằng",
    "Bản lề, ray và chốt gấp",
    "Bề mặt",
    "Gương và cạnh sắc",
    "Đèn và bộ phận điện",
    "Làm sạch và khử mùi",
    "Đủ bộ phận",
)


def _pct_1000(amount: int, pct: int) -> int:
    """`amount * pct / 100`, rounded half up to 1.000 ₫, in integers."""
    return (amount * pct + 50_000) // 100_000 * 1000


def round_1000(amount: int) -> int:
    return _pct_1000(amount, 100)


def commission_pct(seller_price: int) -> int:
    return COMMISSION_PCT_LOW if seller_price <= COMMISSION_STEP else COMMISSION_PCT_HIGH


def commission(seller_price: int) -> int:
    """The base commission, before the day-15 cut."""
    return _pct_1000(seller_price, commission_pct(seller_price))


def platform_fee(seller_price: int) -> int:
    return _pct_1000(seller_price, PLATFORM_PCT)


def listed_price(seller_price: int) -> int:
    """The only price a buyer sees; it never changes with the day count."""
    return seller_price + platform_fee(seller_price)


def listing_day(live_on: date, today: date) -> int:
    return (today - live_on).days + 1


def reduced(day: int) -> bool:
    return day > COMMIT_DAYS


@dataclass(frozen=True)
class SaleTerms:
    commission: int  # what ReFit keeps from the seller's price
    bonus: int  # the day-15 cut, returned to the seller
    seller_gets: int


def sale_terms(seller_price: int, live_on: date, sold_on: date) -> SaleTerms:
    base = commission(seller_price)
    charged = _pct_1000(base, REDUCED_PCT) if reduced(listing_day(live_on, sold_on)) else base
    return SaleTerms(commission=charged, bonus=base - charged, seller_gets=seller_price - charged)


# Shipping -------------------------------------------------------------------------------------------

_KM_ORDER = (
    District.caugiay,
    District.dongda,
    District.haibatrung,
    District.thanhxuan,
    District.namtuliem,
    District.bactuliem,
    District.badinh,
    District.hadong,
)
_KM_ROWS = (
    (3, 5, 9, 6, 4, 6, 3, 9),
    (5, 3, 4, 4, 8, 11, 3, 9),
    (9, 4, 3, 7, 13, 15, 7, 12),
    (6, 4, 7, 3, 7, 12, 6, 6),
    (4, 8, 13, 7, 3, 8, 8, 7),
    (6, 11, 15, 12, 8, 3, 8, 14),
    (3, 3, 7, 6, 8, 8, 3, 11),
    (9, 9, 12, 6, 7, 14, 11, 3),
)
DISTRICT_KM = {
    (a, b): km for a, row in zip(_KM_ORDER, _KM_ROWS, strict=True) for b, km in zip(_KM_ORDER, row, strict=True)
}


class FreeReason(StrEnum):
    combo = "combo"
    threshold = "threshold"  # the subtotal reached FREE_DELIVERY_FROM


@dataclass(frozen=True)
class Trip:
    """One Be ride: every item of one seller, from the seller's district to the buyer's."""

    seller_district: District
    km: int
    bulky_count: int
    fee: int


def is_bulky(length_cm: int, width_cm: int, height_cm: int, weight_kg: float) -> bool:
    return weight_kg > BULKY_KG or max(length_cm, width_cm, height_cm) > BULKY_CM


def district_km(a: District, b: District) -> int:
    return DISTRICT_KM[(a, b)]


def trip_fee(km: int, bulky_count: int) -> int:
    return round_1000(BE_BASE + BE_PER_KM * max(0, km - BE_BASE_KM)) + BULKY_SURCHARGE * bulky_count


SAME_DISTRICT_KM = 3
DELIVERY_FROM = trip_fee(SAME_DISTRICT_KM, 0)  # the shortest trip, inside one district


def trip(seller: District, buyer: District, bulky_count: int) -> Trip:
    km = district_km(seller, buyer)
    return Trip(seller_district=seller, km=km, bulky_count=bulky_count, fee=trip_fee(km, bulky_count))


def delivery_free(has_combo: bool, subtotal: int) -> FreeReason | None:
    """Why the whole order ships free, if it does. ReFit still pays Be for every trip."""
    if has_combo:
        return FreeReason.combo
    return FreeReason.threshold if subtotal >= FREE_DELIVERY_FROM else None


def return_until(delivered_on: date) -> date:
    return delivered_on + timedelta(days=RETURN_DAYS)


def return_open(delivered_on: date, today: date) -> bool:
    return today <= return_until(delivered_on)


def return_days_left(delivered_on: date, today: date) -> int:
    return max(0, (return_until(delivered_on) - today).days)


def payout_on(delivered_on: date) -> date:
    return return_until(delivered_on) + timedelta(days=1)


def inspection_grade(results: Sequence[Check | None]) -> Grade | Literal["refused"] | None:
    """Refused as soon as one criterion fails; otherwise no grade until all ten are marked and one applies."""
    if Check.fail in results:
        return "refused"
    if len(results) != len(QC_CRITERIA) or None in results or all(r == Check.na for r in results):
        return None
    defects = results.count(Check.defect)
    return Grade.A if defects == 0 else Grade.B if defects <= 2 else Grade.C


_PHONE = re.compile(r"^0\d{9}$")
_EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def normalize_phone(raw: str) -> str:
    return re.sub(r"[\s.]", "", raw)


def is_phone(raw: str) -> bool:
    return bool(_PHONE.match(normalize_phone(raw)))


def is_email(raw: str) -> bool:
    return bool(_EMAIL.match(raw.strip()))


def password_ok(password: str) -> bool:
    return len(password) >= 8 and any(c.isdigit() for c in password) and any(c.isalpha() for c in password)
