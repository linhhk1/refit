"""The brief's worked examples, as pure-function tests."""

from datetime import date, timedelta

import pytest

from app import pricing
from app.items import District
from app.pricing import Check, Grade


@pytest.mark.parametrize(
    ("seller_price", "pct", "commission", "platform", "listed"),
    [
        (50_000, 15, 8_000, 3_000, 53_000),
        (140_000, 15, 21_000, 7_000, 147_000),
        (150_000, 15, 23_000, 8_000, 158_000),
        (200_000, 15, 30_000, 10_000, 210_000),
        (201_000, 20, 40_000, 10_000, 211_000),
        (340_000, 20, 68_000, 17_000, 357_000),
        (600_000, 20, 120_000, 30_000, 630_000),
    ],
)
def test_commission_comes_off_the_seller_and_the_platform_fee_goes_on_the_buyer(
    seller_price, pct, commission, platform, listed
):
    assert pricing.commission_pct(seller_price) == pct
    assert pricing.commission(seller_price) == commission
    assert pricing.platform_fee(seller_price) == platform
    assert pricing.listed_price(seller_price) == listed


def test_parts_round_half_up_to_1000():
    assert pricing.round_1000(51_499) == 51_000
    assert pricing.round_1000(51_500) == 52_000


def test_listing_day_counts_the_go_live_day_as_day_one():
    live = date(2026, 11, 28)
    assert pricing.listing_day(live, live) == 1
    assert pricing.listing_day(live, date(2026, 12, 13)) == 16


@pytest.mark.parametrize(("day", "reduced"), [(1, False), (14, False), (15, True), (21, True), (22, True)])
def test_commission_drops_from_day_15_on(day, reduced):
    assert pricing.reduced(day) is reduced


@pytest.mark.parametrize(
    ("seller_price", "early", "late"),
    [
        (50_000, (8_000, 0, 42_000), (6_000, 2_000, 44_000)),
        (140_000, (21_000, 0, 119_000), (15_000, 6_000, 125_000)),
        (150_000, (23_000, 0, 127_000), (16_000, 7_000, 134_000)),
        (200_000, (30_000, 0, 170_000), (21_000, 9_000, 179_000)),
        (201_000, (40_000, 0, 161_000), (28_000, 12_000, 173_000)),
        (340_000, (68_000, 0, 272_000), (48_000, 20_000, 292_000)),
        (600_000, (120_000, 0, 480_000), (84_000, 36_000, 516_000)),
    ],
)
def test_sale_from_day_15_cuts_the_commission_by_30_percent(seller_price, early, late):
    live = date(2026, 12, 1)
    assert pricing.sale_terms(seller_price, live, live + timedelta(days=13)) == pricing.SaleTerms(*early)
    assert pricing.sale_terms(seller_price, live, live + timedelta(days=14)) == pricing.SaleTerms(*late)


@pytest.mark.parametrize(
    ("size", "bulky"),
    [
        ((60, 60, 60, 20.0), False),
        ((61, 30, 30, 1.0), True),
        ((30, 61, 30, 1.0), True),
        ((30, 30, 61, 1.0), True),
        ((30, 30, 30, 20.5), True),
    ],
)
def test_bulky_means_over_20_kg_or_a_side_over_60_cm(size, bulky):
    assert pricing.is_bulky(*size) is bulky


def test_district_km_is_symmetric_and_same_district_is_3_km():
    assert pricing.district_km(District.caugiay, District.caugiay) == 3
    assert pricing.district_km(District.caugiay, District.namtuliem) == 4
    assert pricing.district_km(District.namtuliem, District.caugiay) == 4
    assert pricing.district_km(District.haibatrung, District.bactuliem) == 15
    assert pricing.district_km(District.thanhxuan, District.namtuliem) == 7
    assert pricing.district_km(District.badinh, District.hadong) == 11


@pytest.mark.parametrize(
    ("km", "bulky", "fee"),
    [(3, 0, 20_000), (4, 0, 25_000), (5, 0, 30_000), (8, 0, 45_000), (12, 0, 66_000), (5, 1, 45_000), (5, 2, 60_000)],
)
def test_trip_fee_is_be_motorbike_rate_plus_15k_per_bulky_item(km, bulky, fee):
    assert pricing.trip_fee(km, bulky) == fee


def test_delivery_is_free_with_a_combo_or_from_500k():
    assert pricing.delivery_free(False, 499_000) is None
    assert pricing.delivery_free(False, 500_000) == pricing.FreeReason.threshold
    assert pricing.delivery_free(True, 100_000) == pricing.FreeReason.combo
    assert pricing.delivery_free(True, 900_000) == pricing.FreeReason.combo  # the combo is the reason


def test_return_window_and_payout_date():
    delivered = date(2026, 12, 12)
    assert pricing.return_until(delivered) == date(2026, 12, 19)
    assert pricing.payout_on(delivered) == date(2026, 12, 20)
    assert pricing.return_days_left(delivered, date(2026, 12, 13)) == 6
    assert pricing.return_open(delivered, date(2026, 12, 19))
    assert not pricing.return_open(delivered, date(2026, 12, 20))


@pytest.mark.parametrize(
    ("results", "grade"),
    [
        ([Check.passed] * 10, Grade.A),
        ([Check.defect] + [Check.passed] * 9, Grade.B),
        ([Check.defect] * 2 + [Check.passed] * 8, Grade.B),
        ([Check.defect] * 3 + [Check.passed] * 7, Grade.C),
        ([Check.fail] + [Check.passed] * 9, "refused"),
        ([None] + [Check.passed] * 9, None),
        ([Check.fail] + [None] * 9, "refused"),
        # "Không áp dụng" neither passes nor fails: only the applicable criteria count.
        ([Check.na] + [Check.passed] * 9, Grade.A),
        ([Check.na] * 7 + [Check.defect] * 3, Grade.C),
        ([Check.na] * 5 + [Check.defect] * 2 + [Check.passed] * 3, Grade.B),
        ([Check.na] * 9 + [Check.fail], "refused"),
        ([Check.na] * 9 + [None], None),
        ([Check.na] * 10, None),  # nothing applies, so nothing to grade
    ],
)
def test_inspection_grade(results, grade):
    assert pricing.inspection_grade(results) == grade


def test_phone_and_password_rules():
    assert pricing.is_phone("0912 345 678") and not pricing.is_phone("912345678")
    assert pricing.password_ok("refit2026") and not pricing.password_ok("abcdefgh")


def test_combo_needs_the_core_types_and_three_items():
    from app.items import Group, ItemType, combo_group, combo_ok

    assert combo_ok(Group.hoc_tap, [ItemType.BH, ItemType.GH, ItemType.DB])
    assert not combo_ok(Group.hoc_tap, [ItemType.BH, ItemType.GH])  # two items
    assert not combo_ok(Group.hoc_tap, [ItemType.BH, ItemType.DB, ItemType.KS])  # no chair
    assert not combo_ok(Group.hoc_tap, [ItemType.BH, ItemType.GH, ItemType.BG])  # compact never joins
    assert combo_ok(Group.sua_soan, [ItemType.GT, ItemType.GL, ItemType.KG, ItemType.GB])
    assert combo_group([ItemType.GT, ItemType.GL, ItemType.GX]) == Group.sua_soan
    assert combo_group([ItemType.GT, ItemType.HD]) is None
