from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import account, admin, cart, images, listings, orders, returns, seller, users
from app.config import settings
from app.db import Base, SessionLocal, engine
from app.seed.loader import seed_if_empty


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    Base.metadata.create_all(engine)
    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed_if_empty(db)
    yield


app = FastAPI(title="Pre-loved ReFit API", lifespan=lifespan)
for module in (users, account, listings, cart, orders, returns, seller, admin, images):
    app.include_router(module.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
