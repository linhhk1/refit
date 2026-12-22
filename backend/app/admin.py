"""Staff pages: the summary KPIs, listings and combos, appointments, inspection, payouts and accounts."""

import datetime as dt
import re
from collections import Counter
from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app import clock, codes, pricing
from app.db import Base, Db
from app.items import DISTRICT_NAMES, District, Group, combo_ok
from app.listings import (
    ComboDetail,
    combo_detail,
    combo_live_items,
    get_any_combo,
    get_combo,
    get_listing,
    locked_ids,
    norm_code,
    open_return,
    sale_line,
)
from app.market import (
    LISTING_FLOW,
    PAYOUT_FLOW,
    Appointment,
    AppointmentAction,
    AppointmentStatus,
    Combo,
    ComboItem,
    ComboSource,
    Listing,
    ListingAction,
    ListingStatus,
    Order,
    OrderStatus,
    Payout,
    PayoutAccount,
    PayoutAction,
    PayoutStatus,
    PhotoSlot,
    Return,
    ReturnStatus,
)
from app.orders import Person
from app.pricing import Check, Slot
from app.seller import (
    AppointmentOut,
    PayoutAccountOut,
    PayoutRow,
    SellerListing,
    account_out,
    act_appointment,
    appointment_out,
    check_size,
    get_appointment,
    payout_row,
    record_transfer,
    seller_listing,
)
from app.users import (
    STAFF_ROLES,
    SYSTEM,
    Actor,
    Perm,
    Role,
    StaffUser,
    User,
    UserStatus,
    actor_of,
    end_sessions,
    require,
)
from app.workflow import Table, Transition, apply, available

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _count(db: Session, model: type[Base], *where: ColumnElement[bool]) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*where)) or 0


def late_listings(db: Session, today: date) -> list[Listing]:
    live = db.scalars(select(Listing).where(Listing.status == ListingStatus.live))
    return [li for li in live if li.live_on and pricing.reduced(pricing.listing_day(li.live_on, today))]


# Summary ------------------------------------------------------------------------------------------


class AdminSummary(BaseModel):
    today: date
    orders_pending: int  # Đơn chờ xác nhận
    appointments_new: int  # Lịch hẹn chờ xác nhận
    listings_late: int  # Tin quá 14 ngày
    returns_new: int  # Yêu cầu đổi trả mới
    payouts_due: int
    listings_live: int
    inspection_waiting: int


@router.get("/summary")
def summary(user: StaffUser, db: Db) -> AdminSummary:
    today = clock.today()
    held = db.scalars(select(Payout).where(Payout.status == PayoutStatus.held))
    return AdminSummary(
        today=today,
        orders_pending=_count(db, Order, Order.status == OrderStatus.pending),
        appointments_new=_count(db, Appointment, Appointment.status == AppointmentStatus.new),
        listings_late=len(late_listings(db, today)),
        returns_new=_count(db, Return, Return.status == ReturnStatus.new),
        payouts_due=sum(1 for p in held if p.release_on <= today),
        listings_live=_count(db, Listing, Listing.status == ListingStatus.live),
        inspection_waiting=_count(db, Listing, Listing.status == ListingStatus.submitted),
    )


# Listings and combos ------------------------------------------------------------------------------

ListingsUser = Annotated[User, Depends(require(Perm.listings))]


class AdminListing(SellerListing):
    seller_code: str
    seller_name: str
    district_name: str
    locked: bool  # in a "Chỉ bán cả bộ" set
    trip_fee: int | None  # what ReFit paid Be for the trip the item left on, once sold


def admin_listing(db: Session, listing: Listing, actor: Actor, locked: set[int]) -> AdminListing:
    seller = db.get_one(User, listing.seller_id)
    sale = sale_line(db, listing) if listing.status in (ListingStatus.sold, ListingStatus.returned) else None
    return AdminListing(
        **seller_listing(db, listing, actor).model_dump(),
        seller_code=seller.code,
        seller_name=seller.name,
        district_name=DISTRICT_NAMES[listing.appointment.district],
        locked=listing.id in locked,
        trip_fee=sale[1].trips[sale[0].trip]["fee"] if sale else None,
    )


