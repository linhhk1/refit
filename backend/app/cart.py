"""The cart: listings and combos tied to the visitor's session, one of each, priced on every read.

Nothing is reserved here. A listing that sold meanwhile shows "Đã bán" and blocks checkout until removed.
Shipping is one Be trip per seller, priced once the buyer's district is known.
"""

from dataclasses import dataclass
from enum import StrEnum

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import pricing
from app.db import Db
from app.items import DISTRICT_NAMES, District, combo_ok
from app.listings import (
    ComboCard,
    ListingCard,
    combo_card,
    get_combo,
    get_listing,
    is_bulky,
    listing_card,
    locked_ids,
    seller_district,
)
from app.market import CartLine, Combo, LineKind, Listing, ListingStatus
from app.pricing import FreeReason, Trip
from app.users import AuthSession, OptionalUser, User, VisitorSession


class LineState(StrEnum):
    ok = "ok"
    sold = "sold"  # an item sold or left the market: "Đã bán", remove it
    paused = "paused"  # staff took the combo off sale: "Tạm ngừng bán", remove it


class CartLineOut(BaseModel):
    id: int
    kind: LineKind
    state: LineState
    listing: ListingCard | None
    combo: ComboCard | None
    items: list[ListingCard]  # the line's listings: one for a listing, the chosen ones for a combo
    price: int


class TripOut(BaseModel):
    seller_district: District
    seller_district_name: str
    km: int
    bulky_count: int
    fee: int


def trip_out(trip: Trip) -> TripOut:
    return TripOut(
        seller_district=trip.seller_district,
        seller_district_name=DISTRICT_NAMES[trip.seller_district],
        km=trip.km,
        bulky_count=trip.bulky_count,
        fee=trip.fee,
    )


class CartOut(BaseModel):
    lines: list[CartLineOut]
    count: int
    has_combo: bool
    subtotal: int
    buyer_district: District | None
    trips: list[TripOut]  # empty until the buyer's district is known
    delivery_cost: int | None  # the sum of the trip fees, None while the district is unknown
    delivery_fee: int | None  # what the buyer pays: 0 when free, None while unknown and not free
    free_reason: FreeReason | None
    delivery_from: int  # the cheapest trip, for "Phí giao từ 20.000 ₫"
    free_delivery_from: int
    total: int
    blocked: bool  # some line is sold or paused: checkout returns 409 until it is removed


@dataclass(frozen=True)
class Shipping:
    trips: list[Trip]
    trip_of: dict[int, int]  # listing id -> index in `trips`
    free_reason: FreeReason | None
    cost: int | None
    fee: int | None


def shipping(db: Session, items: list[Listing], has_combo: bool, buyer: District | None) -> Shipping:
    """One trip per seller pickup; the order ships free with a combo or from 500.000 ₫."""
    reason = pricing.delivery_free(has_combo, sum(pricing.listed_price(i.seller_price) for i in items))
    if buyer is None:
        return Shipping(trips=[], trip_of={}, free_reason=reason, cost=None, fee=0 if reason else None)
    groups: dict[tuple[int, District], list[Listing]] = {}
    for item in items:
        groups.setdefault((item.seller_id, seller_district(db, item)), []).append(item)
    trips = [pricing.trip(district, buyer, sum(map(is_bulky, group))) for (_, district), group in groups.items()]
    trip_of = {item.id: n for n, group in enumerate(groups.values()) for item in group}
    cost = sum(t.fee for t in trips)
    return Shipping(trips=trips, trip_of=trip_of, free_reason=reason, cost=cost, fee=0 if reason else cost)


def buyer_district(district: District | None, user: User | None) -> District | None:
    """The district the cart is priced for: the one asked for, else the account's."""
    return district or (user.district if user else None)


def line_items(db: Session, line: CartLine) -> list[Listing]:
    if line.listing is not None:
        return [line.listing]
    return [db.get_one(Listing, listing_id) for listing_id in line.chosen]


def line_state(line: CartLine, items: list[Listing]) -> LineState:
    if any(i.status != ListingStatus.live for i in items):
        return LineState.sold
    return LineState.ok if line.combo is None or line.combo.active else LineState.paused


def cart_lines(db: Session, session: AuthSession) -> list[CartLine]:
    return list(db.scalars(select(CartLine).where(CartLine.session_id == session.id).order_by(CartLine.id)))


def cart_out(db: Session, session: AuthSession, buyer: District | None) -> CartOut:
    locked = locked_ids(db)
    out: list[CartLineOut] = []
    ok_items: list[Listing] = []
    for line in cart_lines(db, session):
        items = line_items(db, line)
        if line_state(line, items) == LineState.ok:
            ok_items.extend(items)
        out.append(
            CartLineOut(
                id=line.id,
                kind=line.kind,
                state=line_state(line, items),
                listing=listing_card(db, line.listing, locked) if line.listing else None,
                combo=combo_card(db, line.combo) if line.combo else None,
                items=[listing_card(db, i, locked) for i in items],
                price=sum(pricing.listed_price(i.seller_price) for i in items),
            )
        )
    ok = [line for line in out if line.state == LineState.ok]
    has_combo = any(line.kind == LineKind.combo for line in ok)
    subtotal = sum(line.price for line in ok)
    ship = shipping(db, ok_items, has_combo, buyer)
    return CartOut(
        lines=out,
        count=len(out),
        has_combo=has_combo,
        subtotal=subtotal,
        buyer_district=buyer,
        trips=[trip_out(t) for t in ship.trips],
        delivery_cost=ship.cost,
        delivery_fee=ship.fee,
        free_reason=ship.free_reason,
        delivery_from=pricing.DELIVERY_FROM,
        free_delivery_from=pricing.FREE_DELIVERY_FROM,
        total=subtotal + (ship.fee or 0),
        blocked=len(ok) != len(out),
    )


