# ruff: noqa: E501
"""The marketplace's main flows, driven through the HTTP API as the pages drive them."""

from datetime import timedelta

from fastapi.testclient import TestClient

from app import clock
from app.main import app
from tests.conftest import login

CHECK_ALL_PASS = ["pass"] * 10
CHECKOUT = {
    "delivery_slot": "afternoon",
    "name": "Nguyễn Minh Anh",
    "phone": "0912 345 678",
    "address": "Ký túc xá Mỹ Đình",
    "district": "namtuliem",
    "payment": "qr",
}


SELL_ROW = {
    "item_type": "KG",
    "title": "Kệ giày gỗ 4 tầng",
    "description": "Kệ giày gỗ 4 tầng, chân chắc, để được 12 đôi.",
    "seller_price": 200_000,
    "length_cm": 60,
    "width_cm": 30,
    "height_cm": 80,
    "weight_kg": 5,
    "photo_ids": ["seller-lh-2415-rack"],
}


def sell_form(*rows: dict) -> dict:
    return {
        "rows": list(rows) or [SELL_ROW],
        "name": "Trần Văn Bình",
        "phone": "0987654321",
        "address": "Phố Dịch Vọng, Cầu Giấy",
        "district": "caugiay",
        "date": str(clock.today() + timedelta(days=1)),
        "slot": "morning",
    }


