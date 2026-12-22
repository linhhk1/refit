"""The seller's side: the Sell form, inspection results, accepting the price, the 14-day clock and payouts."""

import re
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock, codes, pricing
from app.db import Db
from app.items import DISTRICT_NAMES, GROUP_NAMES, TYPES, District, Group, ItemType, combo_group
from app.listings import CheckRow, Size, checklist_rows, combo_codes_of, get_listing, norm_code, sale_line, size_of
from app.market import (
    APPOINTMENT_FLOW,
    LISTING_FLOW,
    MIN_SELLER_PRICE,
    SELLER_ACTIONS,
    Appointment,
    AppointmentAction,
    AppointmentStatus,
    BankCode,
    Combo,
    ComboItem,
    ComboSource,
    Listing,
    ListingAction,
    ListingStatus,
    OrderStatus,
    Payout,
    PayoutAccount,
    PayoutStatus,
    PhotoSlot,
)
from app.pricing import Grade, Slot
from app.users import SYSTEM, Actor, CurrentUser, Perm, User, actor_of, check_password, require
from app.workflow import apply, available

MAX_ROWS = 10
MAX_ROW_PHOTOS = 6
MAX_DESCRIPTION = 1000
MAX_MATERIAL = 100
MAX_SIDE_CM = 300
MAX_WEIGHT_KG = 200

SellerUser = Annotated[User, Depends(require(Perm.partner))]


class Stage(StrEnum):
    """Where an item stands on the seller's five steps."""

    inspect = "inspect"  # chờ kiểm định
    fee = "fee"  # chờ bạn đồng ý phí
    live = "live"  # đang bán
    sold = "sold"  # đã bán · chờ hết hạn đổi trả
    paid = "paid"  # đã nhận tiền
    refused = "refused"  # không đạt
    withdrawn = "withdrawn"  # đã rút tin
    returned = "returned"  # trả về do lỗi ẩn, không nhận tiền


class SellerPayout(BaseModel):
    code: str
    status: PayoutStatus
    amount: int
    release_on: date
    paid_at: datetime | None


class SellerListing(Size):
    """The seller sees the whole breakdown: their price, the commission now, the bonus from day 15."""

    code: str
    appointment_code: str
    item_type: ItemType
    type_name: str
    group: Group
    title: str
    description: str
    status: ListingStatus
    stage: Stage
    actions: list[ListingAction]
    grade: Grade | None
    defects: list[str]
    checklist: list[CheckRow]
    refuse_reason: str | None
    photo_ids: list[str]
    refit_photo_ids: list[str]
    refit_photo_slots: list[PhotoSlot]  # what each of refit_photo_ids shows, in the same order
    tem_code: str | None  # the code on the sticker, once issued
    seller_price: int
    commission_pct: int
    base_commission: int  # before the day-15 cut
    commission: int  # what ReFit keeps if it sells today, or kept when it sold
    platform_fee: int  # added to the buyer's price, never taken from the seller
    bonus: int  # the day-15 cut, back to the seller
    listed_price: int
    seller_gets: int  # seller_price - commission
    day: int | None  # x of the 14-day commitment, from the go-live day
    commit_days: int
    reduced: bool
    suggest_cut: bool  # past day 21: ReFit suggests a lower price
    live_on: date | None
    sold_on: date | None
    inspected_on: date | None
    delivered_on: date | None
    return_until: date | None
    whole_set_only: bool
    combo_codes: list[str]
    refit_combo_codes: list[str]  # the ones ReFit built, not the seller's own set
    payout: SellerPayout | None


def stage_of(listing: Listing, payout: Payout | None) -> Stage:
    match listing.status:
        case ListingStatus.submitted:
            return Stage.inspect
        case ListingStatus.inspected:
            return Stage.fee
        case ListingStatus.sold:
            return Stage.paid if payout and payout.status == PayoutStatus.paid else Stage.sold
        case _:
            return Stage(listing.status)


