"""What the staff pages save beyond the main flows: combos off sale, cancel reasons, return pickups, tem and photos."""

from datetime import date, timedelta

import pytest

from app import clock
from tests.test_flows import CHECK_ALL_PASS, RETURN, accept_return, checkout

HT01 = ["RF-BH-0142", "RF-GH-0192", "RF-DB-0163", "RF-KS-0170"]


def admin_combo(client, code: str) -> dict:
    return next(c for c in client.get("/api/admin/combos").json() if c["code"] == code)


def test_a_paused_combo_is_hidden_from_buyers_until_it_is_reopened(client, as_role):
    client.post("/api/cart/lines", json={"kind": "combo", "code": "C-HT01"})
    as_role("ops")
    assert client.delete("/api/admin/combos/C-HT01").status_code == 204
    assert client.get("/api/combos/C-HT01").status_code == 404
    assert "C-HT01" not in {c["code"] for c in client.get("/api/combos").json()}
    assert client.get("/api/listings/RF-BH-0142").json()["status"] == "live"
    assert admin_combo(client, "C-HT01")["active"] is False

    reopened = client.post("/api/admin/combos/C-HT01/reopen")
    assert reopened.status_code == 200 and reopened.json()["active"] is True
    assert client.get("/api/combos/C-HT01").json()["buyable"] is True


def test_a_combo_paused_while_in_a_cart_blocks_that_line(client, as_role):
    as_role("ops")
    assert client.post("/api/cart/lines", json={"kind": "combo", "code": "C-HT01"}).json()["blocked"] is False
    client.delete("/api/admin/combos/C-HT01")
    cart = client.get("/api/cart").json()
    assert (cart["lines"][0]["state"], cart["blocked"], cart["subtotal"]) == ("paused", True, 0)


def test_reopening_checks_the_combo_rules_again(client, as_role):
    as_role("ops")
    client.delete("/api/admin/combos/C-HT01")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-BH-0142"})
    checkout(client)
    refused = client.post("/api/admin/combos/C-HT01/reopen")
    assert refused.status_code == 409 and "RF-BH-0142" in refused.json()["detail"]
    assert client.get("/api/combos/C-HT01").status_code == 404

    items = ["RF-BH-0188", *HT01[1:]]
    edited = client.patch("/api/admin/combos/C-HT01", json={"name": "Góc học tập chân sắt", "listing_codes": items})
    assert edited.status_code == 200 and edited.json()["active"] is False
    assert client.post("/api/admin/combos/C-HT01/reopen").status_code == 200
    assert client.get("/api/combos/C-HT01").json()["name"] == "Góc học tập chân sắt"


def test_editing_a_combo_keeps_the_rules_of_creating_one(client, as_role):
    as_role("ops")
    body = {"name": "Góc học tập gỗ sồi", "listing_codes": HT01}
    kept = client.patch("/api/admin/combos/C-HT01", json=body).json()
    assert kept["image_id"] == "combo-ht01"
    changed = client.patch("/api/admin/combos/C-HT01", json={**body, "listing_codes": HT01[:3]}).json()
    assert [s["listing"]["code"] for s in changed["slots"]] == HT01[:3]
    assert changed["image_id"] is None  # the picture still shows the removed shelf


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"name": " "}, 400),
        ({"listing_codes": HT01[:2]}, 400),
        ({"listing_codes": [*HT01[:2], HT01[0]]}, 400),
        ({"listing_codes": HT01[1:]}, 400),  # no desk
        ({"listing_codes": [*HT01[:2], "RF-DB-0246"]}, 409),  # sold
        ({"listing_codes": [*HT01[:2], "RF-DB-0201"]}, 409),  # sold only as a set
    ],
)
def test_a_bad_combo_edit_is_refused(client, as_role, body, status):
    as_role("ops")
    edit = {"name": "Góc học tập gỗ sồi", "listing_codes": HT01, **body}
    assert client.patch("/api/admin/combos/C-HT01", json=edit).status_code == status
    assert [s["listing"]["code"] for s in client.get("/api/combos/C-HT01").json()["slots"]] == HT01


def test_who_may_change_a_combo(client, as_role):
    edit = {"name": "x", "listing_codes": HT01}
    as_role("ops")
    assert client.patch("/api/admin/combos/C-HT02", json=edit).status_code == 409  # the seller's own set
    assert client.post("/api/admin/combos/C-HT02/reopen").status_code == 409
    as_role("courier")
    assert client.patch("/api/admin/combos/C-HT01", json=edit).status_code == 403
    assert client.post("/api/admin/combos/C-HT01/reopen").status_code == 403
    as_role("buyer")
    assert client.get("/api/admin/combos").status_code == 403