def checkout(client: TestClient, **extra) -> dict:
    body = {**CHECKOUT, "delivery_date": str(clock.today() + timedelta(days=2)), **extra}
    response = client.post("/api/orders", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def accept_return(client: TestClient) -> dict:
    return {
        "action": "accept",
        "resolution": "refund",
        "courier_id": client.get("/api/admin/couriers").json()[0]["id"],
        "pickup_date": str(clock.today() + timedelta(days=1)),
        "pickup_slot": "morning",
    }


def move(client: TestClient, order: str, *actions: str) -> dict:
    for action in actions:
        response = client.patch(f"/api/admin/orders/{order}", json={"action": action})
        assert response.status_code == 200, response.text
    return response.json()


def test_sell_inspect_accept_buy_deliver_and_get_paid(client, as_role, travel):
    as_role("seller")
    created = client.post("/api/sell", json=sell_form())
    assert created.status_code == 201, created.text
    appointment = created.json()
    assert appointment["code"] == "LH-2416" and appointment["status"] == "new"
    item = appointment["items"][0]
    assert item["code"] == "LH-2416-01" and item["stage"] == "inspect"
    assert (item["commission_pct"], item["commission"], item["platform_fee"], item["seller_gets"]) == (
        15,
        30_000,
        10_000,
        170_000,
    )
    assert item["description"] == SELL_ROW["description"] and item["photo_ids"] == ["seller-lh-2415-rack"]
    assert (item["size_material"], item["bulky"]) == ("60 × 30 × 80 cm · 5 kg", True)

    as_role("ops")
    confirmed = client.patch("/api/admin/appointments/LH-2416", json={"action": "confirm"}).json()
    assert confirmed["status"] == "confirmed"

    as_role("inspector")
    incomplete = client.put(
        "/api/admin/listings/LH-2416-01/inspection",
        json={"checklist": [*CHECK_ALL_PASS[:7], None, None, None], "refit_photo_ids": ["x"]},
    )
    assert incomplete.status_code == 400 and incomplete.json()["detail"] == "Còn 3 tiêu chí chưa chấm."
    checklist = [*CHECK_ALL_PASS[:5], "defect", *CHECK_ALL_PASS[6:]]
    inspected = client.put(
        "/api/admin/listings/LH-2416-01/inspection",
        json={"checklist": checklist, "defects": ["Trầy nhẹ cạnh trên"], "refit_photo_ids": ["listing-rf-kg-0222"]},
    ).json()
    assert inspected["code"] == "RF-KG-0280" and inspected["grade"] == "B"
    board = client.get("/api/admin/inspection").json()
    assert next(a for a in board["appointments"] if a["code"] == "LH-2416")["status"] == "done"

    as_role("seller")
    live = client.post("/api/me/listings/RF-KG-0280/accept").json()[0]
    assert (live["stage"], live["day"], live["listed_price"]) == ("live", 1, 210_000)
    tem = client.get("/api/tem/RF-KG-0280").json()
    assert tem["grade"] == "B" and tem["inspector_name"] == "Lê Quang Huy" and tem["defects"] == ["Trầy nhẹ cạnh trên"]

    as_role("buyer")
    cart = client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-KG-0280"}).json()
    # The buyer's account is in Nam Từ Liêm: one Be trip from Cầu Giấy, 4 km, plus the bulky surcharge.
    assert cart["buyer_district"] == "namtuliem"
    assert [(t["km"], t["bulky_count"], t["fee"]) for t in cart["trips"]] == [(4, 1, 40_000)]
    assert (cart["subtotal"], cart["delivery_fee"], cart["total"]) == (210_000, 40_000, 250_000)
    order = checkout(client)
    assert order["status"] == "pending" and order["total"] == 250_000
    assert client.get("/api/listings/RF-KG-0280").json()["status"] == "sold"

    as_role("ops")
    move(client, order["code"], "confirm")
    as_role("courier")
    delivered = move(client, order["code"], "dispatch", "deliver")
    assert delivered["status"] == "delivered" and delivered["return_days_left"] == 7

    as_role("seller")
    payout = next(p for p in client.get("/api/me/payouts").json()["payouts"] if p["listing_code"] == "RF-KG-0280")
    assert payout["status"] == "held" and (payout["commission"], payout["amount"]) == (30_000, 170_000)
    assert payout["release_on"] == str(clock.today() + timedelta(days=8))

    as_role("admin")
    early = client.post(f"/api/admin/payouts/{payout['code']}/pay")
    assert early.status_code == 409
    travel(8)
    paid = client.post(f"/api/admin/payouts/{payout['code']}/pay").json()
    assert paid["status"] == "paid"
    as_role("seller")
    assert client.get("/api/me/listings/RF-KG-0280").json()["stage"] == "paid"


def test_day_15_sale_cuts_the_commission_for_the_seller(client, as_role):
    as_role("buyer")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-KS-0170"})
    order = checkout(client)
    assert order["lines"][0]["listed_price"] == 315_000  # the buyer's price never changes
    as_role("admin")
    move(client, order["code"], "confirm", "dispatch", "deliver")
    as_role("seller")
    ks = client.get("/api/me/listings/RF-KS-0170").json()
    assert (ks["commission"], ks["bonus"], ks["payout"]["amount"]) == (42_000, 18_000, 258_000)


def test_reprice_recomputes_the_commission_and_keeps_the_clock(client, as_role):
    as_role("seller")
    repriced = client.post("/api/me/listings/RF-BH-0142/reprice", json={"seller_price": 300_000}).json()
    assert (repriced["commission"], repriced["listed_price"], repriced["day"]) == (60_000, 315_000, 9)
    assert client.post("/api/me/listings/RF-BH-0142/reprice", json={"seller_price": 10_000}).status_code == 400
    odd = client.post("/api/me/listings/RF-BH-0142/reprice", json={"seller_price": 150_500})
    assert odd.status_code == 400 and "nghìn đồng" in odd.json()["detail"]
    withdrawn = client.post("/api/me/listings/RF-BH-0142/withdraw").json()[0]
    assert withdrawn["stage"] == "withdrawn"
    assert "RF-BH-0142" not in {i["code"] for i in client.get("/api/listings").json()}


def test_combo_swap_and_remove(client):
    swapped = client.post(
        "/api/cart/lines",
        json={"kind": "combo", "code": "C-HT01", "chosen": ["RF-BH-0142", "RF-GH-0151", "RF-DB-0163", "RF-KS-0170"]},
    )
    assert swapped.status_code == 200, swapped.text
    line = swapped.json()["lines"][0]
    assert line["price"] == 1_428_000
    assert (swapped.json()["delivery_fee"], swapped.json()["free_reason"]) == (0, "combo")  # a combo ships free
    removed = client.patch(
        f"/api/cart/lines/{line['id']}", json={"chosen": ["RF-BH-0142", "RF-GH-0151", "RF-DB-0163"]}
    ).json()
    assert removed["lines"][0]["price"] == 1_113_000
    no_chair = client.patch(
        f"/api/cart/lines/{line['id']}", json={"chosen": ["RF-BH-0142", "RF-DB-0163", "RF-KS-0170"]}
    )
    assert no_chair.status_code == 400
    two = client.patch(f"/api/cart/lines/{line['id']}", json={"chosen": ["RF-BH-0142", "RF-GH-0151"]})
    assert two.status_code == 400
    wrong_type = client.patch(
        f"/api/cart/lines/{line['id']}", json={"chosen": ["RF-BH-0142", "RF-GH-0151", "RF-TN-0256"]}
    )
    assert wrong_type.status_code == 400


def test_whole_set_is_never_split(client):
    single = client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-BH-0276"})
    assert single.status_code == 400
    split = client.post(
        "/api/cart/lines",
        json={"kind": "combo", "code": "C-HT02", "chosen": ["RF-BH-0276", "RF-GH-0277", "RF-DB-0163"]},
    )
    assert split.status_code == 400
    whole = client.post("/api/cart/lines", json={"kind": "combo", "code": "C-HT02"})
    assert whole.status_code == 200 and whole.json()["total"] == 1_176_000


def test_an_item_sold_meanwhile_blocks_checkout_with_409(client, as_role):
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GH-0151"})
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-HD-0262"})
    with TestClient(app) as other:
        login(other, "buyer")
        other.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GH-0151"})
        checkout(other)
    cart = client.get("/api/cart", params={"district": "namtuliem"}).json()
    assert cart["blocked"] and [line["state"] for line in cart["lines"]] == ["sold", "ok"]
    # Only the box set still ships: one trip from Hai Bà Trưng, 13 km.
    assert [(t["seller_district"], t["km"], t["fee"]) for t in cart["trips"]] == [("haibatrung", 13, 71_000)]
    assert cart["total"] == 126_000 + 71_000
    response = client.post("/api/orders", json={**CHECKOUT, "delivery_date": str(clock.today())})
    assert response.status_code == 409 and "RF-GH-0151" in response.json()["detail"]


def test_cancelled_order_puts_listings_back_on_sale(client, as_role):
    as_role("buyer")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GB-0230"})
    order = checkout(client)
    cancelled = client.post(f"/api/me/orders/{order['code']}/cancel").json()
    assert cancelled["status"] == "cancelled"
    assert client.get("/api/listings/RF-GB-0230").json()["status"] == "live"


RETURN = {
    "issues": ["khung_nut"],
    "description": "Chân ghế nứt khi ngồi.",
    "photo_ids": ["return-dt-1052"],
    "not_on_tem_confirmed": True,
}


def test_hidden_defect_return_inside_7_days_cancels_the_payout(client, as_role):
    as_role("buyer")
    filed = client.post("/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236"})
    assert filed.status_code == 201, filed.text
    assert filed.json()["code"] == "DT-1053" and filed.json()["status"] == "new"
    again = client.post("/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236"})
    assert again.status_code == 409
    as_role("admin")
    assert client.post("/api/admin/payouts/PT-1209/pay").status_code == 409
    as_role("ops")
    accepted = client.patch("/api/admin/returns/DT-1053", json=accept_return(client)).json()
    # 147.000 ₫ plus the whole 25.000 ₫ of its own trip from Cầu Giấy: it rode alone.
    assert accepted["status"] == "accepted" and accepted["refund_amount"] == 147_000 + 25_000
    as_role("seller")
    gx = client.get("/api/me/listings/RF-GX-0236").json()
    assert gx["stage"] == "returned" and gx["payout"]["status"] == "cancelled"
    as_role("courier")
    done = client.patch("/api/admin/returns/DT-1053", json={"action": "complete"}).json()
    assert done["status"] == "refunded"


PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 32
MP4 = b"\0\0\0\x18ftypmp42" + bytes(range(256))
MOV = b"\0\0\0\x14ftypqt  " + b"\0" * 32
HEIC = b"\0\0\0\x18ftypheic" + b"\0" * 32


def upload(client, path, data, name="tep", content_type="application/octet-stream"):
    return client.post(path, files={"file": (name, data, content_type)})


def test_uploads_are_typed_by_their_bytes(client):
    for path, data, content_type in (
        ("/api/images", PNG, "image/png"),
        ("/api/images/video", MP4, "video/mp4"),
        ("/api/images/video", MOV, "video/quicktime"),
    ):
        stored = upload(client, path, data)
        assert stored.status_code == 201, stored.text
        served = client.get(f"/api/images/{stored.json()['id']}")
        assert served.headers["content-type"] == content_type and served.content == data
    assert upload(client, "/api/images", b"<script>alert(1)</script>", "a.png", "image/png").status_code == 415
    assert upload(client, "/api/images", MP4, "a.png", "image/png").status_code == 415
    assert upload(client, "/api/images/video", PNG, "a.mp4", "video/mp4").status_code == 415
    assert upload(client, "/api/images/video", HEIC, "a.mp4", "video/mp4").status_code == 415


def test_upload_size_limits(client):
    mb = 1024 * 1024
    assert upload(client, "/api/images", PNG.ljust(8 * mb + 1, b"\0")).status_code == 413
    assert upload(client, "/api/images/video", MP4.ljust(30 * mb, b"\0")).status_code == 201
    assert upload(client, "/api/images/video", MP4.ljust(30 * mb + 1, b"\0")).status_code == 413


