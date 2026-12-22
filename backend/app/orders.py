"""Orders: checkout from the cart, the order transition table, payouts at delivery, buyer and staff views."""

from collections import Counter
from dataclasses import asdict
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import and_, select, update
from sqlalchemy.orm import Session

from app import clock, codes, pricing
from app.cart import TripOut, cart_lines, check_chosen, line_items, shipping, trip_out
from app.config import settings
from app.db import Db
from app.items import DISTRICT_NAMES, District
from app.listings import ListingCard, get_combo, listing_card, locked_ids, norm_code
from app.market import (
    LISTING_FLOW,
    ORDER_FLOW,
    Combo,
    LineKind,
    Listing,
    ListingAction,
    ListingStatus,
    Order,
    OrderAction,
    OrderLine,
    OrderStatus,
    PaymentMethod,
    Payout,
    PayoutStatus,
    Return,
    ReturnStatus,
)
from app.pricing import FreeReason, Slot, Trip
from app.users import (
    SYSTEM,
    Actor,
    CurrentUser,
    OptionalUser,
    Perm,
    Role,
    StaffUser,
    User,
    UserStatus,
    VisitorSession,
    actor_of,
    require,
)
from app.workflow import apply, available

# Side effects -------------------------------------------------------------------------------------


def sell_listing(listing: Listing, today: date) -> None:
    listing.status = apply(LISTING_FLOW, listing.status, ListingAction.sell, SYSTEM)
    listing.sold_on = today


def release_listings(order: Order) -> None:
    """A cancelled order puts its listings back on sale with their clock unchanged."""
    for line in order.lines:
        line.listing.status = apply(LISTING_FLOW, line.listing.status, ListingAction.unsell, SYSTEM)
        line.listing.sold_on = None


def create_payouts(db: Session, order: Order, delivered_on: date) -> None:
    for line in order.lines:
        db.add(
            Payout(
                code=codes.issue(db, codes.CodeKind.payout),
                seller_id=line.listing.seller_id,
                order_code=order.code,
                listing_id=line.listing_id,
                seller_price=line.seller_price,
                commission=line.commission,
                bonus=line.bonus,
                amount=line.seller_price - line.commission,
                release_on=pricing.payout_on(delivered_on),
                status=PayoutStatus.held,
            )
        )


def act(db: Session, order: Order, action: OrderAction, actor: Actor) -> None:
    order.status = apply(ORDER_FLOW, order.status, action, actor, is_owner=order.buyer_id == actor.user_id)
    now = clock.now()
    if action == OrderAction.confirm:
        order.confirmed_at = now
    elif action == OrderAction.dispatch:
        order.dispatched_at = now
    elif action == OrderAction.deliver:
        order.delivered_on = now.date()
        order.paid_at = order.paid_at or now  # COD is collected at the door
        create_payouts(db, order, now.date())
    elif action == OrderAction.cancel:
        order.cancelled_at = now
        release_listings(order)


def get_courier(db: Session, user_id: int) -> User:
    courier = db.get(User, user_id)
    if courier is None or courier.role != Role.courier or courier.status != UserStatus.active:
        raise HTTPException(400, "Chọn một nhân viên Giao vận đang hoạt động.")
    return courier


def courier_name(db: Session, user_id: int | None) -> str | None:
    return db.get_one(User, user_id).name if user_id is not None else None


# Schemas ------------------------------------------------------------------------------------------


class OrderLineOut(BaseModel):
    listing: ListingCard
    combo_code: str | None
    combo_name: str | None
    listed_price: int
    trip: int  # index into OrderOut.trips
    return_code: str | None  # the latest return request for this item
    return_status: ReturnStatus | None
    payout_on: date | None  # staff only: when ReFit pays the seller, while the payout is held


class SellerPickup(BaseModel):
    """Staff only: where Giao vận picks each item up."""

    listing_code: str
    seller_name: str
    phone: str
    address: str
    district_name: str


class Transfer(BaseModel):
    amount: int
    memo: str
    bank: str
    account_no: str
    account_name: str


