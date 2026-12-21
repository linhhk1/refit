# ruff: noqa: E501
"""The seed is the brief's demo dataset: its totals, days and links line up across pages."""

import json
from pathlib import Path

from sqlalchemy import select

from app.market import Combo, Listing, ListingStatus
from app.seed.loader import MANIFEST, seed_if_empty

MANIFEST_IDS = {entry["id"] for entry in json.loads(Path(MANIFEST).read_text(encoding="utf-8"))}


def test_seed_runs_once(db):
    assert seed_if_empty(db) is False


def test_every_manifest_picture_is_used_and_served(client, db):
    refs = {i for li in db.scalars(select(Listing)) for i in (*li.photo_ids, *li.refit_photo_ids)}
    refs |= {c.image_id for c in db.scalars(select(Combo)) if c.image_id}
    refs |= {"return-dt-1046", "return-dt-1052"}
    assert refs <= MANIFEST_IDS
    assert refs | {i for i in MANIFEST_IDS if i.startswith("site-")} == MANIFEST_IDS
    response = client.get("/api/images/listing-rf-bh-0142")
    assert response.status_code == 200 and response.headers["content-type"] == "image/webp"


def test_order_and_combo_totals_match_the_brief(client, as_role):
    combos = {c["code"]: c for c in client.get("/api/combos").json()}
    assert {code: c["price"] for code, c in combos.items()} == {
        "C-HT01": 1_344_000,
        "C-HT02": 1_176_000,
        "C-SS01": 1_029_000,
    }
    assert combos["C-HT02"]["source"] == "seller_set" and combos["C-HT02"]["whole_set_only"]
    as_role("buyer")
    orders = {o["code"]: o for o in client.get("/api/me/orders").json()}
    rf2426 = orders["RF2426"]
    assert [line["listed_price"] for line in rf2426["lines"]] == [147_000, 189_000]
    # Two sellers, two Be trips to Nam Từ Liêm: Cầu Giấy 4 km, Thanh Xuân 7 km with the bulky 70 cm drawer unit.
    assert [(t["seller_district_name"], t["km"], t["bulky_count"], t["fee"]) for t in rf2426["trips"]] == [
        ("Cầu Giấy", 4, 0, 25_000),
        ("Thanh Xuân", 7, 1, 55_000),
    ]
    assert [line["trip"] for line in rf2426["lines"]] == [0, 1]
    assert (rf2426["subtotal"], rf2426["delivery_cost"], rf2426["delivery_fee"], rf2426["total"]) == (
        336_000,
        80_000,
        80_000,
        416_000,
    )
    assert rf2426["free_reason"] is None
    assert rf2426["return_days_left"] == 6 and rf2426["return_open"]
    rf2431 = orders["RF2431"]
    assert rf2431["status"] == "picking" and rf2431["total"] == 1_056_000
    assert (rf2431["delivery_fee"], rf2431["delivery_cost"], rf2431["free_reason"]) == (0, 70_000, "combo")
    assert rf2431["lines"][0]["combo_code"] == "C-HT03"
    rf2391 = orders["RF2391"]
    assert rf2391["completed"] and (rf2391["delivery_fee"], rf2391["total"]) == (71_000, 176_000)


def test_listing_prices_and_days(client):
    items = {i["code"]: i for i in client.get("/api/listings").json()}
    assert len(items) == 13  # 16 live, 3 locked in the C-HT02 set
    assert items["RF-GH-0151"]["listed_price"] == 357_000
    assert "RF-BH-0276" not in items and "RF-BG-0250" not in items
    assert items["RF-KS-0170"]["district_name"] == "Cầu Giấy" and items["RF-KS-0170"]["combo_code"] == "C-HT01"