def test_a_video_is_served_by_byte_ranges(client):
    url = f"/api/images/{upload(client, '/api/images/video', MP4).json()['id']}"
    size = len(MP4)
    for asked, start, end in (("bytes=0-1", 0, 1), ("bytes=100-", 100, size - 1), ("bytes=-5", size - 5, size - 1)):
        part = client.get(url, headers={"Range": asked})
        assert part.status_code == 206 and part.content == MP4[start : end + 1]
        assert part.headers["content-range"] == f"bytes {start}-{end}/{size}"
    assert client.get(url, headers={"Range": f"bytes={size}-"}).status_code == 416


def test_return_takes_several_issues_and_a_video(client, as_role):
    video = upload(client, "/api/images/video", MP4).json()["id"]
    as_role("buyer")
    body = {**RETURN, "listing_code": "RF-GX-0236", "issues": ["khung_nut", "oc_long", "khung_nut"]}
    filed = client.post("/api/me/orders/RF2426/returns", json={**body, "photo_ids": [], "video_id": video})
    assert filed.status_code == 201, filed.text
    as_role("ops")
    row = next(r for r in client.get("/api/admin/returns").json()["returns"] if r["code"] == filed.json()["code"])
    assert (row["issues"], row["photo_ids"], row["video_id"]) == (["khung_nut", "oc_long"], [], video)


def test_return_evidence_and_issues_are_checked(client):
    video = upload(client, "/api/images/video", MP4).json()["id"]
    photo = "return-dt-1052"
    for bad in (
        {"issues": []},
        {"issues": ["khong_co"]},
        {"photo_ids": []},
        {"photo_ids": [photo] * 4},
        {"photo_ids": ["khong-co"]},
        {"photo_ids": [video]},
        {"photo_ids": [], "video_id": photo},
        {"photo_ids": [photo], "video_id": video},
    ):
        refused = client.post("/api/tem/RF-GX-0236/returns", json={**RETURN, "phone": "0912345678", **bad})
        assert refused.status_code in (400, 422), bad
    assert client.get("/api/tem/RF-GX-0236").json()["open_return_code"] is None


def test_return_after_7_days_is_refused(client, as_role, travel):
    travel(6)  # delivered 12/12, today 13/12: the window ends 19/12
    as_role("buyer")
    last_day = client.post("/api/me/orders/RF2426/returns", json={**RETURN, "listing_code": "RF-GX-0236"})
    assert last_day.status_code == 201
    travel(7)
    late = client.post("/api/tem/RF-GX-0236/returns", json={**RETURN, "phone": "0912345678"})
    assert late.status_code == 409


def test_tem_return_needs_the_order_phone_and_hides_the_seller(client):
    wrong = client.post("/api/tem/RF-GX-0236/returns", json={**RETURN, "phone": "0900000000"})
    assert wrong.status_code == 403
    filed = client.post("/api/tem/RF-GX-0236/returns", json={**RETURN, "phone": "0912 345 678"})
    assert filed.status_code == 201 and filed.json()["phone"] is None
    tem = client.get("/api/tem/RF-GX-0236")
    assert tem.json()["open_return_code"] == filed.json()["code"]
    assert tem.json()["return_window"]["days_left"] == 6
    for code in ("RF-KS-0170", "RF-GX-0236"):
        page = client.get(f"/api/tem/{code}")
        assert page.status_code == 200 and page.json()["district_name"] == "Cầu Giấy"
        assert "Trần Văn Bình" not in page.text and "Dịch Vọng" not in page.text
    assert client.get("/api/tem/LH-2415-01").status_code == 404


