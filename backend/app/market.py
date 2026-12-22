"""The marketplace tables and their transition tables.

One `listings` row is one physical item from the Sell form until it is sold or returned. An appointment
groups the listings of one home visit and owns only time, place and inspector. Prices, fees, day counts
and windows are derived in `app.pricing`, never stored, except where a sale freezes them on an order line.
"""

import datetime as dt
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app import clock
from app.db import Base
from app.items import District, Group, ItemType
from app.pricing import Check, Grade, Slot
from app.users import Perm
from app.workflow import Table, Transition

# Appointments --------------------------------------------------------------------------------------


class AppointmentStatus(StrEnum):
    new = "new"  # chờ xác nhận
    confirmed = "confirmed"
    done = "done"  # every item inspected or refused
    cancelled = "cancelled"


class AppointmentAction(StrEnum):
    confirm = "confirm"
    assign = "assign"
    reschedule = "reschedule"
    cancel = "cancel"
    finish = "finish"


_A = AppointmentStatus
APPOINTMENT_FLOW: Table[AppointmentStatus, AppointmentAction] = {
    (_A.new, AppointmentAction.confirm): Transition((_A.confirmed,), Perm.appointments),
    (_A.new, AppointmentAction.assign): Transition((_A.new,), Perm.appointments),
    (_A.confirmed, AppointmentAction.assign): Transition((_A.confirmed,), Perm.appointments),
    (_A.new, AppointmentAction.reschedule): Transition((_A.new,), Perm.appointments, owner=True),
    (_A.confirmed, AppointmentAction.reschedule): Transition((_A.confirmed,), Perm.appointments, owner=True),
    (_A.new, AppointmentAction.cancel): Transition((_A.cancelled,), Perm.appointments, owner=True),
    (_A.confirmed, AppointmentAction.cancel): Transition((_A.cancelled,), Perm.appointments, owner=True),
    # The last item inspected or refused closes the visit.
    (_A.new, AppointmentAction.finish): Transition((_A.done,)),
    (_A.confirmed, AppointmentAction.finish): Transition((_A.done,)),
}


class Appointment(Base):
    __tablename__ = "appointments"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[dt.date] = mapped_column(Date)
    slot: Mapped[Slot] = mapped_column(String(16))
    address: Mapped[str] = mapped_column(String(300))
    district: Mapped[District] = mapped_column(String(16))
    contact_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(String(1000), default="")
    inspector_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    status: Mapped[AppointmentStatus] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    listings: Mapped[list["Listing"]] = relationship(back_populates="appointment", order_by="Listing.position")


# Listings ------------------------------------------------------------------------------------------


class ListingStatus(StrEnum):
    submitted = "submitted"  # waits for the home visit
    inspected = "inspected"  # waits for the seller to accept the price breakdown
    live = "live"  # day 1 is `live_on`
    sold = "sold"  # in an order
    returned = "returned"  # hidden-defect return accepted: back to the seller, never paid
    refused = "refused"  # a criterion failed; no commission
    withdrawn = "withdrawn"


class ListingAction(StrEnum):
    inspect = "inspect"
    refuse = "refuse"
    accept = "accept"
    reprice = "reprice"
    withdraw = "withdraw"
    sell = "sell"
    unsell = "unsell"
    mark_returned = "mark_returned"


_L = ListingStatus
LISTING_FLOW: Table[ListingStatus, ListingAction] = {
    (_L.submitted, ListingAction.inspect): Transition((_L.inspected,), Perm.inspect),
    (_L.inspected, ListingAction.inspect): Transition((_L.inspected,), Perm.inspect),
    (_L.submitted, ListingAction.refuse): Transition((_L.refused,), Perm.inspect),
    (_L.inspected, ListingAction.refuse): Transition((_L.refused,), Perm.inspect),
    (_L.inspected, ListingAction.accept): Transition((_L.live,), owner=True),
    (_L.inspected, ListingAction.reprice): Transition((_L.inspected,), owner=True),
    (_L.live, ListingAction.reprice): Transition((_L.live,), owner=True),
    (_L.submitted, ListingAction.withdraw): Transition((_L.withdrawn,), owner=True),
    (_L.inspected, ListingAction.withdraw): Transition((_L.withdrawn,), owner=True),
    (_L.live, ListingAction.withdraw): Transition((_L.withdrawn,), owner=True),
    (_L.live, ListingAction.sell): Transition((_L.sold,)),
    (_L.sold, ListingAction.unsell): Transition((_L.live,)),
    (_L.sold, ListingAction.mark_returned): Transition((_L.returned,)),
}
SELLER_ACTIONS = (ListingAction.accept, ListingAction.reprice, ListingAction.withdraw)
MIN_SELLER_PRICE = 50_000