def test_staff_give_a_reason_to_cancel_and_the_buyer_does_not_see_it(client, as_role):
    as_role("ops")
    assert client.patch("/api/admin/orders/RF2431", json={"action": "cancel"}).status_code == 400
    blank = client.patch("/api/admin/orders/RF2431", json={"action": "cancel", "cancel_reason": "  "})
    assert blank.status_code == 400
    body = {"action": "cancel", "cancel_reason": " Người mua đổi ý "}
    cancelled = client.patch("/api/admin/orders/RF2431", json=body).json()
    assert (cancelled["status"], cancelled["cancel_reason"]) == ("cancelled", "Người mua đổi ý")
    assert client.get("/api/listings/RF-BH-0244").json()["status"] == "live"
    as_role("buyer")
    mine = {o["code"]: o for o in client.get("/api/me/orders").json()}
    assert mine["RF2431"]["status"] == "cancelled" and mine["RF2431"]["cancel_reason"] is None


def test_staff_see_when_a_held_payout_is_due(client, as_role):
    as_role("ops")
    orders = {o["code"]: o for o in client.get("/api/admin/orders").json()["orders"]}
    delivered = orders["RF2426"]["delivered_on"]
    due = {line["payout_on"] for line in orders["RF2426"]["lines"]}
    assert due == {str(date.fromisoformat(delivered) + timedelta(days=8))}
    assert {line["payout_on"] for line in orders["RF2431"]["lines"]} == {None}
    as_role("buyer")
    mine = {o["code"]: o for o in client.get("/api/me/orders").json()}
    assert {line["payout_on"] for line in mine["RF2426"]["lines"]} == {None}


def file_return(client, as_role) -> str:
    as_role("buyer")
    filed = client.post("/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236"})
    as_role("ops")
    return f"/api/admin/returns/{filed.json()['code']}"


def my_return(client, as_role, url: str) -> dict:
    as_role("buyer")
    return next(r for r in client.get("/api/me/returns").json() if url.endswith(r["code"]))


def test_accepting_a_return_books_the_pickup_and_tells_the_buyer(client, as_role):
    url = file_return(client, as_role)
    body = accept_return(client)
    for missing in ("courier_id", "pickup_date", "pickup_slot"):
        assert client.patch(url, json={k: v for k, v in body.items() if k != missing}).status_code == 400
    yesterday = str(clock.today() - timedelta(days=1))
    assert client.patch(url, json={**body, "pickup_date": yesterday}).status_code == 400
    assert client.patch(url, json={**body, "note": "Tem không ghi lỗi này."}).status_code == 200
    seen = my_return(client, as_role, url)
    assert (seen["status"], seen["pickup_date"], seen["pickup_hours"], seen["note"]) == (
        "accepted",
        body["pickup_date"],
        "8:00–11:00",
        "Tem không ghi lỗi này.",
    )


def test_rejecting_a_return_needs_a_note_to_the_buyer(client, as_role):
    url = file_return(client, as_role)
    body = {"action": "reject", "reject_reason": "on_tem"}
    assert client.patch(url, json=body).status_code == 400
    assert client.patch(url, json={**body, "note": "  "}).status_code == 400
    assert client.patch(url, json={**body, "note": "Vết xước đã ghi trên tem."}).status_code == 200
    assert my_return(client, as_role, url)["note"] == "Vết xước đã ghi trên tem."


def test_the_tem_code_printed_early_is_the_one_the_item_gets(client, as_role):
    as_role("inspector")
    printed = client.post("/api/admin/listings/LH-2415-01/tem").json()
    assert (printed["code"], printed["tem_code"], printed["status"]) == ("LH-2415-01", "RF-GT-0280", "submitted")
    assert client.post("/api/admin/listings/LH-2415-01/tem").json()["tem_code"] == "RF-GT-0280"
    body = {"checklist": CHECK_ALL_PASS, "refit_photo_ids": ["x"]}
    other = client.put("/api/admin/listings/LH-2415-02/inspection", json=body).json()
    assert other["code"] == "RF-HD-0281"
    sent = client.put("/api/admin/listings/LH-2415-01/inspection", json=body).json()
    assert (sent["code"], sent["tem_code"]) == ("RF-GT-0280", "RF-GT-0280")


def test_only_an_item_under_inspection_gets_a_tem_printed(client, as_role):
    as_role("inspector")
    assert client.post("/api/admin/listings/RF-BH-0142/tem").status_code == 409  # live
    assert client.post("/api/admin/listings/LH-2412-02/tem").status_code == 409  # refused
    as_role("courier")
    assert client.post("/api/admin/listings/LH-2415-01/tem").status_code == 403


def test_each_refit_photo_keeps_what_it_shows(client, as_role):
    as_role("inspector")
    url = "/api/admin/listings/LH-2415-01/inspection"
    body = {"checklist": CHECK_ALL_PASS, "refit_photo_ids": ["a", "b", "c"]}
    assert client.put(url, json={**body, "refit_photo_slots": ["overview", "front"]}).status_code == 422
    sent = client.put(url, json={**body, "refit_photo_slots": ["overview", "front", "label"]}).json()
    assert sent["refit_photo_slots"] == ["overview", "front", "label"]