@router.get("/listings")
def admin_listings(user: StaffUser, db: Db, status: ListingStatus | None = None) -> list[AdminListing]:
    query = select(Listing).order_by(Listing.code)
    if status is not None:
        query = query.where(Listing.status == status)
    locked = locked_ids(db)
    return [admin_listing(db, li, actor_of(user), locked) for li in db.scalars(query)]


class ComboPatch(BaseModel):
    name: str
    listing_codes: list[str]


class ComboIn(ComboPatch):
    group: Group
    image_id: str | None = None


class AdminCombo(ComboDetail):
    active: bool  # False: "Đã tạm gỡ", hidden from buyers


def admin_combo(db: Session, combo: Combo) -> AdminCombo:
    return AdminCombo(**combo_detail(db, combo).model_dump(), active=combo.active)


def check_combo_items(db: Session, group: Group, items: list[Listing]) -> None:
    """What a combo on sale is made of: live single listings that keep the combo rule."""
    if len({i.id for i in items}) != len(items):
        raise HTTPException(400, "Mỗi món chỉ chọn một lần.")
    locked = locked_ids(db)
    for item in items:
        if item.status != ListingStatus.live:
            raise HTTPException(409, f"{item.code} không còn đang bán.")
        if item.id in locked:
            raise HTTPException(409, f"{item.code} chỉ bán cả bộ.")
    if not combo_ok(group, [i.item_type for i in items]):
        raise HTTPException(400, "Combo cần đủ món chính và ít nhất 3 món cùng nhóm.")


def check_refit_combo(combo: Combo) -> None:
    if combo.source == ComboSource.seller_set:
        raise HTTPException(409, "Bộ của người bán chỉ người bán đổi hoặc rút được.")


@router.get("/combos")
def admin_combos(user: StaffUser, db: Db) -> list[AdminCombo]:
    """On sale, off sale or short of an item; a combo with nothing left to sell is history."""
    combos = db.scalars(select(Combo).order_by(Combo.code))
    return [admin_combo(db, c) for c in combos if combo_live_items(c)]


@router.post("/combos", status_code=201)
def create_combo(body: ComboIn, user: ListingsUser, db: Db) -> ComboDetail:
    """ReFit ghép: live single listings that suit each other, under the same combo rule buyers meet."""
    if not body.name.strip():
        raise HTTPException(400, "Nhập tên combo.")
    items = [get_listing(db, code) for code in body.listing_codes]
    check_combo_items(db, body.group, items)
    combo = Combo(
        code=codes.issue_combo(db, body.group),
        group=body.group,
        name=body.name.strip(),
        source=ComboSource.refit,
        image_id=body.image_id,
        created_by=user.id,
        items=[ComboItem(position=i, listing_id=item.id) for i, item in enumerate(items)],
    )
    db.add(combo)
    db.commit()
    return combo_detail(db, combo)


@router.patch("/combos/{code}")
def update_combo(code: str, body: ComboPatch, user: ListingsUser, db: Db) -> AdminCombo:
    """Chỉnh món trong combo. A combo that is off sale stays off until it is reopened."""
    combo = get_any_combo(db, code)
    check_refit_combo(combo)
    if not body.name.strip():
        raise HTTPException(400, "Nhập tên combo.")
    items = [get_listing(db, c) for c in body.listing_codes]
    check_combo_items(db, combo.group, items)
    combo.name = body.name.strip()
    if {i.id for i in items} != {ci.listing_id for ci in combo.items}:
        combo.image_id = None  # the picture shows the old items
    combo.items = [ComboItem(position=i, listing=item) for i, item in enumerate(items)]
    db.commit()
    return admin_combo(db, combo)