def seller_listing(db: Session, listing: Listing, actor: Actor) -> SellerListing:
    today = clock.today()
    payout = db.scalar(select(Payout).where(Payout.listing_id == listing.id))
    sale = sale_line(db, listing) if listing.status in (ListingStatus.sold, ListingStatus.returned) else None
    base = pricing.commission(listing.seller_price)
    day = pricing.listing_day(listing.live_on, listing.sold_on or today) if listing.live_on else None
    if sale is not None:
        commission, bonus = sale[0].commission, sale[0].bonus
    elif listing.live_on is not None:
        terms = pricing.sale_terms(listing.seller_price, listing.live_on, today)
        commission, bonus = terms.commission, terms.bonus
    else:
        commission, bonus = base, 0
    delivered = sale[1].delivered_on if sale and sale[1].status == OrderStatus.delivered else None
    combos = combo_codes_of(db, listing.id)
    is_owner = listing.seller_id == actor.user_id
    actions = available(LISTING_FLOW, listing.status, actor, is_owner)
    return SellerListing(
        **size_of(listing).model_dump(),
        code=listing.code,
        appointment_code=listing.appointment_code,
        item_type=listing.item_type,
        type_name=TYPES[listing.item_type].name,
        group=TYPES[listing.item_type].group,
        title=listing.title,
        description=listing.description,
        status=listing.status,
        stage=stage_of(listing, payout),
        actions=[a for a in actions if a in SELLER_ACTIONS] if is_owner else actions,
        grade=listing.grade,
        defects=listing.defects,
        checklist=checklist_rows(listing),
        refuse_reason=listing.refuse_reason,
        photo_ids=listing.photo_ids,
        refit_photo_ids=listing.refit_photo_ids,
        refit_photo_slots=listing.refit_photo_slots,
        tem_code=listing.code if listing.code.startswith("RF-") else listing.tem_code,
        seller_price=listing.seller_price,
        commission_pct=pricing.commission_pct(listing.seller_price),
        base_commission=base,
        commission=commission,
        platform_fee=pricing.platform_fee(listing.seller_price),
        bonus=bonus,
        listed_price=pricing.listed_price(listing.seller_price),
        seller_gets=listing.seller_price - commission,
        day=day,
        commit_days=pricing.COMMIT_DAYS,
        reduced=day is not None and pricing.reduced(day),
        suggest_cut=listing.status == ListingStatus.live and day is not None and day > pricing.SUGGEST_CUT_AFTER,
        live_on=listing.live_on,
        sold_on=listing.sold_on,
        inspected_on=listing.inspected_at.date() if listing.inspected_at else None,
        delivered_on=delivered,
        return_until=pricing.return_until(delivered) if delivered else None,
        whole_set_only=listing.whole_set_only,
        combo_codes=[c.code for c in combos],
        refit_combo_codes=[c.code for c in combos if c.source == ComboSource.refit],
        payout=SellerPayout(
            code=payout.code,
            status=payout.status,
            amount=payout.amount,
            release_on=payout.release_on,
            paid_at=payout.paid_at,
        )
        if payout
        else None,
    )


class AppointmentOut(BaseModel):
    code: str
    status: AppointmentStatus
    actions: list[AppointmentAction]
    date: date
    slot: Slot
    slot_hours: str
    address: str
    district: District
    district_name: str
    contact_name: str
    phone: str
    note: str
    seller_code: str
    seller_name: str
    inspector_id: int | None
    inspector_name: str | None
    created_at: datetime
    confirmed_at: datetime | None
    done_at: datetime | None
    cancelled_at: datetime | None
    items: list[SellerListing]