class PhotoSlot(StrEnum):
    overview = "overview"  # toàn cảnh
    front = "front"  # mặt trước
    defect = "defect"  # cận lỗi đã ghi
    label = "label"  # nhãn và kích thước


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # A submitted item is "LH-2415-01"; the first inspection gives it its tem code "RF-GT-0280".
    code: Mapped[str] = mapped_column(String(16), unique=True)
    # The tem code issued early, when the inspector prints the sticker before sending the result.
    tem_code: Mapped[str | None] = mapped_column(String(16), unique=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    appointment_code: Mapped[str] = mapped_column(ForeignKey("appointments.code"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    item_type: Mapped[ItemType] = mapped_column(String(2))
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(String(1000), default="")
    # The seller enters size and weight; the inspector may correct them. They decide the bulky surcharge.
    length_cm: Mapped[int] = mapped_column(Integer)
    width_cm: Mapped[int] = mapped_column(Integer)
    height_cm: Mapped[int] = mapped_column(Integer)
    weight_kg: Mapped[float] = mapped_column(Float)
    material: Mapped[str] = mapped_column(String(100), default="")
    seller_price: Mapped[int] = mapped_column(Integer)
    grade: Mapped[Grade | None] = mapped_column(String(1))
    defects: Mapped[list[str]] = mapped_column(JSON, default=list)
    checklist: Mapped[list[Check | None]] = mapped_column(JSON, default=list)
    cleaned: Mapped[bool] = mapped_column(Boolean, default=False)
    refuse_reason: Mapped[str | None] = mapped_column(String(300))
    photo_ids: Mapped[list[str]] = mapped_column(JSON, default=list)  # the seller's
    refit_photo_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    refit_photo_slots: Mapped[list[PhotoSlot]] = mapped_column(JSON, default=list)  # what each ReFit photo shows
    whole_set_only: Mapped[bool] = mapped_column(Boolean, default=False)
    inspector_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    inspected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    live_on: Mapped[date | None] = mapped_column(Date)
    sold_on: Mapped[date | None] = mapped_column(Date)
    withdrawn_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[ListingStatus] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)

    appointment: Mapped[Appointment] = relationship(back_populates="listings")


# Combos --------------------------------------------------------------------------------------------


class ComboSource(StrEnum):
    refit = "refit"  # ReFit ghép from several sellers
    seller_set = "seller_set"  # nguyên bộ từ 1 người bán


class Combo(Base):
    __tablename__ = "combos"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    group: Mapped[Group] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(160))
    source: Mapped[ComboSource] = mapped_column(String(16))
    seller_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    whole_set_only: Mapped[bool] = mapped_column(Boolean, default=False)
    image_id: Mapped[str | None] = mapped_column(String(64))
    active: Mapped[bool] = mapped_column(Boolean, default=True)  # False while staff took it off sale
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))

    items: Mapped[list["ComboItem"]] = relationship(order_by="ComboItem.position", cascade="all, delete-orphan")


class ComboItem(Base):
    __tablename__ = "combo_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    combo_code: Mapped[str] = mapped_column(ForeignKey("combos.code"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"), index=True)

    listing: Mapped[Listing] = relationship()


# Cart ----------------------------------------------------------------------------------------------


class LineKind(StrEnum):
    listing = "listing"
    combo = "combo"


class CartLine(Base):
    __tablename__ = "cart_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"), index=True)
    kind: Mapped[LineKind] = mapped_column(String(8))
    listing_id: Mapped[int | None] = mapped_column(ForeignKey("listings.id"))
    combo_code: Mapped[str | None] = mapped_column(ForeignKey("combos.code"))
    # A combo line's listing ids after the buyer's Đổi món / Bỏ món.
    chosen: Mapped[list[int]] = mapped_column(JSON, default=list)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)

    listing: Mapped[Listing | None] = relationship()
    combo: Mapped[Combo | None] = relationship()


# Orders --------------------------------------------------------------------------------------------


