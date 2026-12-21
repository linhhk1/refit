"""Tests run against a separate Postgres database, `refit_test`, seeded once per session.

Each test runs inside a transaction that is rolled back afterwards, so every test sees the fresh seed.
"""

import os
from collections.abc import Iterator

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

ADMIN_URL = os.environ.get("TEST_ADMIN_URL", "postgresql://refit:refit@127.0.0.1:5435/refit")
TEST_DB = "refit_test"
SERVER_URL = ADMIN_URL.rsplit("/", 1)[0].replace("postgresql://", "postgresql+psycopg://", 1)
os.environ["DATABASE_URL"] = f"{SERVER_URL}/{TEST_DB}"
os.environ["SEED_ON_STARTUP"] = "false"


from app.db import Base, engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.loader import seed_if_empty  # noqa: E402

PASSWORD = "refit2026"
LOGINS = {
    "buyer": "0912 345 678",
    "seller": "0987 654 321",
    "admin": "admin@refit.vn",
    "ops": "mai.trinh@refit.vn",
    "inspector": "huy.le@refit.vn",
    "courier": "an.bui@refit.vn",
}


@pytest.fixture(scope="session", autouse=True)
def database() -> None:
    # A fresh database every run, so tables an older schema left behind never get in the way.
    with psycopg.connect(ADMIN_URL, autocommit=True) as conn:
        conn.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}" WITH (FORCE)')
        conn.execute(f'CREATE DATABASE "{TEST_DB}"')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        assert seed_if_empty(db)


@pytest.fixture
def db() -> Iterator[Session]:
    connection = engine.connect()
    outer = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def login(client: TestClient, role: str) -> dict:
    response = client.post("/api/auth/login", json={"login": LOGINS[role], "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def as_role(client: TestClient):
    """Sign the test client in as one of the seeded roles."""

    def sign_in(role: str) -> TestClient:
        login(client, role)
        return client

    return sign_in


@pytest.fixture
def travel(monkeypatch: pytest.MonkeyPatch):
    """Move the demo clock forward by whole days: `travel(8)`."""
    from datetime import timedelta

    from app import clock

    real_now = clock.now

    def go(days: int) -> None:
        monkeypatch.setattr(clock, "now", lambda: real_now() + timedelta(days=days))

    return go