@router.post("/combos/{code}/reopen")
def reopen_combo(code: str, user: ListingsUser, db: Db) -> AdminCombo:
    """Mở bán lại: its items may have sold since, so the combo rules are checked again."""
    combo = get_any_combo(db, code)
    check_refit_combo(combo)
    check_combo_items(db, combo.group, [ci.listing for ci in combo.items])
    combo.active = True
    db.commit()
    return admin_combo(db, combo)


@router.delete("/combos/{code}", status_code=204)
def delete_combo(code: str, user: ListingsUser, db: Db) -> None:
    """Tạm gỡ: the items stay on sale singly; past orders keep pointing at the combo."""
    combo = get_combo(db, code)
    check_refit_combo(combo)
    combo.active = False
    db.commit()


# Appointments and inspection ----------------------------------------------------------------------


class AppointmentPatch(BaseModel):
    action: AppointmentAction | None = None
    inspector_id: int | None = None
    date: dt.date | None = None
    slot: Slot | None = None


@router.get("/appointments")
def admin_appointments(user: StaffUser, db: Db, status: AppointmentStatus | None = None) -> list[AppointmentOut]:
    query = select(Appointment).order_by(Appointment.date.desc(), Appointment.code.desc())
    if status is not None:
        query = query.where(Appointment.status == status)
    return [appointment_out(db, a, actor_of(user)) for a in db.scalars(query)]


@router.patch("/appointments/{code}")
def admin_patch_appointment(code: str, body: AppointmentPatch, user: StaffUser, db: Db) -> AppointmentOut:
    appointment = get_appointment(db, code)
    actor = actor_of(user)
    if body.date is not None or body.slot is not None:
        if body.date is not None and body.date < clock.today():
            raise HTTPException(400, "Chọn ngày hẹn từ hôm nay trở đi.")
        act_appointment(db, appointment, AppointmentAction.reschedule, actor)
        appointment.date = body.date or appointment.date
        appointment.slot = body.slot or appointment.slot
    if body.inspector_id is not None:
        inspector = db.get(User, body.inspector_id)
        if inspector is None or inspector.role != Role.inspector:
            raise HTTPException(400, "Chọn một Kiểm định viên.")
        act_appointment(db, appointment, AppointmentAction.assign, actor)
        appointment.inspector_id = inspector.id
    if body.action is not None:
        if body.action == AppointmentAction.finish:
            raise HTTPException(409, "Lịch hẹn tự hoàn tất khi mọi món đã kiểm định.")
        act_appointment(db, appointment, body.action, actor)
    db.commit()
    return appointment_out(db, appointment, actor)


class InspectionBoard(BaseModel):
    criteria: list[str]
    appointments: list[AppointmentOut]  # open visits, then the last 7 days' finished ones
    inspectors: list[Person]
    done_today: int


@router.get("/inspection")
def inspection_board(user: StaffUser, db: Db) -> InspectionBoard:
    today = clock.today()
    since = clock.now() - timedelta(days=7)
    open_visits = select(Appointment).where(
        Appointment.status.in_((AppointmentStatus.new, AppointmentStatus.confirmed))
    )
    recent = select(Appointment).where(Appointment.status == AppointmentStatus.done, Appointment.done_at >= since)
    visits = [
        *db.scalars(open_visits.order_by(Appointment.date)),
        *db.scalars(recent.order_by(Appointment.done_at.desc())),
    ]
    inspected = db.scalars(select(Listing.inspected_at).where(Listing.inspected_at.is_not(None)))
    inspectors = db.scalars(select(User).where(User.role == Role.inspector, User.status == UserStatus.active))
    return InspectionBoard(
        criteria=list(pricing.QC_CRITERIA),
        appointments=[appointment_out(db, a, actor_of(user)) for a in visits],
        inspectors=[Person(id=i.id, name=i.name) for i in inspectors],
        done_today=sum(1 for at in inspected if at and at.astimezone(clock.HANOI).date() == today),
    )


