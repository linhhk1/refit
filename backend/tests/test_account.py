from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import LOGINS, PASSWORD, login
from tests.test_flows import checkout

PROFILE = {"name": "Nguyễn Minh Anh", "phone": "0912 345 678", "email": "minhanh.nguyen@example.com"}
ADDRESS = {"name": "Lê Thu Hà", "phone": "0987 111 222", "district": "dongda", "detail": "Số 5 ngõ 82 Chùa Láng"}


def sign_in(client, who, password=PASSWORD):
    return client.post("/api/auth/login", json={"login": who, "password": password}).status_code


def test_account_routes_need_a_signed_in_user(client):
    assert client.put("/api/me/profile", json=PROFILE).status_code == 401
    assert client.post("/api/me/password", json={"current": PASSWORD, "new": "matkhau123"}).status_code == 401
    assert client.get("/api/me/addresses").status_code == 401


def test_profile_edit_changes_the_login(client, as_role):
    as_role("buyer")
    saved = client.put("/api/me/profile", json={"name": " Minh Anh ", "phone": "0901.222.333", "email": ""})
    assert saved.status_code == 200, saved.text
    me = client.get("/api/auth/me").json()
    assert (me["name"], me["phone"], me["email"]) == ("Minh Anh", "0901222333", None)
    assert sign_in(client, "0901222333") == 200
    assert sign_in(client, LOGINS["buyer"]) == 404


def test_profile_rejects_bad_input_and_contacts_of_another_account(client, as_role):
    as_role("buyer")
    assert client.put("/api/me/profile", json=PROFILE).status_code == 200  # one's own contacts are free
    for change, status in (
        ({"name": " "}, 400),
        ({"phone": "12345"}, 400),
        ({"email": "khong-phai-email"}, 400),
        ({"phone": LOGINS["seller"]}, 409),
        ({"email": "Binh.Tran@example.com"}, 409),
    ):
        assert client.put("/api/me/profile", json={**PROFILE, **change}).status_code == status, change
    me = client.get("/api/auth/me").json()
    assert (me["phone"], me["email"]) == ("0912345678", "minhanh.nguyen@example.com")


def test_an_unverified_new_phone_does_not_open_a_guests_orders(client, as_role):
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-KG-0222"})
    guest = checkout(client, name="Khách lạ", phone="0909 888 777")
    as_role("buyer")
    before = {o["code"] for o in client.get("/api/me/orders").json()}
    client.put("/api/me/profile", json={**PROFILE, "phone": "0909 888 777"})
    assert {o["code"] for o in client.get("/api/me/orders").json()} == before
    client.post("/api/auth/otp/verify", json={"phone": "0909888777", "code": "123456"})
    assert guest["code"] in {o["code"] for o in client.get("/api/me/orders").json()}


def test_password_change_needs_the_current_one_and_signs_out_other_devices(client, as_role):
    as_role("buyer")
    with TestClient(app) as other:
        login(other, "buyer")
        wrong = client.post("/api/me/password", json={"current": "sai-mat-khau1", "new": "matkhau123"})
        assert wrong.status_code == 403
        for weak in ("abc123", "chitoanchu"):
            assert client.post("/api/me/password", json={"current": PASSWORD, "new": weak}).status_code == 400
        assert other.get("/api/auth/me").json() is not None
        assert client.post("/api/me/password", json={"current": PASSWORD, "new": "matkhau123"}).status_code == 204
        assert client.get("/api/auth/me").json() is not None
        assert other.get("/api/auth/me").json() is None
    assert sign_in(client, LOGINS["buyer"]) == 401
    assert sign_in(client, LOGINS["buyer"], "matkhau123") == 200


def test_address_book_keeps_one_default(client, as_role):
    as_role("buyer")
    seeded = client.get("/api/me/addresses").json()
    assert [(a["detail"], a["district_name"], a["is_default"]) for a in seeded] == [
        ("Ký túc xá Mỹ Đình", "Nam Từ Liêm", True),
        ("Số 8 ngõ 175 Xuân Thủy", "Cầu Giấy", False),
    ]
    added = client.post("/api/me/addresses", json=ADDRESS)
    assert added.status_code == 201
    new = next(a for a in added.json() if a["detail"] == ADDRESS["detail"])
    assert new["phone"] == "0987111222" and not new["is_default"]
    picked = client.post(f"/api/me/addresses/{new['id']}/default").json()
    assert [a["id"] for a in picked if a["is_default"]] == [new["id"]]
    assert client.delete(f"/api/me/addresses/{new['id']}").status_code == 409
    left = client.delete(f"/api/me/addresses/{seeded[0]['id']}").json()
    assert [a["id"] for a in left] == [new["id"], seeded[1]["id"]]


def test_first_address_becomes_the_default(client, as_role):
    as_role("seller")
    assert client.get("/api/me/addresses").json() == []
    assert client.post("/api/me/addresses", json=ADDRESS).json()[0]["is_default"]


def test_address_input_and_owner_are_checked(client, as_role):
    as_role("buyer")
    mine = client.get("/api/me/addresses").json()
    for change, status in (
        ({"name": ""}, 400),
        ({"phone": "123"}, 400),
        ({"detail": " "}, 400),
        ({"district": "longbien"}, 422),
    ):
        assert client.post("/api/me/addresses", json={**ADDRESS, **change}).status_code == status, change
    as_role("seller")
    assert client.post(f"/api/me/addresses/{mine[1]['id']}/default").status_code == 404
    assert client.delete(f"/api/me/addresses/{mine[1]['id']}").status_code == 404
    as_role("buyer")
    assert client.get("/api/me/addresses").json() == mine