def appointment_out(db: Session, appointment: Appointment, actor: Actor) -> AppointmentOut:
    seller = db.get_one(User, appointment.seller_id)
    inspector = db.get(User, appointment.inspector_id) if appointment.inspector_id else None
    is_owner = appointment.seller_id == actor.user_id
    actions = [
        a for a in available(APPOINTMENT_FLOW, appointment.status, actor, is_owner) if a != AppointmentAction.finish
    ]
    return AppointmentOut(
        code=appointment.code,
        status=appointment.status,
        actions=actions,
        date=appointment.date,
        slot=appointment.slot,
        slot_hours=pricing.SLOT_HOURS[appointment.slot],
        address=appointment.address,
        district=appointment.district,
        district_name=DISTRICT_NAMES[appointment.district],
        contact_name=appointment.contact_name,
        phone=appointment.phone,
        note=appointment.note,
        seller_code=seller.code,
        seller_name=seller.name,
        inspector_id=appointment.inspector_id,
        inspector_name=inspector.name if inspector else None,
        created_at=appointment.created_at,
        confirmed_at=appointment.confirmed_at,
        done_at=appointment.done_at,
        cancelled_at=appointment.cancelled_at,
        items=[seller_listing(db, listing, actor) for listing in appointment.listings],
    )


def get_appointment(db: Session, code: str) -> Appointment:
    appointment = db.get(Appointment, norm_code(code))
    if appointment is None:
        raise HTTPException(404, "Không tìm thấy lịch hẹn.")
    return appointment


def act_appointment(db: Session, appointment: Appointment, action: AppointmentAction, actor: Actor) -> None:
    is_owner = appointment.seller_id == actor.user_id
    appointment.status = apply(APPOINTMENT_FLOW, appointment.status, action, actor, is_owner)
    now = clock.now()
    if action == AppointmentAction.confirm:
        appointment.confirmed_at = now
    elif action == AppointmentAction.finish:
        appointment.done_at = now
    elif action == AppointmentAction.cancel:
        appointment.cancelled_at = now
        for listing in appointment.listings:
            if listing.status == ListingStatus.submitted:
                listing.status = apply(LISTING_FLOW, listing.status, ListingAction.withdraw, SYSTEM)
                listing.withdrawn_at = now


def check_visit(day: date) -> None:
    if day < clock.today():
        raise HTTPException(400, "Chọn ngày hẹn từ hôm nay trở đi.")


def check_price(seller_price: int) -> None:
    if seller_price < MIN_SELLER_PRICE:
        raise HTTPException(400, f"Giá muốn nhận tối thiểu {MIN_SELLER_PRICE:,} ₫.".replace(",", "."))
    if seller_price % 1000:
        raise HTTPException(400, "Giá muốn nhận làm tròn đến nghìn đồng, ví dụ 150.000 ₫.")


def check_size(length_cm: int, width_cm: int, height_cm: int, weight_kg: float) -> None:
    """The seller's numbers and the inspector's corrections meet the same bounds."""
    if not all(1 <= side <= MAX_SIDE_CM for side in (length_cm, width_cm, height_cm)):
        raise HTTPException(400, f"Dài, rộng, cao mỗi cạnh từ 1 đến {MAX_SIDE_CM} cm.")
    if not 0 < weight_kg <= MAX_WEIGHT_KG:
        raise HTTPException(400, f"Cân nặng lớn hơn 0 và tối đa {MAX_WEIGHT_KG} kg.")


def check_row(row: "SellRow") -> None:
    if not row.title.strip():
        raise HTTPException(400, "Nhập tên từng món.")
    if not row.description.strip():
        raise HTTPException(400, "Nhập mô tả từng món.")
    if len(row.description.strip()) > MAX_DESCRIPTION:
        raise HTTPException(400, f"Mô tả mỗi món tối đa {MAX_DESCRIPTION} ký tự.")
    check_price(row.seller_price)
    check_size(row.length_cm, row.width_cm, row.height_cm, row.weight_kg)
    if len(row.material.strip()) > MAX_MATERIAL:
        raise HTTPException(400, f"Chất liệu tối đa {MAX_MATERIAL} ký tự.")
    if not 1 <= len(row.photo_ids) <= MAX_ROW_PHOTOS:
        raise HTTPException(400, f"Gửi 1–{MAX_ROW_PHOTOS} ảnh cho từng món.")