InspectUser = Annotated[User, Depends(require(Perm.inspect))]


class RefitPhotosIn(BaseModel):
    refit_photo_ids: list[str] = Field(default_factory=list)
    refit_photo_slots: list[PhotoSlot] = Field(default_factory=list)  # one per photo; left out, PhotoSlot's order

    @model_validator(mode="after")
    def one_slot_per_photo(self) -> Self:
        if not self.refit_photo_slots:
            self.refit_photo_slots = list(PhotoSlot)[: len(self.refit_photo_ids)]
        if len(self.refit_photo_slots) != len(self.refit_photo_ids):
            raise ValueError("Mỗi ảnh cần một vị trí chụp.")
        return self


class InspectionIn(RefitPhotosIn):
    checklist: list[Check | None]
    defects: list[str] = Field(default_factory=list)
    cleaned: bool = True
    # The inspector's measurements; None keeps what the seller entered.
    length_cm: int | None = None
    width_cm: int | None = None
    height_cm: int | None = None
    weight_kg: float | None = None


class RefuseIn(RefitPhotosIn):
    reason: str
    checklist: list[Check | None] | None = None


def close_visit_if_done(db: Session, appointment: Appointment) -> None:
    waiting = any(li.status == ListingStatus.submitted for li in appointment.listings)
    if not waiting and appointment.status in (AppointmentStatus.new, AppointmentStatus.confirmed):
        act_appointment(db, appointment, AppointmentAction.finish, SYSTEM)


def issue_tem_code(db: Session, listing: Listing) -> str:
    """The item's tem code, issued once: when the sticker is printed or when the result is sent."""
    if listing.code.startswith("RF-"):
        return listing.code
    if listing.tem_code is None:
        listing.tem_code = codes.issue_listing(db, listing.item_type)
    return listing.tem_code


def stamp_inspection(db: Session, listing: Listing, inspector: User) -> None:
    listing.inspector_id = inspector.id
    listing.inspected_at = clock.now()
    listing.code = issue_tem_code(db, listing)


@router.post("/listings/{code}/tem")
def print_tem(code: str, user: InspectUser, db: Db) -> SellerListing:
    """In tem QR before the result is sent; printing again gives the same code."""
    listing = db.scalar(select(Listing).where(Listing.code == norm_code(code)).with_for_update())
    if listing is None:
        raise HTTPException(404, "Không tìm thấy món đồ.")
    actor = actor_of(user)
    apply(LISTING_FLOW, listing.status, ListingAction.inspect, actor)
    issue_tem_code(db, listing)
    db.commit()
    return seller_listing(db, listing, actor)


@router.put("/listings/{code}/inspection")
def save_inspection(code: str, body: InspectionIn, user: InspectUser, db: Db) -> SellerListing:
    """Grade comes from the ten criteria; the seller then sees grade, defects, photos, size and the price breakdown."""
    listing = get_listing(db, code)
    if len(body.checklist) != len(pricing.QC_CRITERIA):
        raise HTTPException(400, f"Bảng kiểm cần đủ {len(pricing.QC_CRITERIA)} tiêu chí.")
    if all(c == Check.na for c in body.checklist):
        raise HTTPException(400, "Cần ít nhất một tiêu chí áp dụng cho món này.")
    grade = pricing.inspection_grade(body.checklist)
    if grade == "refused":
        raise HTTPException(400, "Có tiêu chí Không đạt: từ chối đăng món này.")
    if grade is None:
        raise HTTPException(400, f"Còn {body.checklist.count(None)} tiêu chí chưa chấm.")
    defects = [d.strip() for d in body.defects if d.strip()]
    if Check.defect in body.checklist and not defects:
        raise HTTPException(400, "Ghi rõ lỗi đã ghi nhận cho tiêu chí Có lỗi.")
    if not body.refit_photo_ids:
        raise HTTPException(400, "Chụp ít nhất 1 ảnh sau khi làm sạch.")
    length = body.length_cm if body.length_cm is not None else listing.length_cm
    width = body.width_cm if body.width_cm is not None else listing.width_cm
    height = body.height_cm if body.height_cm is not None else listing.height_cm
    weight = body.weight_kg if body.weight_kg is not None else listing.weight_kg
    check_size(length, width, height, weight)
    listing.status = apply(LISTING_FLOW, listing.status, ListingAction.inspect, actor_of(user))
    listing.length_cm, listing.width_cm, listing.height_cm, listing.weight_kg = length, width, height, weight
    listing.checklist = list(body.checklist)
    listing.grade = grade
    listing.defects = defects
    listing.cleaned = body.cleaned
    listing.refit_photo_ids = body.refit_photo_ids
    listing.refit_photo_slots = body.refit_photo_slots
    stamp_inspection(db, listing, user)
    close_visit_if_done(db, listing.appointment)
    db.commit()
    return seller_listing(db, listing, actor_of(user))


