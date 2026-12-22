# ruff: noqa: E501
"""Fields and endpoints the ported pages need: sizes on cards, return wishes, couriers, payout accounts, staff phones, N/A checks."""

import pytest

from app import clock
from tests.conftest import PASSWORD
from tests.test_flows import CHECK_ALL_PASS, RETURN, accept_return, checkout


def couriers(client) -> list[dict]:
    response = client.get("/api/admin/couriers")
    assert response.status_code == 200, response.text
    return response.json()


def inspector_id(client) -> int:
    return client.get("/api/admin/inspection").json()["inspectors"][0]["id"]


def test_cards_carry_size_and_material(client):
    detail = client.get("/api/listings/RF-DB-0163").json()
    assert detail["size_material"] == "18 × 15 × 52 cm · 1,2 kg · Hợp kim nhôm, ánh sáng vàng ấm"
    assert (detail["length_cm"], detail["width_cm"], detail["height_cm"], detail["weight_kg"], detail["bulky"]) == (
        18,
        15,
        52,
        1.2,
        False,
    )
    cards = {c["code"]: c for c in client.get("/api/listings").json()}
    assert cards["RF-KS-0170"]["bulky"] and cards["RF-KS-0170"]["height_cm"] == 120
    slots = client.get("/api/combos/C-HT01").json()["slots"]
    ks = next(s["listing"] for s in slots if s["listing"]["code"] == "RF-KS-0170")
    assert ks["size_material"] == cards["RF-KS-0170"]["size_material"]
    assert client.get("/api/tem/RF-KS-0170").json()["size_material"] == ks["size_material"]


def test_cart_prices_one_trip_per_seller_once_the_district_is_known(client):
    empty = client.get("/api/cart").json()
    assert (empty["buyer_district"], empty["trips"], empty["delivery_fee"], empty["delivery_from"]) == (
        None,
        [],
        None,
        20_000,
    )
    single = client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GH-0151"}).json()
    assert (single["delivery_fee"], single["delivery_cost"], single["total"]) == (None, None, 357_000)
    priced = client.get("/api/cart", params={"district": "namtuliem"}).json()
    assert [(t["seller_district_name"], t["km"], t["bulky_count"], t["fee"]) for t in priced["trips"]] == [
        ("Đống Đa", 8, 1, 60_000)
    ]
    assert (priced["delivery_fee"], priced["total"]) == (60_000, 417_000)
    combo = client.post(
        "/api/cart/lines", params={"district": "namtuliem"}, json={"kind": "combo", "code": "C-HT02"}
    ).json()
    # A combo anywhere in the cart ships the whole order free; ReFit still pays both trips.
    assert [t["fee"] for t in combo["trips"]] == [60_000, 50_000]
    assert (combo["free_reason"], combo["delivery_fee"], combo["delivery_cost"]) == ("combo", 0, 110_000)
    assert combo["total"] == combo["subtotal"] == 357_000 + 1_176_000


def test_signed_in_buyer_gets_the_cart_priced_for_their_account_district(client, as_role):
    as_role("buyer")
    cart = client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GH-0151"}).json()
    assert cart["buyer_district"] == "namtuliem" and cart["delivery_fee"] == 60_000
    elsewhere = client.get("/api/cart", params={"district": "dongda"}).json()
    assert [(t["km"], t["fee"]) for t in elsewhere["trips"]] == [(3, 35_000)]


def test_buyer_states_a_preferred_resolution_and_staff_still_decide(client, as_role):
    as_role("buyer")
    filed = client.post(
        "/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236", "preferred": "swap"}
    )
    assert filed.status_code == 201, filed.text
    assert filed.json()["preferred"] == "swap"
    mine = {r["code"]: r for r in client.get("/api/me/returns").json()}
    assert mine[filed.json()["code"]]["preferred"] == "swap"
    as_role("ops")
    rows = {r["code"]: r for r in client.get("/api/admin/returns").json()["returns"]}
    assert rows[filed.json()["code"]]["preferred"] == "swap"
    accepted = client.patch(f"/api/admin/returns/{filed.json()['code']}", json=accept_return(client)).json()
    assert (accepted["preferred"], accepted["resolution"]) == ("swap", "refund")


def test_tem_return_prefers_refund_by_default(client):
    filed = client.post("/api/tem/RF-GX-0236/returns", json={**RETURN, "phone": "0912345678"})
    assert filed.status_code == 201 and filed.json()["preferred"] == "refund"


def test_seeded_returns_carry_a_preference_and_a_courier(client, as_role):
    as_role("ops")
    rows = {r["code"]: r for r in client.get("/api/admin/returns").json()["returns"]}
    assert (rows["DT-1046"]["preferred"], rows["DT-1046"]["courier_name"]) == ("refund", "Bùi An")
    assert (rows["DT-1052"]["preferred"], rows["DT-1052"]["courier_name"]) == ("swap", None)


