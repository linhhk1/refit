from tests.conftest import LOGINS, PASSWORD, login

NEW_BUYER = {
    "role": "buyer",
    "name": "Ngô Thị Lan",
    "phone": "0901 234 567",
    "email": "lan.ngo@example.com",
    "password": "phongtro2026",
    "district": "dongda",
    "agree": True,
}


def test_each_seeded_role_signs_in_and_me_reports_it(client):
    for role in LOGINS:
        user = login(client, role)
        assert user["role"] == role
        assert client.get("/api/auth/me").json()["id"] == user["id"]


def test_login_errors(client):
    unknown = client.post("/api/auth/login", json={"login": "0900000000", "password": PASSWORD})
    assert unknown.status_code == 404
    wrong = client.post("/api/auth/login", json={"login": LOGINS["buyer"], "password": "sai-mat-khau1"})
    assert wrong.status_code == 401
    malformed = client.post("/api/auth/login", json={"login": "abc", "password": PASSWORD})
    assert malformed.status_code == 400


def test_session_cookie_is_http_only(client):
    response = client.post("/api/auth/login", json={"login": LOGINS["buyer"], "password": PASSWORD})
    cookie = response.headers["set-cookie"].lower()
    assert "refit_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie


def test_register_then_any_six_digits_verify_and_sign_in(client):
    created = client.post("/api/auth/register", json=NEW_BUYER)
    assert created.status_code == 201
    assert created.json() == {"phone": "0901234567"}
    pending = client.post("/api/auth/login", json={"login": NEW_BUYER["phone"], "password": NEW_BUYER["password"]})
    assert pending.status_code == 403
    assert client.post("/api/auth/otp/verify", json={"phone": "0901234567", "code": "12a456"}).status_code == 400
    verified = client.post("/api/auth/otp/verify", json={"phone": "0901234567", "code": "834201"})
    assert verified.status_code == 200
    assert verified.json()["status"] == "active" and verified.json()["code"].startswith("U-")
    me = client.get("/api/auth/me").json()
    assert (me["name"], me["district"]) == ("Ngô Thị Lan", "dongda")


def test_register_rejects_duplicates_and_bad_input(client):
    duplicate = client.post("/api/auth/register", json={**NEW_BUYER, "phone": LOGINS["buyer"]})
    assert duplicate.status_code == 409
    weak = client.post("/api/auth/register", json={**NEW_BUYER, "password": "abcdefgh"})
    assert weak.status_code == 400
    for role in ("buyer", "seller"):
        without_district = client.post("/api/auth/register", json={**NEW_BUYER, "role": role, "district": None})
        assert without_district.status_code == 400 and "quận" in without_district.json()["detail"]
    admin = client.post("/api/auth/register", json={**NEW_BUYER, "role": "admin"})
    assert admin.status_code == 400


def test_logout_keeps_the_cart_but_drops_the_user(client):
    login(client, "buyer")
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-KG-0222"})
    assert client.post("/api/auth/logout").status_code == 204
    guest = client.get("/api/auth/me")
    assert guest.status_code == 200 and guest.json() is None
    assert client.get("/api/cart").json()["count"] == 1


def test_guest_cart_survives_login(client):
    client.post("/api/cart/lines", json={"kind": "listing", "code": "RF-KG-0222"})
    login(client, "buyer")
    assert client.get("/api/cart").json()["count"] == 1


def test_password_reset_channel(client):
    assert client.post("/api/auth/password-reset", json={"login": "0912.345.678"}).json() == {"channel": "sms"}
    assert client.post("/api/auth/password-reset", json={"login": "a@b.vn"}).json() == {"channel": "email"}
