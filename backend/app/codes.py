"""Human-readable codes, issued from the `counters` table so they never collide."""

import re
from enum import StrEnum

from sqlalchemy import Integer, String, func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base
from app.items import Group, ItemType


class Counter(Base):
    __tablename__ = "counters"

    name: Mapped[str] = mapped_column(String(32), primary_key=True)
    value: Mapped[int] = mapped_column(Integer)


class CodeKind(StrEnum):
    order = "order"
    appointment = "appointment"
    payout = "payout"
    return_ = "return"
    buyer = "buyer"
    seller = "seller"
    staff = "staff"


FORMATS: dict[CodeKind, tuple[str, int]] = {
    CodeKind.order: ("RF", 4),
    CodeKind.appointment: ("LH-", 4),
    CodeKind.payout: ("PT-", 4),
    CodeKind.return_: ("DT-", 4),
    CodeKind.buyer: ("U-", 4),
    CodeKind.seller: ("P-", 4),
    CodeKind.staff: ("S-", 2),
}

# One serial across every item type: RF-BH-0142, RF-GH-0151, ...
LISTING_CODE = re.compile(r"^RF-([A-Z]{2})-(\d{4})$")
COMBO_PREFIX = {Group.hoc_tap: "HT", Group.sua_soan: "SS"}
COMBO_CODE = re.compile(r"^C-(HT|SS)(\d{2})$")


def _advance(db: Session, name: str, at_least: int | None = None) -> int:
    """Increment the counter (or raise it to `at_least`) and return its new value, atomically."""
    stmt = insert(Counter).values(name=name, value=at_least if at_least is not None else 1)
    new_value = func.greatest(Counter.value, stmt.excluded.value) if at_least is not None else Counter.value + 1
    stmt = stmt.on_conflict_do_update(index_elements=[Counter.name], set_={"value": new_value})
    return db.execute(stmt.returning(Counter.value)).scalar_one()


def issue(db: Session, kind: CodeKind) -> str:
    prefix, width = FORMATS[kind]
    return f"{prefix}{_advance(db, kind.value):0{width}d}"


def observe(db: Session, kind: CodeKind, code: str) -> None:
    """Record a code that already exists so the next issued one comes after it."""
    prefix, _ = FORMATS[kind]
    _advance(db, kind.value, int(code.removeprefix(prefix)))


def issue_listing(db: Session, item_type: ItemType) -> str:
    return f"RF-{ItemType(item_type)}-{_advance(db, 'listing'):04d}"


def observe_listing(db: Session, code: str) -> None:
    match = LISTING_CODE.match(code)
    if match is not None:  # a submitted item still carries its appointment code
        _advance(db, "listing", int(match.group(2)))


def issue_combo(db: Session, group: Group) -> str:
    prefix = COMBO_PREFIX[Group(group)]
    return f"C-{prefix}{_advance(db, f'combo:{prefix}'):02d}"


def observe_combo(db: Session, code: str) -> None:
    match = COMBO_CODE.match(code)
    if match is None:
        raise ValueError(f"bad combo code {code}")
    _advance(db, f"combo:{match.group(1)}", int(match.group(2)))