def test_courier_list_is_for_order_and_return_managers(client, as_role):
    as_role("ops")
    assert [c["name"] for c in couriers(client)] == ["Bùi An"]
    as_role("admin")
    assert [c["name"] for c in couriers(client)] == ["Bùi An"]
    as_role("inspector")
    assert client.get("/api/admin/couriers").status_code == 403
    as_role("buyer")
    assert client.get("/api/admin/couriers").status_code == 403


def test_ops_assigns_a_courier_on_confirm_and_can_change_it_before_delivery(client, as_role):
    as_role("buyer")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GB-0230"})
    order = checkout(client)
    assert order["courier_name"] is None
    as_role("ops")
    courier = couriers(client)[0]
    wrong = client.patch(
        f"/api/admin/orders/{order['code']}", json={"action": "confirm", "courier_id": inspector_id(client)}
    )
    assert wrong.status_code == 400
    confirmed = client.patch(
        f"/api/admin/orders/{order['code']}", json={"action": "confirm", "courier_id": courier["id"]}
    ).json()
    assert (confirmed["status"], confirmed["courier_id"], confirmed["courier_name"]) == (
        "picking",
        courier["id"],
        "Bùi An",
    )
    assert "assign" in confirmed["actions"]
    changed = client.patch(f"/api/admin/orders/{order['code']}", json={"courier_id": courier["id"]})
    assert changed.status_code == 200 and changed.json()["courier_name"] == "Bùi An"
    as_role("buyer")
    mine = {o["code"]: o for o in client.get("/api/me/orders").json()}
    assert mine[order["code"]]["courier_name"] == "Bùi An"


def test_any_courier_still_delivers_and_a_delivered_order_keeps_its_courier(client, as_role):
    as_role("ops")
    courier = couriers(client)[0]
    as_role("courier")
    delivered = client.patch("/api/admin/orders/RF2431", json={"action": "dispatch"})
    assert delivered.status_code == 200
    client.patch("/api/admin/orders/RF2431", json={"action": "deliver"})
    as_role("ops")
    late = client.patch("/api/admin/orders/RF2431", json={"courier_id": courier["id"]})
    assert late.status_code == 409


def test_seeded_orders_past_pending_have_bui_an(client, as_role):
    as_role("ops")
    orders = client.get("/api/admin/orders").json()["orders"]
    assert orders and {o["courier_name"] for o in orders if o["status"] != "pending"} == {"Bùi An"}


def test_staff_pick_a_return_courier_when_accepting(client, as_role):
    as_role("buyer")
    filed = client.post("/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236"}).json()
    as_role("ops")
    courier = couriers(client)[0]
    body = accept_return(client)
    wrong = client.patch(f"/api/admin/returns/{filed['code']}", json={**body, "courier_id": inspector_id(client)})
    assert wrong.status_code == 400
    accepted = client.patch(f"/api/admin/returns/{filed['code']}", json={**body, "courier_id": courier["id"]}).json()
    assert (accepted["status"], accepted["courier_id"], accepted["courier_name"]) == (
        "accepted",
        courier["id"],
        "Bùi An",
    )


def test_seller_verification_row_shows_the_masked_payout_account(client, as_role):
    as_role("admin")
    sellers = {s["code"]: s for s in client.get("/api/admin/users").json()["sellers"]}
    assert sellers["P-0207"]["account"] == {"bank_code": "VCB", "last4": "4821", "holder": "TRAN VAN BINH"}
    assert "0071000184821" not in client.get("/api/admin/users").text
    assert sellers["P-0219"]["account"] is None


def test_staff_invite_takes_an_optional_unique_phone(client, as_role):
    as_role("admin")
    invited = client.post(
        "/api/admin/staff",
        json={"name": "Hà Thu", "email": "thu.ha@refit.vn", "role": "courier", "phone": "0901 234 567"},
    )
    assert invited.status_code == 201, invited.text
    assert invited.json()["phone"] == "0901234567"
    no_phone = client.post("/api/admin/staff", json={"name": "Vũ Nam", "email": "nam.vu@refit.vn"})
    assert no_phone.status_code == 201 and no_phone.json()["phone"] is None
    bad = client.post("/api/admin/staff", json={"name": "X", "email": "x@refit.vn", "phone": "12345"})
    assert bad.status_code == 400
    taken = client.post("/api/admin/staff", json={"name": "Y", "email": "y@refit.vn", "phone": "0912 345 678"})
    assert taken.status_code == 409