@router.post("/listings/{code}/refuse")
def refuse_listing(code: str, body: RefuseIn, user: InspectUser, db: Db) -> SellerListing:
    """A structural fault ReFit would have to repair: not listed, no fee."""
    listing = get_listing(db, code)
    if not body.reason.strip():
        raise HTTPException(400, "Chọn lý do để báo người bán.")
    listing.status = apply(LISTING_FLOW, listing.status, ListingAction.refuse, actor_of(user))
    listing.refuse_reason = body.reason.strip()
    if body.checklist is not None:
        listing.checklist = list(body.checklist)
    if body.refit_photo_ids:
        listing.refit_photo_ids = body.refit_photo_ids
        listing.refit_photo_slots = body.refit_photo_slots
    listing.inspector_id = user.id
    listing.inspected_at = clock.now()
    close_visit_if_done(db, listing.appointment)
    db.commit()
    return seller_listing(db, listing, actor_of(user))


# Payouts ------------------------------------------------------------------------------------------


class AdminPayout(PayoutRow):
    seller_code: str
    seller_name: str
    blocked_by_return: str | None


def admin_payout(db: Session, payout: Payout, today: date) -> AdminPayout:
    seller = db.get_one(User, payout.seller_id)
    pending = open_return(db, payout.listing)
    return AdminPayout(
        **payout_row(payout, today).model_dump(),
        seller_code=seller.code,
        seller_name=seller.name,
        blocked_by_return=pending.code if pending else None,
    )


@router.get("/payouts")
def admin_payouts(user: StaffUser, db: Db, status: PayoutStatus | None = None) -> list[AdminPayout]:
    query = select(Payout).order_by(Payout.release_on, Payout.code)
    if status is not None:
        query = query.where(Payout.status == status)
    today = clock.today()
    return [admin_payout(db, p, today) for p in db.scalars(query)]


@router.post("/payouts/{code}/pay")
def pay_payout(code: str, user: StaffUser, db: Db) -> AdminPayout:
    """Transfer once the buyer's 7-day window closed with no open return."""
    payout = db.get(Payout, norm_code(code))
    if payout is None:
        raise HTTPException(404, "Không tìm thấy khoản thanh toán.")
    today = clock.today()
    paid = apply(PAYOUT_FLOW, payout.status, PayoutAction.pay, actor_of(user))
    if payout.release_on > today:
        raise HTTPException(409, f"Chờ hết hạn đổi trả: chuyển từ {payout.release_on:%d/%m}.")
    pending = open_return(db, payout.listing)
    if pending is not None:
        raise HTTPException(409, f"Đang xem xét yêu cầu đổi trả {pending.code}.")
    payout.status = paid
    record_transfer(payout, db.get(PayoutAccount, payout.seller_id), clock.now())
    db.commit()
    return admin_payout(db, payout, today)


# Accounts -----------------------------------------------------------------------------------------

AdminUser = Annotated[User, Depends(require(Perm.accounts))]