def test_role_permissions(client, as_role):
    as_role("buyer")
    assert client.get("/api/partner/overview").status_code == 403
    assert client.get("/api/admin/summary").status_code == 403
    as_role("seller")
    assert client.get("/api/admin/summary").status_code == 403
    as_role("courier")
    assert client.patch("/api/admin/orders/RF2431", json={"action": "dispatch"}).status_code == 200
    assert (
        client.put("/api/admin/listings/LH-2415-01/inspection", json={"checklist": CHECK_ALL_PASS}).status_code == 403
    )
    as_role("inspector")
    assert client.patch("/api/admin/orders/RF2431", json={"action": "deliver"}).status_code == 403
    assert client.patch("/api/admin/appointments/LH-2415", json={"action": "confirm"}).status_code == 403
    as_role("ops")
    assert client.post("/api/admin/listings/LH-2415-01/refuse", json={"reason": "x"}).status_code == 403
    assert client.post("/api/admin/staff", json={"name": "Z", "email": "z@refit.vn"}).status_code == 403
    assert client.get("/api/admin/users").status_code == 200


def test_seller_only_touches_own_listings(client, as_role):
    as_role("seller")
    assert client.post("/api/me/listings/RF-GH-0151/accept").status_code == 404
    assert client.post("/api/me/listings/RF-BG-0250/withdraw").status_code == 200


def test_staff_build_a_combo_under_the_same_rule(client, as_role):
    as_role("ops")
    bad = client.post(
        "/api/admin/combos",
        json={"name": "Thử", "group": "hoc_tap", "listing_codes": ["RF-BH-0188", "RF-DB-0163"]},
    )
    assert bad.status_code == 400
    locked = client.post(
        "/api/admin/combos",
        json={"name": "Thử", "group": "hoc_tap", "listing_codes": ["RF-BH-0188", "RF-GH-0277", "RF-DB-0163"]},
    )
    assert locked.status_code == 409
    made = client.post(
        "/api/admin/combos",
        json={
            "name": "Góc làm việc chân sắt",
            "group": "hoc_tap",
            "listing_codes": ["RF-BH-0188", "RF-GH-0151", "RF-DB-0163"],
        },
    )
    assert made.status_code == 201 and made.json()["code"] == "C-HT04" and made.json()["price"] == 1_008_000
    assert client.delete("/api/admin/combos/C-HT04").status_code == 204
    assert client.get("/api/combos/C-HT04").status_code == 404


def test_cancelling_an_appointment_withdraws_its_items(client, as_role):
    as_role("seller")
    cancelled = client.post("/api/me/appointments/LH-2415/cancel").json()
    assert cancelled["status"] == "cancelled" and {i["stage"] for i in cancelled["items"]} == {"withdrawn"}


def test_refused_item_has_no_commission_and_closes_the_visit(client, as_role):
    as_role("inspector")
    refused = client.post("/api/admin/listings/LH-2415-01/refuse", json={"reason": "Khung gãy"}).json()
    assert refused["stage"] == "refused" and refused["code"] == "LH-2415-01"
    client.put(
        "/api/admin/listings/LH-2415-02/inspection",
        json={"checklist": CHECK_ALL_PASS, "refit_photo_ids": ["seller-lh-2415-boxes"]},
    )
    as_role("seller")
    assert client.get("/api/me/appointments/LH-2415").json()["status"] == "done"


def test_one_trip_per_seller_and_a_refund_takes_its_share_of_that_trip(client, as_role):
    as_role("buyer")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-DB-0163"})
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-GB-0230"})
    order = checkout(client)
    # Both items belong to the Thanh Xuân seller: one Be trip of 7 km.
    assert [(t["seller_district"], t["km"], t["bulky_count"], t["fee"]) for t in order["trips"]] == [
        ("thanhxuan", 7, 0, 40_000)
    ]
    assert (order["subtotal"], order["delivery_fee"], order["total"]) == (231_000, 40_000, 271_000)
    as_role("admin")
    move(client, order["code"], "confirm", "dispatch", "deliver")
    as_role("buyer")
    filed = client.post(f"/api/me/orders/{order['code']}/returns", json={**RETURN, "listing_code": "RF-DB-0163"})
    assert filed.status_code == 201, filed.text
    as_role("ops")
    accepted = client.patch(f"/api/admin/returns/{filed.json()['code']}", json=accept_return(client)).json()
    # 126.000 ₫ plus 126/231 of the 40.000 ₫ trip, 21.818 ₫ rounded to 22.000 ₫.
    assert accepted["refund_amount"] == 148_000