class OrderStatus(StrEnum):
    pending = "pending"  # chờ xác nhận
    picking = "picking"  # đang lấy hàng từ người bán
    delivering = "delivering"
    delivered = "delivered"  # the 7-day return window runs
    cancelled = "cancelled"


class OrderAction(StrEnum):
    confirm = "confirm"
    assign = "assign"  # pick or change the courier, any time before delivery
    dispatch = "dispatch"
    deliver = "deliver"
    cancel = "cancel"
    reschedule = "reschedule"


_O = OrderStatus
ORDER_FLOW: Table[OrderStatus, OrderAction] = {
    (_O.pending, OrderAction.confirm): Transition((_O.picking,), Perm.orders),
    (_O.pending, OrderAction.cancel): Transition((_O.cancelled,), Perm.orders, owner=True),
    (_O.picking, OrderAction.cancel): Transition((_O.cancelled,), Perm.orders),
    (_O.pending, OrderAction.reschedule): Transition((_O.pending,), Perm.orders),
    (_O.picking, OrderAction.reschedule): Transition((_O.picking,), Perm.orders),
    (_O.pending, OrderAction.assign): Transition((_O.pending,), Perm.orders),
    (_O.picking, OrderAction.assign): Transition((_O.picking,), Perm.orders),
    (_O.delivering, OrderAction.assign): Transition((_O.delivering,), Perm.orders),
    (_O.picking, OrderAction.dispatch): Transition((_O.delivering,), Perm.delivery),
    (_O.delivering, OrderAction.deliver): Transition((_O.delivered,), Perm.delivery),
}


class PaymentMethod(StrEnum):
    qr = "qr"
    cod = "cod"


class Order(Base):
    __tablename__ = "orders"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    buyer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[OrderStatus] = mapped_column(String(16))
    payment: Mapped[PaymentMethod] = mapped_column(String(8))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivery_date: Mapped[date] = mapped_column(Date)
    delivery_slot: Mapped[Slot] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    address: Mapped[str] = mapped_column(String(300))
    district: Mapped[District] = mapped_column(String(16))
    note: Mapped[str] = mapped_column(String(300), default="")
    subtotal: Mapped[int] = mapped_column(Integer)
    delivery_fee: Mapped[int] = mapped_column(Integer)  # what the buyer was charged: 0 when free
    delivery_cost: Mapped[int] = mapped_column(Integer)  # what ReFit pays Be: the sum of the trip fees
    # One {seller_district, km, bulky_count, fee} per Be trip, in the order OrderLine.trip points at.
    trips: Mapped[list[dict]] = mapped_column(JSON, default=list)
    total: Mapped[int] = mapped_column(Integer)
    courier_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_on: Mapped[date | None] = mapped_column(Date)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancel_reason: Mapped[str | None] = mapped_column(String(300))  # staff's reason; None when the buyer cancelled

    lines: Mapped[list["OrderLine"]] = relationship(order_by="OrderLine.position", cascade="all, delete-orphan")


class OrderLine(Base):
    """One listing as sold: prices and the day-15 commission frozen at the order date."""

    __tablename__ = "order_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_code: Mapped[str] = mapped_column(ForeignKey("orders.code"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"), index=True)
    combo_code: Mapped[str | None] = mapped_column(ForeignKey("combos.code"))
    listed_price: Mapped[int] = mapped_column(Integer)
    seller_price: Mapped[int] = mapped_column(Integer)
    commission: Mapped[int] = mapped_column(Integer)  # charged, after any day-15 cut
    platform_fee: Mapped[int] = mapped_column(Integer)
    bonus: Mapped[int] = mapped_column(Integer)
    trip: Mapped[int] = mapped_column(Integer)  # index into Order.trips

    listing: Mapped[Listing] = relationship()


# Payouts -------------------------------------------------------------------------------------------


class PayoutStatus(StrEnum):
    held = "held"  # chờ hết 7 ngày
    paid = "paid"  # đã chuyển
    cancelled = "cancelled"  # hủy do đổi trả


class PayoutAction(StrEnum):
    pay = "pay"
    cancel = "cancel"


PAYOUT_FLOW: Table[PayoutStatus, PayoutAction] = {
    (PayoutStatus.held, PayoutAction.pay): Transition((PayoutStatus.paid,), Perm.orders),
    (PayoutStatus.held, PayoutAction.cancel): Transition((PayoutStatus.cancelled,)),
}