class AccountAction(StrEnum):
    lock = "lock"
    unlock = "unlock"


ACCOUNT_FLOW: Table[UserStatus, AccountAction] = {
    (UserStatus.active, AccountAction.lock): Transition((UserStatus.locked,), Perm.accounts),
    (UserStatus.pending, AccountAction.lock): Transition((UserStatus.locked,), Perm.accounts),
    (UserStatus.locked, AccountAction.unlock): Transition((UserStatus.active,), Perm.accounts),
}


class BuyerRow(BaseModel):
    id: int
    code: str
    name: str
    phone: str | None
    email: str | None
    district_name: str | None
    orders: int
    returns: int
    created_at: datetime
    status: UserStatus
    actions: list[AccountAction]


class SellerRow(BaseModel):
    id: int
    code: str
    name: str
    phone: str | None
    email: str | None
    district_name: str | None
    listings: int
    live: int
    paid_total: int
    account: PayoutAccountOut | None  # masked: the last 4 digits only
    verified: bool
    created_at: datetime
    status: UserStatus
    actions: list[AccountAction]


class StaffRow(BaseModel):
    id: int
    code: str
    name: str
    email: str | None
    phone: str | None
    role: Role
    districts: list[District] | None  # None covers every district
    status: UserStatus
    actions: list[AccountAction]


class AccountsSummary(BaseModel):
    sellers_unverified: int
    buyers: int
    buyers_locked: int
    staff: int
    staff_invited: int
    new_sellers_7d: int
    new_buyers_7d: int


class Accounts(BaseModel):
    summary: AccountsSummary
    buyers: list[BuyerRow]
    sellers: list[SellerRow]
    staff: list[StaffRow]


def _actions(user: User, actor: Actor) -> list[AccountAction]:
    return [] if user.id == actor.user_id else available(ACCOUNT_FLOW, user.status, actor)


def _district(user: User) -> str | None:
    return DISTRICT_NAMES[user.district] if user.district else None


@router.get("/users")
def list_accounts(user: StaffUser, db: Db) -> Accounts:
    actor = actor_of(user)
    users = list(db.scalars(select(User).order_by(User.code)))
    orders = Counter(db.scalars(select(Order.buyer_id).where(Order.buyer_id.is_not(None))))
    returns = Counter(
        db.scalars(
            select(Order.buyer_id).join(Return, Return.order_code == Order.code).where(Order.buyer_id.is_not(None))
        )
    )
    listings = Counter(db.scalars(select(Listing.seller_id)))
    live = Counter(db.scalars(select(Listing.seller_id).where(Listing.status == ListingStatus.live)))
    paid: Counter[int] = Counter()
    for payout in db.scalars(select(Payout).where(Payout.status == PayoutStatus.paid)):
        paid[payout.seller_id] += payout.amount
    accounts = {a.user_id: a for a in db.scalars(select(PayoutAccount))}
    week_ago = clock.now() - timedelta(days=7)
    buyers = [u for u in users if u.role == Role.buyer]
    sellers = [u for u in users if u.role == Role.seller]
    staff = [u for u in users if u.role in STAFF_ROLES]
    return Accounts(
        summary=AccountsSummary(
            sellers_unverified=sum(1 for u in sellers if not u.verified),
            buyers=len(buyers),
            buyers_locked=sum(1 for u in buyers if u.status == UserStatus.locked),
            staff=len(staff),
            staff_invited=sum(1 for u in staff if u.status == UserStatus.invited),
            new_sellers_7d=sum(1 for u in sellers if u.created_at >= week_ago),
            new_buyers_7d=sum(1 for u in buyers if u.created_at >= week_ago),
        ),
        buyers=[
            BuyerRow(
                id=u.id,
                code=u.code,
                name=u.name,
                phone=u.phone,
                email=u.email,
                district_name=_district(u),
                orders=orders[u.id],
                returns=returns[u.id],
                created_at=u.created_at,
                status=u.status,
                actions=_actions(u, actor),
            )
            for u in buyers
        ],
        sellers=[
            SellerRow(
                id=u.id,
                code=u.code,
                name=u.name,
                phone=u.phone,
                email=u.email,
                district_name=_district(u),
                listings=listings[u.id],
                live=live[u.id],
                paid_total=paid[u.id],
                account=account_out(accounts.get(u.id)),
                verified=u.verified,
                created_at=u.created_at,
                status=u.status,
                actions=_actions(u, actor),
            )
            for u in sellers
        ],
        staff=[_staff_row(u, actor) for u in staff],
    )