def seller_set(db: Session, listing: Listing) -> list[Listing]:
    """The listings that move together: the whole "Chỉ bán cả bộ" set, or just this one."""
    if not listing.whole_set_only:
        return [listing]
    query = (
        select(Combo)
        .join(ComboItem)
        .where(ComboItem.listing_id == listing.id, Combo.source == ComboSource.seller_set, Combo.whole_set_only)
    )
    combo = db.scalar(query)
    return [ci.listing for ci in combo.items] if combo else [listing]


def act_listing(db: Session, listing: Listing, action: ListingAction, actor: Actor) -> list[Listing]:
    """Apply a seller action to the listing, or to its whole set when it is sold only as a set."""
    group = seller_set(db, listing)
    if action == ListingAction.accept and any(item.status == ListingStatus.submitted for item in group):
        raise HTTPException(409, "Bộ này chỉ bán cả bộ: chờ kiểm định xong mọi món rồi đồng ý phí một lần.")
    targets = [item for item in group if item is listing or item.status == listing.status]
    today = clock.today()
    for item in targets:
        item.status = apply(LISTING_FLOW, item.status, action, actor, item.seller_id == actor.user_id)
        if action == ListingAction.accept:
            item.live_on = today  # day 1; a set shares one clock
        elif action == ListingAction.withdraw:
            item.withdrawn_at = clock.now()
    return targets


# Schemas -------------------------------------------------------------------------------------------


class SellRow(BaseModel):
    item_type: ItemType
    title: str
    description: str
    seller_price: int
    length_cm: int
    width_cm: int
    height_cm: int
    weight_kg: float
    material: str = ""
    photo_ids: list[str] = Field(default_factory=list)  # 1–6 per item


class SellIn(BaseModel):
    rows: list[SellRow]
    whole_set_only: bool = False  # "Chỉ bán cả bộ": only when the rows form a combo
    description: str = ""  # the note for the inspector's visit
    name: str
    phone: str
    address: str
    district: District
    date: date
    slot: Slot


class RepriceIn(BaseModel):
    seller_price: int


class RescheduleIn(BaseModel):
    date: date
    slot: Slot


class PayoutAccountIn(BaseModel):
    bank_code: BankCode
    account_no: str
    holder: str
    password: str


class PayoutAccountOut(BaseModel):
    bank_code: BankCode
    last4: str
    holder: str


class PayoutRow(BaseModel):
    code: str
    status: PayoutStatus
    due: bool  # the window closed: ReFit transfers within 24 h
    listing_code: str
    title: str
    image_id: str | None
    order_code: str
    seller_price: int
    commission: int
    bonus: int
    amount: int  # seller_price - commission
    release_on: date
    created_at: datetime
    paid_at: datetime | None
    cancelled_at: datetime | None
    paid_to: PayoutAccountOut | None
    bank_ref: str | None


class PayoutSummary(BaseModel):
    held_total: int
    held_count: int
    paid_total: int
    paid_count: int
    next_release_on: date | None


class PayoutList(BaseModel):
    summary: PayoutSummary
    account: PayoutAccountOut | None
    payouts: list[PayoutRow]


class PartnerCounts(BaseModel):
    inspect: int
    fee: int
    live: int
    late: int  # live from day 15: the fee already dropped
    sold: int
    paid: int


class PartnerOverview(BaseModel):
    name: str
    code: str
    district_name: str | None
    verified: bool
    since: datetime
    counts: PartnerCounts
    held_total: int
    paid_total: int
    next_appointment: AppointmentOut | None
    account: PayoutAccountOut | None
    listings: list[SellerListing]