class BankCode(StrEnum):
    VCB = "VCB"
    TCB = "TCB"
    MB = "MB"
    BIDV = "BIDV"
    AGR = "AGR"
    CTG = "CTG"  # VietinBank


class Payout(Base):
    """What one sold listing pays its seller, created when the order is delivered."""

    __tablename__ = "payouts"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    order_code: Mapped[str] = mapped_column(ForeignKey("orders.code"))
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"), unique=True)
    seller_price: Mapped[int] = mapped_column(Integer)
    commission: Mapped[int] = mapped_column(Integer)
    bonus: Mapped[int] = mapped_column(Integer)
    amount: Mapped[int] = mapped_column(Integer)  # seller_price - commission
    release_on: Mapped[date] = mapped_column(Date)
    status: Mapped[PayoutStatus] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Where the money went, copied when it is paid so a later account change leaves the record alone.
    paid_bank: Mapped[BankCode | None] = mapped_column(String(8))
    paid_last4: Mapped[str | None] = mapped_column(String(4))
    paid_holder: Mapped[str | None] = mapped_column(String(120))
    bank_ref: Mapped[str | None] = mapped_column(String(40))

    listing: Mapped[Listing] = relationship()


class PayoutAccount(Base):
    __tablename__ = "payout_accounts"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    bank_code: Mapped[BankCode] = mapped_column(String(8))
    account_no: Mapped[str] = mapped_column(String(20))
    holder: Mapped[str] = mapped_column(String(120))


# Returns -------------------------------------------------------------------------------------------


class ReturnIssue(StrEnum):
    khung_nut = "khung_nut"  # khung nứt, gãy
    moi_mot = "moi_mot"
    oc_long = "oc_long"  # ốc long không siết lại được
    chan_gap = "chan_gap"  # bàn gấp không khóa được chân
    den_dien = "den_dien"  # đèn không sáng
    ngan_keo = "ngan_keo"  # ngăn kéo kẹt ray
    khac = "khac"


class ReturnStatus(StrEnum):
    new = "new"  # đang xem xét
    accepted = "accepted"  # chấp nhận, chờ Giao vận lấy về
    refunded = "refunded"  # đã lấy về, đã hoàn tiền hoặc đổi món
    rejected = "rejected"


class ReturnAction(StrEnum):
    accept = "accept"
    reject = "reject"
    complete = "complete"


RETURN_FLOW: Table[ReturnStatus, ReturnAction] = {
    (ReturnStatus.new, ReturnAction.accept): Transition((ReturnStatus.accepted,), Perm.returns),
    (ReturnStatus.new, ReturnAction.reject): Transition((ReturnStatus.rejected,), Perm.returns),
    (ReturnStatus.accepted, ReturnAction.complete): Transition((ReturnStatus.refunded,), Perm.delivery),
}


class Resolution(StrEnum):
    refund = "refund"
    swap = "swap"


class RejectReason(StrEnum):
    on_tem = "on_tem"  # the defect is on the tem or in the photos
    over_7_days = "over_7_days"
    not_hidden = "not_hidden"  # damage after delivery, normal wear, a change of mind


class Return(Base):
    __tablename__ = "returns"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    order_code: Mapped[str] = mapped_column(ForeignKey("orders.code"), index=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"), index=True)
    buyer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))  # None when filed from the tem page
    phone: Mapped[str] = mapped_column(String(20))
    issues: Mapped[list[ReturnIssue]] = mapped_column(JSON)
    description: Mapped[str] = mapped_column(String(1000))
    # The buyer's proof: 1-3 photos, or one video and no photos.
    photo_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    video_id: Mapped[str | None] = mapped_column(String(64))
    not_on_tem_confirmed: Mapped[bool] = mapped_column(Boolean)
    status: Mapped[ReturnStatus] = mapped_column(String(16))
    preferred: Mapped[Resolution] = mapped_column(String(8), default=Resolution.refund)  # the buyer's wish
    resolution: Mapped[Resolution | None] = mapped_column(String(8))  # staff's decision
    reject_reason: Mapped[RejectReason | None] = mapped_column(String(16))
    refund_amount: Mapped[int | None] = mapped_column(Integer)
    courier_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))  # Giao vận picking the item up
    pickup_date: Mapped[date | None] = mapped_column(Date)
    pickup_slot: Mapped[Slot | None] = mapped_column(String(16))
    note: Mapped[str] = mapped_column(String(500), default="")  # staff's answer to the buyer
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    listing: Mapped[Listing] = relationship()