def _staff_row(u: User, actor: Actor) -> StaffRow:
    return StaffRow(
        id=u.id,
        code=u.code,
        name=u.name,
        email=u.email,
        phone=u.phone,
        role=u.role,
        districts=u.districts,
        status=u.status,
        actions=_actions(u, actor),
    )


class AccountPatch(BaseModel):
    action: AccountAction | None = None
    verified: bool | None = None
    role: Role | None = None


class AccountOut(BaseModel):
    id: int
    code: str
    name: str
    role: Role
    status: UserStatus
    verified: bool
    actions: list[AccountAction]


@router.patch("/users/{user_id}")
def patch_account(user_id: int, body: AccountPatch, user: AdminUser, db: Db) -> AccountOut:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(404, "Không tìm thấy tài khoản.")
    actor = actor_of(user)
    if target.id == user.id:
        raise HTTPException(409, "Không thể tự thay đổi tài khoản của mình.")
    if body.action is not None:
        target.status = apply(ACCOUNT_FLOW, target.status, body.action, actor)
        if target.status == UserStatus.locked:
            end_sessions(db, target.id)
    if body.verified:
        if target.role != Role.seller:
            raise HTTPException(400, "Chỉ xác minh tài khoản người bán.")
        target.verified = True
    if body.role is not None and body.role != target.role:
        if target.role not in STAFF_ROLES or body.role not in STAFF_ROLES:
            raise HTTPException(400, "Chỉ đổi vai trò giữa các tài khoản nhân viên.")
        admins = _count(db, User, User.role == Role.admin, User.status == UserStatus.active)
        if target.role == Role.admin and admins <= 1:
            raise HTTPException(409, "Cần giữ ít nhất một quản trị viên.")
        target.role = body.role
    db.commit()
    return AccountOut(
        id=target.id,
        code=target.code,
        name=target.name,
        role=target.role,
        status=target.status,
        verified=target.verified,
        actions=_actions(target, actor),
    )


STAFF_EMAIL = re.compile(r"^[^@\s]+@refit\.vn$", re.IGNORECASE)


class InviteIn(BaseModel):
    name: str
    email: str
    role: Role = Role.ops
    districts: list[District] | None = None
    phone: str | None = None


@router.post("/staff", status_code=201)
def invite_staff(body: InviteIn, user: AdminUser, db: Db) -> StaffRow:
    email = body.email.strip().lower()
    if not body.name.strip():
        raise HTTPException(400, "Nhập họ tên.")
    if not STAFF_EMAIL.match(email):
        raise HTTPException(400, "Dùng email đuôi @refit.vn.")
    if body.role not in STAFF_ROLES:
        raise HTTPException(400, "Chọn vai trò nhân viên.")
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "Email này đã có tài khoản.")
    phone = pricing.normalize_phone(body.phone) if body.phone and body.phone.strip() else None
    if phone is not None and not pricing.is_phone(phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    if phone is not None and db.scalar(select(User.id).where(User.phone == phone)):
        raise HTTPException(409, "Số này đã có tài khoản.")
    staff = User(
        code=codes.issue(db, codes.CodeKind.staff),
        name=body.name.strip(),
        email=email,
        phone=phone,
        role=body.role,
        status=UserStatus.invited,
        districts=body.districts,
    )
    db.add(staff)
    db.commit()
    return _staff_row(staff, actor_of(user))