def payout_row(payout: Payout, today: date) -> PayoutRow:
    photos = payout.listing.refit_photo_ids or payout.listing.photo_ids
    return PayoutRow(
        code=payout.code,
        status=payout.status,
        due=payout.status == PayoutStatus.held and payout.release_on <= today,
        listing_code=payout.listing.code,
        title=payout.listing.title,
        image_id=photos[0] if photos else None,
        order_code=payout.order_code,
        seller_price=payout.seller_price,
        commission=payout.commission,
        bonus=payout.bonus,
        amount=payout.amount,
        release_on=payout.release_on,
        created_at=payout.created_at,
        paid_at=payout.paid_at,
        cancelled_at=payout.cancelled_at,
        paid_to=PayoutAccountOut(bank_code=payout.paid_bank, last4=payout.paid_last4, holder=payout.paid_holder)
        if payout.paid_bank and payout.paid_last4 and payout.paid_holder
        else None,
        bank_ref=payout.bank_ref,
    )


def record_transfer(payout: Payout, account: PayoutAccount | None, paid_at: datetime) -> None:
    """Stamp a paid payout with the account it went to and the bank's transaction code."""
    payout.paid_at = paid_at
    if account is not None:
        payout.paid_bank = account.bank_code
        payout.paid_last4 = account.account_no[-4:]
        payout.paid_holder = account.holder
        payout.bank_ref = f"{account.bank_code}-{paid_at:%Y%m%d}-{payout.code.removeprefix('PT-')}"


def account_out(account: PayoutAccount | None) -> PayoutAccountOut | None:
    if account is None:
        return None
    return PayoutAccountOut(bank_code=account.bank_code, last4=account.account_no[-4:], holder=account.holder)


def my_listing_rows(db: Session, user: User) -> list[Listing]:
    query = select(Listing).where(Listing.seller_id == user.id).order_by(Listing.created_at.desc(), Listing.code)
    return list(db.scalars(query))


def own_listing(db: Session, user: User, code: str) -> Listing:
    listing = get_listing(db, code)
    if listing.seller_id != user.id:
        raise HTTPException(404, "Không tìm thấy món đồ.")
    return listing


def own_appointment(db: Session, user: User, code: str) -> Appointment:
    appointment = get_appointment(db, code)
    if appointment.seller_id != user.id:
        raise HTTPException(404, "Không tìm thấy lịch hẹn.")
    return appointment


# Routes --------------------------------------------------------------------------------------------

router = APIRouter(prefix="/api", tags=["seller"])