class OrderOut(BaseModel):
    code: str
    status: OrderStatus
    completed: bool  # "Hoàn tất": delivered, the return window closed and no open return
    actions: list[OrderAction]
    lines: list[OrderLineOut]
    name: str
    buyer_code: str | None
    phone: str
    address: str
    district: District
    district_name: str
    note: str
    delivery_date: date
    delivery_slot: Slot
    slot_hours: str
    payment: PaymentMethod
    paid_at: datetime | None
    subtotal: int
    trips: list[TripOut]
    delivery_cost: int  # what ReFit pays Be
    delivery_fee: int  # what the buyer was charged: 0 when free
    free_reason: FreeReason | None
    total: int
    transfer: Transfer | None
    courier_id: int | None
    courier_name: str | None
    created_at: datetime
    confirmed_at: datetime | None
    dispatched_at: datetime | None
    delivered_on: date | None
    cancelled_at: datetime | None
    cancel_reason: str | None  # staff only
    return_until: date | None
    return_days_left: int | None
    return_open: bool
    pickups: list[SellerPickup] | None


def latest_returns(db: Session, order: Order) -> dict[int, Return]:
    query = select(Return).where(Return.order_code == order.code).order_by(Return.created_at)
    return {r.listing_id: r for r in db.scalars(query)}


def order_out(db: Session, order: Order, actor: Actor) -> OrderOut:
    today = clock.today()
    buyer = db.get(User, order.buyer_id) if order.buyer_id else None
    returns = latest_returns(db, order)
    locked = locked_ids(db)
    delivered = order.status == OrderStatus.delivered and order.delivered_on is not None
    window_open = delivered and order.delivered_on is not None and pricing.return_open(order.delivered_on, today)
    open_return = any(r.status == ReturnStatus.new for r in returns.values())
    staff = Perm.staff in actor.perms or actor.system
    combos = {code: db.get_one(Combo, code) for code in {line.combo_code for line in order.lines} if code}
    pickups = None
    payout_dates: dict[int, date] = {}
    if staff:
        held = select(Payout).where(Payout.order_code == order.code, Payout.status == PayoutStatus.held)
        payout_dates = {p.listing_id: p.release_on for p in db.scalars(held)}
        pickups = []
        for line in order.lines:
            seller = db.get_one(User, line.listing.seller_id)
            appointment = line.listing.appointment
            pickups.append(
                SellerPickup(
                    listing_code=line.listing.code,
                    seller_name=seller.name,
                    phone=appointment.phone,
                    address=appointment.address,
                    district_name=DISTRICT_NAMES[appointment.district],
                )
            )
    return OrderOut(
        code=order.code,
        status=order.status,
        completed=delivered and not window_open and not open_return,
        actions=available(ORDER_FLOW, order.status, actor, order.buyer_id == actor.user_id),
        lines=[
            OrderLineOut(
                listing=listing_card(db, line.listing, locked),
                combo_code=line.combo_code,
                combo_name=combos[line.combo_code].name if line.combo_code else None,
                listed_price=line.listed_price,
                trip=line.trip,
                return_code=returns[line.listing_id].code if line.listing_id in returns else None,
                return_status=returns[line.listing_id].status if line.listing_id in returns else None,
                payout_on=payout_dates.get(line.listing_id),
            )
            for line in order.lines
        ],
        name=order.name,
        buyer_code=buyer.code if buyer else None,
        phone=order.phone,
        address=order.address,
        district=order.district,
        district_name=DISTRICT_NAMES[order.district],
        note=order.note,
        delivery_date=order.delivery_date,
        delivery_slot=order.delivery_slot,
        slot_hours=pricing.SLOT_HOURS[order.delivery_slot],
        payment=order.payment,
        paid_at=order.paid_at,
        subtotal=order.subtotal,
        trips=[trip_out(Trip(**t)) for t in order.trips],
        delivery_cost=order.delivery_cost,
        delivery_fee=order.delivery_fee,
        free_reason=pricing.delivery_free(any(line.combo_code for line in order.lines), order.subtotal),
        total=order.total,
        transfer=Transfer(
            amount=order.total,
            memo=f"{order.code} {order.phone}",
            bank=settings.transfer_bank,
            account_no=settings.transfer_account_no,
            account_name=settings.transfer_account_name,
        )
        if order.payment == PaymentMethod.qr
        else None,
        courier_id=order.courier_id,
        courier_name=courier_name(db, order.courier_id),
        created_at=order.created_at,
        confirmed_at=order.confirmed_at,
        dispatched_at=order.dispatched_at,
        delivered_on=order.delivered_on,
        cancelled_at=order.cancelled_at,
        cancel_reason=order.cancel_reason if staff else None,
        return_until=pricing.return_until(order.delivered_on) if delivered and order.delivered_on else None,
        return_days_left=pricing.return_days_left(order.delivered_on, today)
        if delivered and order.delivered_on
        else None,
        return_open=window_open,
        pickups=pickups,
    )