def test_inspection_accepts_not_applicable_criteria(client, as_role):
    as_role("inspector")
    checklist = [*CHECK_ALL_PASS[:7], "na", *CHECK_ALL_PASS[8:]]
    inspected = client.put(
        "/api/admin/listings/LH-2415-01/inspection",
        json={"checklist": checklist, "refit_photo_ids": ["seller-lh-2415-rack"]},
    )
    assert inspected.status_code == 200, inspected.text
    assert inspected.json()["grade"] == "A"
    assert [row["result"] for row in inspected.json()["checklist"]][7] == "na"
    all_na = client.put(
        "/api/admin/listings/LH-2415-02/inspection",
        json={"checklist": ["na"] * 10, "refit_photo_ids": ["seller-lh-2415-boxes"]},
    )
    assert all_na.status_code == 400


ACCOUNT = {
    "bank_code": "CTG",
    "account_no": "1234 5678 9012 3456 7890",
    "holder": "Tran Van Binh",
    "password": PASSWORD,
}


def test_payout_account_needs_the_login_password(client, as_role):
    as_role("seller")
    before = client.get("/api/me/payout-account").json()
    wrong = client.put("/api/me/payout-account", json={**ACCOUNT, "password": "khong-dung"})
    assert wrong.status_code == 400
    assert wrong.json()["detail"] == "Mật khẩu xác nhận chưa đúng, vui lòng thử lại."
    without = {k: v for k, v in ACCOUNT.items() if k != "password"}
    assert client.put("/api/me/payout-account", json=without).status_code == 422
    assert client.get("/api/me/payout-account").json() == before
    saved = client.put("/api/me/payout-account", json=ACCOUNT)
    assert saved.status_code == 200, saved.text
    assert saved.json() == {"bank_code": "CTG", "last4": "7890", "holder": "TRAN VAN BINH"}


@pytest.mark.parametrize(
    ("account_no", "status"),
    [("12345", 400), ("123456", 200), ("1" * 20, 200), ("1" * 21, 400), ("12345678a", 400), ("1234-5678", 400)],
)
def test_payout_account_number_is_6_to_20_digits(client, as_role, account_no, status):
    as_role("seller")
    response = client.put("/api/me/payout-account", json={**ACCOUNT, "account_no": account_no})
    assert response.status_code == status, response.text


def test_paid_payout_keeps_the_account_and_code_of_its_transfer(client, as_role, travel):
    as_role("seller")
    seeded = {p["code"]: p for p in client.get("/api/me/payouts").json()["payouts"]}
    vcb = {"bank_code": "VCB", "last4": "4821", "holder": "TRAN VAN BINH"}
    paid_day = seeded["PT-1207"]["paid_at"][:10].replace("-", "")
    assert (seeded["PT-1207"]["paid_to"], seeded["PT-1207"]["bank_ref"]) == (vcb, f"VCB-{paid_day}-1207")
    assert (seeded["PT-1209"]["paid_to"], seeded["PT-1209"]["bank_ref"]) == (None, None)

    travel(8)
    as_role("admin")
    paid = client.post("/api/admin/payouts/PT-1209/pay").json()
    code = f"VCB-{clock.today():%Y%m%d}-1209"
    assert (paid["paid_to"], paid["bank_ref"]) == (vcb, code)

    as_role("seller")
    assert client.put("/api/me/payout-account", json=ACCOUNT).status_code == 200
    row = next(p for p in client.get("/api/me/payouts").json()["payouts"] if p["code"] == "PT-1209")
    assert (row["paid_to"], row["bank_ref"]) == (vcb, code)


def test_cards_point_at_the_defect_close_up(client):
    cards = {c["code"]: c["defect_image_id"] for c in client.get("/api/listings").json()}
    assert cards["RF-KS-0170"] == "defect-rf-ks-0170"
    assert cards["RF-BH-0142"] is None


def test_defect_close_up_of_an_inspected_item_is_the_third_photo(client, as_role):
    as_role("inspector")
    body = {
        "checklist": ["defect", *CHECK_ALL_PASS[1:]],
        "defects": ["Trầy nhẹ cạnh trên"],
        "cleaned": True,
        "refit_photo_ids": ["overview", "front", "defect", "label"],
    }
    item = client.put("/api/admin/listings/LH-2415-01/inspection", json=body).json()
    as_role("seller")
    client.post(f"/api/me/listings/{item['code']}/accept")
    assert client.get(f"/api/listings/{item['code']}").json()["defect_image_id"] == "defect"


def test_listings_tell_refit_combos_from_the_sellers_own_set(client, as_role):
    as_role("admin")
    items = {i["code"]: i for i in client.get("/api/admin/listings").json()}
    combos = {
        code: (items[code]["combo_codes"], items[code]["refit_combo_codes"]) for code in ("RF-BH-0142", "RF-BH-0276")
    }
    assert combos == {"RF-BH-0142": (["C-HT01"], ["C-HT01"]), "RF-BH-0276": (["C-HT02"], [])}