def test_from_500k_the_buyer_ships_free_and_refit_still_pays_be(client):
    cart = client.post(
        "/api/cart/lines", params={"district": "namtuliem"}, json={"kind": "listing", "code": "RF-BH-0142"}
    ).json()
    assert (cart["subtotal"], cart["free_reason"], cart["delivery_fee"], cart["delivery_cost"], cart["total"]) == (
        630_000,
        "threshold",
        0,
        40_000,
        630_000,
    )


def test_sell_form_needs_each_item_described_measured_and_photographed(client, as_role):
    as_role("seller")
    side = "Dài, rộng, cao mỗi cạnh từ 1 đến 300 cm."
    weight = "Cân nặng lớn hơn 0 và tối đa 200 kg."
    photos = "Gửi 1–6 ảnh cho từng món."
    cases = [
        ({"title": " "}, "Nhập tên từng món."),
        ({"description": " "}, "Nhập mô tả từng món."),
        ({"description": "x" * 1001}, "Mô tả mỗi món tối đa 1000 ký tự."),
        ({"seller_price": 40_000}, "Giá muốn nhận tối thiểu 50.000 ₫."),
        ({"seller_price": 150_500}, "Giá muốn nhận làm tròn đến nghìn đồng, ví dụ 150.000 ₫."),
        ({"height_cm": 0}, side),
        ({"length_cm": 301}, side),
        ({"weight_kg": 0}, weight),
        ({"weight_kg": 200.5}, weight),
        ({"material": "x" * 101}, "Chất liệu tối đa 100 ký tự."),
        ({"photo_ids": []}, photos),
        ({"photo_ids": ["p"] * 7}, photos),
    ]
    for change, detail in cases:
        response = client.post("/api/sell", json=sell_form({**SELL_ROW, **change}))
        assert (response.status_code, response.json()["detail"]) == (400, detail), change
    desk = {**SELL_ROW, "length_cm": 120, "width_cm": 60, "height_cm": 75, "weight_kg": 12.5, "material": "Gỗ cao su"}
    made = client.post("/api/sell", json=sell_form(desk, SELL_ROW))
    assert made.status_code == 201, made.text
    first, second = made.json()["items"]
    assert first["size_material"] == "120 × 60 × 75 cm · 12,5 kg · Gỗ cao su"
    assert (first["length_cm"], first["weight_kg"], first["material"], first["bulky"]) == (120, 12.5, "Gỗ cao su", True)
    assert first["photo_ids"] == second["photo_ids"] == ["seller-lh-2415-rack"]


def test_inspector_corrects_size_and_weight_but_not_the_price(client, as_role):
    as_role("inspector")
    body = {"checklist": CHECK_ALL_PASS, "refit_photo_ids": ["seller-lh-2415-boxes"], "seller_price": 1_000_000}
    bad = client.put("/api/admin/listings/LH-2415-02/inspection", json={**body, "weight_kg": 0})
    assert (bad.status_code, bad.json()["detail"]) == (400, "Cân nặng lớn hơn 0 và tối đa 200 kg.")
    fixed = client.put("/api/admin/listings/LH-2415-02/inspection", json={**body, "height_cm": 22, "weight_kg": 21})
    assert fixed.status_code == 200, fixed.text
    item = fixed.json()
    assert (item["length_cm"], item["height_cm"], item["weight_kg"], item["bulky"]) == (35, 22, 21.0, True)
    assert (item["seller_price"], item["title"]) == (90_000, "Hộp đựng đồ")
    board = client.get("/api/admin/inspection").json()
    shown = next(i for a in board["appointments"] for i in a["items"] if i["code"] == item["code"])
    assert (shown["height_cm"], shown["weight_kg"]) == (22, 21.0)