class CheckoutIn(BaseModel):
    delivery_date: date
    delivery_slot: Slot
    name: str
    phone: str
    address: str
    district: District
    payment: PaymentMethod
    note: str = ""


class OrderPatch(BaseModel):
    action: OrderAction | None = None
    delivery_date: date | None = None
    delivery_slot: Slot | None = None
    courier_id: int | None = None  # with "confirm", or alone to change the courier before delivery
    cancel_reason: str | None = Field(default=None, max_length=300)  # required with "cancel"


class Person(BaseModel):
    id: int
    name: str


class OrderList(BaseModel):
    counts: dict[OrderStatus, int]
    orders: list[OrderOut]


def get_order(db: Session, code: str) -> Order:
    order = db.get(Order, norm_code(code))
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn hàng.")
    return order


# Routes -------------------------------------------------------------------------------------------

router = APIRouter(prefix="/api", tags=["orders"])


@router.post("/orders", status_code=201)
def checkout(body: CheckoutIn, session: VisitorSession, user: OptionalUser, db: Db) -> OrderOut:
    lines = cart_lines(db, session)
    if not lines:
        raise HTTPException(400, "Giỏ hàng đang trống.")
    today = clock.today()
    if body.delivery_date < today:
        raise HTTPException(400, "Ngày giao đã qua. Chọn từ hôm nay trở đi.")
    if not body.name.strip():
        raise HTTPException(400, "Nhập họ tên người nhận.")
    if not pricing.is_phone(body.phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    if not body.address.strip():
        raise HTTPException(400, "Nhập địa chỉ nhận hàng.")
    wanted = [(line, item) for line in lines for item in line_items(db, line)]
    ids = [item.id for _, item in wanted]
    # Lock the rows: two buyers racing for one item, the second gets 409.
    rows = {row.id: row for row in db.scalars(select(Listing).where(Listing.id.in_(ids)).with_for_update())}
    sold = [rows[i].code for i in ids if rows[i].status != ListingStatus.live]
    if sold:
        raise HTTPException(409, f"Món đã bán: {', '.join(sold)}. Bỏ khỏi giỏ để đặt hàng.")
    for line in lines:
        if line.kind == LineKind.combo and line.combo_code:
            check_chosen(db, get_combo(db, line.combo_code), line_items(db, line))
    subtotal = sum(pricing.listed_price(item.seller_price) for _, item in wanted)
    has_combo = any(line.kind == LineKind.combo for line in lines)
    ship = shipping(db, [item for _, item in wanted], has_combo, body.district)
    assert ship.cost is not None and ship.fee is not None
    order_lines = []
    for position, (line, item) in enumerate(wanted):
        assert item.live_on is not None
        terms = pricing.sale_terms(item.seller_price, item.live_on, today)
        order_lines.append(
            OrderLine(
                position=position,
                listing_id=item.id,
                listing=item,
                combo_code=line.combo_code,
                listed_price=pricing.listed_price(item.seller_price),
                seller_price=item.seller_price,
                commission=terms.commission,
                platform_fee=pricing.platform_fee(item.seller_price),
                bonus=terms.bonus,
                trip=ship.trip_of[item.id],
            )
        )
        sell_listing(item, today)
    order = Order(
        code=codes.issue(db, codes.CodeKind.order),
        buyer_id=user.id if user else None,
        status=OrderStatus.pending,
        payment=body.payment,
        delivery_date=body.delivery_date,
        delivery_slot=body.delivery_slot,
        name=body.name.strip(),
        phone=pricing.normalize_phone(body.phone),
        address=body.address.strip(),
        district=body.district,
        note=body.note.strip(),
        subtotal=subtotal,
        delivery_fee=ship.fee,
        delivery_cost=ship.cost,
        trips=[asdict(t) for t in ship.trips],
        total=subtotal + ship.fee,
        lines=order_lines,
    )
    db.add(order)
    for line in lines:
        db.delete(line)
    db.commit()
    return order_out(db, order, actor_of(user))


def claim_guest_orders(db: Session, user: User) -> None:
    """Guest orders placed with the buyer's verified phone join the buyer's account."""
    if user.phone and user.phone_verified:
        guest = and_(Order.buyer_id.is_(None), Order.phone == user.phone)
        db.execute(update(Order).where(guest).values(buyer_id=user.id))
        db.flush()


def own_order(db: Session, user: User, code: str) -> Order:
    claim_guest_orders(db, user)
    order = get_order(db, code)
    if order.buyer_id != user.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng.")
    return order


@router.get("/me/orders")
def my_orders(user: CurrentUser, db: Db) -> list[OrderOut]:
    claim_guest_orders(db, user)
    db.commit()
    query = select(Order).where(Order.buyer_id == user.id).order_by(Order.created_at.desc())
    return [order_out(db, o, actor_of(user)) for o in db.scalars(query)]


@router.post("/me/orders/{code}/cancel")
def cancel_my_order(code: str, user: CurrentUser, db: Db) -> OrderOut:
    order = own_order(db, user, code)
    act(db, order, OrderAction.cancel, actor_of(user))
    db.commit()
    return order_out(db, order, actor_of(user))


@router.get("/admin/orders")
def admin_orders(user: StaffUser, db: Db, status: OrderStatus | None = None) -> OrderList:
    orders = list(db.scalars(select(Order).order_by(Order.created_at.desc())))
    counts = Counter(o.status for o in orders)
    shown = [o for o in orders if status is None or o.status == status]
    return OrderList(
        counts={s: counts.get(s, 0) for s in OrderStatus},
        orders=[order_out(db, o, actor_of(user)) for o in shown],
    )


@router.patch("/admin/orders/{code}")
def admin_patch_order(code: str, body: OrderPatch, user: StaffUser, db: Db) -> OrderOut:
    """Reschedule and assign need Perm.orders; each action checks its own permission in ORDER_FLOW."""
    order = get_order(db, code)
    actor = actor_of(user)
    if body.action == OrderAction.assign:
        raise HTTPException(400, "Gửi courier_id để phân công Giao vận.")
    cancel_reason = (body.cancel_reason or "").strip()
    if body.action == OrderAction.cancel and not cancel_reason:
        raise HTTPException(400, "Nhập lý do hủy đơn.")
    if body.delivery_date is not None or body.delivery_slot is not None:
        if body.delivery_date is not None and body.delivery_date < clock.today():
            raise HTTPException(400, "Chọn ngày giao từ hôm nay trở đi.")
        act(db, order, OrderAction.reschedule, actor)
        order.delivery_date = body.delivery_date or order.delivery_date
        order.delivery_slot = body.delivery_slot or order.delivery_slot
    if body.courier_id is not None:
        act(db, order, OrderAction.assign, actor)
        order.courier_id = get_courier(db, body.courier_id).id
    if body.action is not None:
        act(db, order, body.action, actor)
    if body.action == OrderAction.cancel:
        order.cancel_reason = cancel_reason
    db.commit()
    return order_out(db, order, actor)


CourierListUser = Annotated[User, Depends(require(Perm.orders, Perm.returns))]


@router.get("/admin/couriers")
def list_couriers(user: CourierListUser, db: Db) -> list[Person]:
    """Active Giao vận staff, for "Phân công Giao vận" on orders and return pickups."""
    query = select(User).where(User.role == Role.courier, User.status == UserStatus.active).order_by(User.name)
    return [Person(id=c.id, name=c.name) for c in db.scalars(query)]