def test_binh_sees_his_items_as_the_brief_tells(client, as_role):
    as_role("seller")
    mine = {i["code"]: i for i in client.get("/api/me/listings").json()}
    bh = mine["RF-BH-0142"]
    assert (bh["day"], bh["commission_pct"], bh["commission"], bh["platform_fee"]) == (9, 20, 120_000, 30_000)
    assert (bh["listed_price"], bh["seller_gets"]) == (630_000, 480_000)
    ks = mine["RF-KS-0170"]
    assert (ks["day"], ks["reduced"], ks["base_commission"], ks["commission"], ks["bonus"], ks["seller_gets"]) == (
        16,
        True,
        60_000,
        42_000,
        18_000,
        258_000,
    )
    assert ks["listed_price"] == 315_000  # the buyer's price never changes
    gx = mine["RF-GX-0236"]
    assert gx["stage"] == "sold" and gx["payout"]["amount"] == 119_000 and gx["listed_price"] == 147_000
    bg = mine["RF-BG-0250"]
    assert (bg["stage"], bg["commission"], bg["listed_price"], bg["seller_gets"], bg["actions"]) == (
        "fee",
        27_000,
        189_000,
        153_000,
        ["accept", "reprice", "withdraw"],
    )
    assert mine["LH-2412-02"]["stage"] == "refused" and mine["LH-2412-02"]["refuse_reason"].startswith("Gãy chân đế")
    assert mine["RF-GT-0118"]["stage"] == "paid"
    assert mine["LH-2415-01"]["stage"] == "inspect"
    payouts = client.get("/api/me/payouts").json()
    assert payouts["summary"]["held_total"] == 119_000 and payouts["summary"]["paid_total"] == 200_000
    gt = next(p for p in payouts["payouts"] if p["listing_code"] == "RF-GT-0118")
    assert (gt["seller_price"], gt["commission"], gt["amount"]) == (250_000, 50_000, 200_000)
    assert payouts["account"] == {"bank_code": "VCB", "last4": "4821", "holder": "TRAN VAN BINH"}
    overview = client.get("/api/partner/overview").json()
    assert (
        overview["next_appointment"]["code"] == "LH-2415" and overview["next_appointment"]["slot_hours"] == "8:00–11:00"
    )
    assert overview["counts"]["late"] == 1 and overview["counts"]["fee"] == 1


def test_swap_options_match_the_brief(client):
    def swaps(code):
        detail = client.get(f"/api/combos/{code}").json()
        return {s["listing"]["code"]: [o["code"] for o in s["swaps"]] for s in detail["slots"]}

    assert swaps("C-HT01") == {
        "RF-BH-0142": ["RF-BH-0188"],
        "RF-GH-0192": ["RF-GH-0151"],
        "RF-DB-0163": [],
        "RF-KS-0170": [],
    }
    assert swaps("C-SS01")["RF-GT-0210"] == ["RF-GT-0241"]
    assert all(not s for s in swaps("C-HT02").values())


def test_staff_summary_kpis(client, as_role):
    as_role("ops")
    summary = client.get("/api/admin/summary").json()
    assert (
        summary["orders_pending"],
        summary["appointments_new"],
        summary["listings_late"],
        summary["returns_new"],
    ) == (0, 1, 1, 1)


def test_every_live_listing_shows_its_size_and_description(client, db):
    codes = db.scalars(select(Listing.code).where(Listing.status == ListingStatus.live)).all()
    assert len(codes) == 16
    for code in codes:
        detail = client.get(f"/api/listings/{code}").json()
        assert detail["size_material"].strip() and detail["description"].strip(), code
        assert detail["weight_kg"] > 0 and detail["material"], code


def test_some_item_sold_on_its_own_is_bulky(client):
    bulky = {c["code"] for c in client.get("/api/listings").json() if c["bulky"]}
    assert "RF-BH-0188" in bulky and "RF-HD-0262" not in bulky


def test_returned_lamp_refunds_its_price_and_its_trip(client, as_role):
    as_role("ops")
    rows = {r["code"]: r for r in client.get("/api/admin/returns").json()["returns"]}
    assert rows["DT-1046"]["refund_amount"] == 105_000 + 71_000


def test_admin_sees_commission_platform_fee_and_trip_fee(client, as_role):
    as_role("ops")
    rows = {r["code"]: r for r in client.get("/api/admin/listings").json()}
    gt = rows["RF-GT-0118"]
    assert (gt["commission_pct"], gt["commission"], gt["platform_fee"], gt["listed_price"], gt["trip_fee"]) == (
        20,
        50_000,
        13_000,
        263_000,
        45_000,
    )
    assert rows["RF-TN-0219"]["trip_fee"] == 55_000 and rows["RF-BH-0142"]["trip_fee"] is None