def check_chosen(db: Session, combo: Combo, chosen: list[Listing]) -> None:
    """The buyer's version of a combo: each pick sits in a slot of its own type and the combo rule holds."""
    if len({c.id for c in chosen}) != len(chosen):
        raise HTTPException(400, "Mỗi món chỉ chọn một lần.")
    in_combo = {ci.listing_id for ci in combo.items}
    if combo.whole_set_only and {c.id for c in chosen} != in_combo:
        raise HTTPException(400, "Bộ này chỉ bán cả bộ, không đổi hoặc bỏ món.")
    slot_types = [ci.listing.item_type for ci in combo.items]
    locked = locked_ids(db) - in_combo
    for item in chosen:
        if item.id not in in_combo and (item.item_type not in slot_types or item.id in locked):
            raise HTTPException(400, f"{item.code} không đổi được vào combo này.")
        if item.status != ListingStatus.live:
            raise HTTPException(409, f"{item.code} đã bán. Chọn món thay.")
    if not combo_ok(combo.group, [c.item_type for c in chosen]):
        raise HTTPException(400, "Combo cần đủ món chính và ít nhất 3 món.")


def in_cart(db: Session, session: AuthSession, skip: CartLine | None = None) -> set[int]:
    return {i.id for line in cart_lines(db, session) if line is not skip for i in line_items(db, line)}


# Schemas and routes --------------------------------------------------------------------------------


class LineIn(BaseModel):
    kind: LineKind
    code: str
    chosen: list[str] | None = None  # combo only: listing codes after Đổi món / Bỏ món


class LinePatch(BaseModel):
    chosen: list[str]


def _resolve(db: Session, codes: list[str]) -> list[Listing]:
    return [get_listing(db, code) for code in codes]


def _set_combo(db: Session, session: AuthSession, line: CartLine, combo: Combo, codes: list[str] | None) -> None:
    chosen = _resolve(db, codes) if codes is not None else [ci.listing for ci in combo.items]
    check_chosen(db, combo, chosen)
    if {c.id for c in chosen} & in_cart(db, session, skip=line):
        raise HTTPException(409, "Một món trong combo đã có trong giỏ.")
    line.chosen = [c.id for c in chosen]


router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("")
def read_cart(session: VisitorSession, user: OptionalUser, db: Db, district: District | None = None) -> CartOut:
    db.commit()
    return cart_out(db, session, buyer_district(district, user))


@router.post("/lines")
def create_line(
    body: LineIn, session: VisitorSession, user: OptionalUser, db: Db, district: District | None = None
) -> CartOut:
    if body.kind == LineKind.listing:
        listing = get_listing(db, body.code)
        if listing.status != ListingStatus.live:
            raise HTTPException(409, f"{listing.code} đã bán.")
        if listing.id in locked_ids(db):
            raise HTTPException(400, "Món này chỉ bán cả bộ. Thêm cả combo vào giỏ.")
        if listing.id in in_cart(db, session):
            raise HTTPException(409, "Món này đã có trong giỏ.")
        db.add(CartLine(session_id=session.id, kind=LineKind.listing, listing_id=listing.id, chosen=[]))
    else:
        combo = get_combo(db, body.code)
        line = CartLine(session_id=session.id, kind=LineKind.combo, combo_code=combo.code, combo=combo)
        _set_combo(db, session, line, combo, body.chosen)
        db.add(line)
    db.commit()
    return cart_out(db, session, buyer_district(district, user))


def own_line(db: Session, session: AuthSession, line_id: int) -> CartLine:
    line = db.get(CartLine, line_id)
    if line is None or line.session_id != session.id:
        raise HTTPException(404, "Không tìm thấy dòng trong giỏ.")
    return line


@router.patch("/lines/{line_id}")
def update_line(
    line_id: int, body: LinePatch, session: VisitorSession, user: OptionalUser, db: Db, district: District | None = None
) -> CartOut:
    """Đổi món or Bỏ món on a combo line."""
    line = own_line(db, session, line_id)
    if line.combo is None:
        raise HTTPException(400, "Chỉ đổi món trong combo.")
    _set_combo(db, session, line, line.combo, body.chosen)
    db.commit()
    return cart_out(db, session, buyer_district(district, user))


@router.delete("/lines/{line_id}")
def delete_line(
    line_id: int, session: VisitorSession, user: OptionalUser, db: Db, district: District | None = None
) -> CartOut:
    db.delete(own_line(db, session, line_id))
    db.commit()
    return cart_out(db, session, buyer_district(district, user))
