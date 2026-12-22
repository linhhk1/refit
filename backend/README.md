# ReFit backend

The FastAPI app behind Pre-loved ReFit. It stores everything in Postgres, pictures included, and seeds an empty database on start. [Architecture](../docs/architecture.md) explains the module split. [The domain reference](../docs/domain.md) lists entities, statuses, pricing rules and routes.

## Run it

Start Postgres from the repository root. It listens on `127.0.0.1:5435`.

```bash
docker compose up -d db
```

Install the dependencies and start the API on port 8000 from `backend/`:

```bash
uv sync && uv run uvicorn app.main:app --reload
```

On start, the app creates the tables and seeds the database if it has no users. The interactive API docs are at http://localhost:8000/docs.

## Settings

The app reads these environment variables, or a `.env` file in `backend/`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://refit:refit@127.0.0.1:5435/refit` | SQLAlchemy URL of the database |
| `SESSION_DAYS` | `30` | Lifetime of the `refit_session` cookie |
| `SEED_ON_STARTUP` | `true` | Seed an empty database on start |
| `TRANSFER_BANK`, `TRANSFER_ACCOUNT_NO`, `TRANSFER_ACCOUNT_NAME` | placeholders | Bank details on the QR transfer of an order confirmation |

## Code layout

| Path | Holds |
| --- | --- |
| `app/main.py` | The app, its routers and the startup seed |
| `app/workflow.py` | `apply` and `available`, which every workflow uses with its transition table |
| `app/market.py` | The marketplace tables (appointments, listings, combos, cart, orders, payouts, returns) and their transition tables |
| `app/items.py` | The accepted item types, combo groups and served districts |
| `app/listings.py` | What buyers see: live listings, combos with swap options, the public tem page |
| `app/seller.py` | The Sell form (per-item size, weight and photos), inspection results, accepting the price, appointments, payouts |
| `app/cart.py`, `app/orders.py`, `app/returns.py`, `app/admin.py`, `app/users.py` | One domain each: schemas and routes |
| `app/account.py` | The signed-in user's profile, password and address book |
| `app/pricing.py` | Commission, platform fee, Be trip fees, day counts, windows and grades, as pure functions |
| `app/codes.py` | Readable codes such as `RF2426`, issued from the `counters` table |
| `app/seed/` | The demo dataset (`data.py`), its loader (`loader.py`), the picture manifest (`images.json`) and the pictures |
| `scripts/generate_images.py` | Draws the seed pictures through OpenRouter |
| `tests/` | HTTP tests against a real Postgres database |

## Test

The tests use a `refit_test` database on the Compose Postgres. `tests/conftest.py` drops and recreates it each run, creates the tables, seeds once per run and rolls back each test.

```bash
uv run pytest
```

Run the linters and the type checker before you commit:

```bash
uv run ruff check && uv run ruff format --check && uv run pyright
```