@router.post("/sell", status_code=201)
def sell(body: SellIn, user: SellerUser, db: Db) -> AppointmentOut:
    """One home visit for every row; a valid set becomes a seller combo, locked when "Chỉ bán cả bộ"."""
    if not 1 <= len(body.rows) <= MAX_ROWS:
        raise HTTPException(400, f"Đăng từ 1 đến {MAX_ROWS} món mỗi lịch hẹn.")
    for row in body.rows:
        check_row(row)
    group = combo_group(row.item_type for row in body.rows)
    if body.whole_set_only and group is None:
        raise HTTPException(400, "Chỉ bán cả bộ khi các món tạo thành một combo: đủ món chính và ít nhất 3 món.")
    if not body.name.strip() or not body.address.strip():
        raise HTTPException(400, "Nhập họ tên và địa chỉ để Kiểm định viên tìm đến.")
    if not pricing.is_phone(body.phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    check_visit(body.date)
    appointment = Appointment(
        code=codes.issue(db, codes.CodeKind.appointment),
        seller_id=user.id,
        date=body.date,
        slot=body.slot,
        address=body.address.strip(),
        district=body.district,
        contact_name=body.name.strip(),
        phone=pricing.normalize_phone(body.phone),
        note=body.description.strip(),
        status=AppointmentStatus.new,
    )
    db.add(appointment)
    listings = [
        Listing(
            code=f"{appointment.code}-{i:02d}",
            seller_id=user.id,
            appointment=appointment,
            position=i,
            item_type=row.item_type,
            title=row.title.strip(),
            description=row.description.strip(),
            length_cm=row.length_cm,
            width_cm=row.width_cm,
            height_cm=row.height_cm,
            weight_kg=row.weight_kg,
            material=row.material.strip(),
            seller_price=row.seller_price,
            photo_ids=row.photo_ids,
            whole_set_only=body.whole_set_only,
            status=ListingStatus.submitted,
            defects=[],
            checklist=[],
            refit_photo_ids=[],
        )
        for i, row in enumerate(body.rows, start=1)
    ]
    db.add_all(listings)
    db.flush()
    if group is not None:
        db.add(
            Combo(
                code=codes.issue_combo(db, group),
                group=group,
                name=f"{GROUP_NAMES[group]} nguyên bộ",
                source=ComboSource.seller_set,
                seller_id=user.id,
                whole_set_only=body.whole_set_only,
                created_by=user.id,
                items=[ComboItem(position=i, listing_id=item.id) for i, item in enumerate(listings)],
            )
        )
    db.commit()
    return appointment_out(db, appointment, actor_of(user))


@router.get("/partner/overview")
def partner_overview(user: SellerUser, db: Db) -> PartnerOverview:
    actor = actor_of(user)
    rows = [seller_listing(db, listing, actor) for listing in my_listing_rows(db, user)]
    payouts = list(db.scalars(select(Payout).where(Payout.seller_id == user.id)))
    upcoming = db.scalar(
        select(Appointment)
        .where(
            Appointment.seller_id == user.id,
            Appointment.status.in_((AppointmentStatus.new, AppointmentStatus.confirmed)),
        )
        .order_by(Appointment.date, Appointment.slot)
    )

    def count(stage: Stage) -> int:
        return sum(1 for r in rows if r.stage == stage)

    return PartnerOverview(
        name=user.name,
        code=user.code,
        district_name=DISTRICT_NAMES[user.district] if user.district else None,
        verified=user.verified,
        since=user.created_at,
        counts=PartnerCounts(
            inspect=count(Stage.inspect),
            fee=count(Stage.fee),
            live=count(Stage.live),
            late=sum(1 for r in rows if r.stage == Stage.live and r.reduced),
            sold=count(Stage.sold),
            paid=count(Stage.paid),
        ),
        held_total=sum(p.amount for p in payouts if p.status == PayoutStatus.held),
        paid_total=sum(p.amount for p in payouts if p.status == PayoutStatus.paid),
        next_appointment=appointment_out(db, upcoming, actor) if upcoming else None,
        account=account_out(db.get(PayoutAccount, user.id)),
        listings=rows,
    )


@router.get("/me/listings")
def my_listings(user: SellerUser, db: Db) -> list[SellerListing]:
    actor = actor_of(user)
    return [seller_listing(db, listing, actor) for listing in my_listing_rows(db, user)]


@router.get("/me/listings/{code}")
def my_listing(code: str, user: SellerUser, db: Db) -> SellerListing:
    return seller_listing(db, own_listing(db, user, code), actor_of(user))


@router.post("/me/listings/{code}/accept")
def accept_fee(code: str, user: SellerUser, db: Db) -> list[SellerListing]:
    """The item goes live today: day 1 of 14. A "Chỉ bán cả bộ" set goes live together."""
    actor = actor_of(user)
    changed = act_listing(db, own_listing(db, user, code), ListingAction.accept, actor)
    db.commit()
    return [seller_listing(db, listing, actor) for listing in changed]


@router.post("/me/listings/{code}/reprice")
def reprice(code: str, body: RepriceIn, user: SellerUser, db: Db) -> SellerListing:
    """A new price recomputes the commission and listed price; it does not restart the 14-day clock."""
    listing = own_listing(db, user, code)
    check_price(body.seller_price)
    actor = actor_of(user)
    listing.status = apply(LISTING_FLOW, listing.status, ListingAction.reprice, actor, True)
    listing.seller_price = body.seller_price
    db.commit()
    return seller_listing(db, listing, actor)


@router.post("/me/listings/{code}/withdraw")
def withdraw(code: str, user: SellerUser, db: Db) -> list[SellerListing]:
    """Free at any time before the sale. A "Chỉ bán cả bộ" set leaves together."""
    actor = actor_of(user)
    changed = act_listing(db, own_listing(db, user, code), ListingAction.withdraw, actor)
    db.commit()
    return [seller_listing(db, listing, actor) for listing in changed]


@router.get("/me/appointments")
def my_appointments(user: SellerUser, db: Db) -> list[AppointmentOut]:
    query = select(Appointment).where(Appointment.seller_id == user.id).order_by(Appointment.date.desc())
    return [appointment_out(db, a, actor_of(user)) for a in db.scalars(query)]


@router.get("/me/appointments/{code}")
def my_appointment(code: str, user: SellerUser, db: Db) -> AppointmentOut:
    return appointment_out(db, own_appointment(db, user, code), actor_of(user))


@router.post("/me/appointments/{code}/reschedule")
def reschedule(code: str, body: RescheduleIn, user: SellerUser, db: Db) -> AppointmentOut:
    appointment = own_appointment(db, user, code)
    check_visit(body.date)
    act_appointment(db, appointment, AppointmentAction.reschedule, actor_of(user))
    appointment.date, appointment.slot = body.date, body.slot
    db.commit()
    return appointment_out(db, appointment, actor_of(user))


@router.post("/me/appointments/{code}/cancel")
def cancel_appointment(code: str, user: SellerUser, db: Db) -> AppointmentOut:
    appointment = own_appointment(db, user, code)
    act_appointment(db, appointment, AppointmentAction.cancel, actor_of(user))
    db.commit()
    return appointment_out(db, appointment, actor_of(user))


@router.get("/me/payouts")
def my_payouts(user: SellerUser, db: Db) -> PayoutList:
    today = clock.today()
    payouts = list(db.scalars(select(Payout).where(Payout.seller_id == user.id).order_by(Payout.created_at.desc())))
    held = [p for p in payouts if p.status == PayoutStatus.held]
    paid = [p for p in payouts if p.status == PayoutStatus.paid]
    return PayoutList(
        summary=PayoutSummary(
            held_total=sum(p.amount for p in held),
            held_count=len(held),
            paid_total=sum(p.amount for p in paid),
            paid_count=len(paid),
            next_release_on=min((p.release_on for p in held), default=None),
        ),
        account=account_out(db.get(PayoutAccount, user.id)),
        payouts=[payout_row(p, today) for p in payouts],
    )


@router.get("/me/payout-account")
def my_payout_account(user: CurrentUser, db: Db) -> PayoutAccountOut | None:
    return account_out(db.get(PayoutAccount, user.id))


@router.put("/me/payout-account")
def set_payout_account(body: PayoutAccountIn, user: CurrentUser, db: Db) -> PayoutAccountOut:
    digits = "".join(body.account_no.split())
    if not re.fullmatch(r"[0-9]{6,20}", digits):
        raise HTTPException(400, "Số tài khoản chỉ gồm chữ số và dài từ 6 đến 20 ký tự.")
    if not body.holder.strip():
        raise HTTPException(400, "Nhập tên đúng như trên thẻ.")
    if not check_password(body.password, user.password_hash):
        raise HTTPException(400, "Mật khẩu xác nhận chưa đúng, vui lòng thử lại.")
    account = db.get(PayoutAccount, user.id) or PayoutAccount(user_id=user.id)
    account.bank_code = body.bank_code
    account.account_no = digits
    account.holder = body.holder.strip().upper()
    db.add(account)
    db.commit()
    out = account_out(account)
    assert out is not None
    return out
