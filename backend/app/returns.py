"""The 7-day hidden-defect return: filed from the tem page (no account) or the buyer's account, decided by staff."""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock, codes, pricing
from app.db import Db
from app.images import Image
from app.items import DISTRICT_NAMES
from app.listings import ListingCard, get_listing, listing_card, norm_code, open_return, sale_line
from app.market import (
    LISTING_FLOW,
    PAYOUT_FLOW,
    RETURN_FLOW,
    Listing,
    ListingAction,
    ListingStatus,
    Order,
    OrderStatus,
    Payout,
    PayoutAction,
    PayoutStatus,
    RejectReason,
    Resolution,
    Return,
    ReturnAction,
    ReturnIssue,
    ReturnStatus,
)
from app.orders import courier_name, get_courier, own_order
from app.pricing import Slot
from app.users import SYSTEM, Actor, CurrentUser, Perm, StaffUser, User, actor_of
from app.workflow import apply, available

ANSWER_HOURS = 48
MAX_PHOTOS = 3


class ReturnIn(BaseModel):
    issues: list[ReturnIssue]
    description: str
    photo_ids: list[str] = Field(default_factory=list)  # 1-3 photos, or none with a video
    video_id: str | None = None
    not_on_tem_confirmed: bool
    preferred: Resolution = Resolution.refund  # staff still choose the final resolution


class MyReturnIn(ReturnIn):
    listing_code: str


class TemReturnIn(ReturnIn):
    phone: str


class ReturnOut(BaseModel):
    code: str
    status: ReturnStatus
    actions: list[ReturnAction]
    order_code: str
    delivered_on: date | None
    window_day: int | None  # days after delivery the request came in
    listing: ListingCard
    listed_price: int
    issues: list[ReturnIssue]
    description: str
    photo_ids: list[str]
    video_id: str | None
    created_at: datetime
    answer_by: datetime
    decided_at: datetime | None
    completed_at: datetime | None
    preferred: Resolution
    resolution: Resolution | None
    reject_reason: RejectReason | None
    refund_amount: int | None
    courier_id: int | None  # Giao vận picking the item up
    courier_name: str | None
    pickup_date: date | None
    pickup_slot: Slot | None
    pickup_hours: str | None
    note: str  # staff's answer to the buyer
    buyer_name: str | None  # staff only
    phone: str | None  # staff only
    buyer_district_name: str | None


def return_out(db: Session, ret: Return, actor: Actor) -> ReturnOut:
    order = db.get_one(Order, ret.order_code)
    staff = Perm.staff in actor.perms
    line = next(line for line in order.lines if line.listing_id == ret.listing_id)
    return ReturnOut(
        code=ret.code,
        status=ret.status,
        actions=available(RETURN_FLOW, ret.status, actor),
        order_code=order.code,
        delivered_on=order.delivered_on,
        window_day=(ret.created_at.date() - order.delivered_on).days if order.delivered_on else None,
        listing=listing_card(db, ret.listing),
        listed_price=line.listed_price,
        issues=ret.issues,
        description=ret.description,
        photo_ids=ret.photo_ids,
        video_id=ret.video_id,
        created_at=ret.created_at,
        answer_by=ret.created_at + timedelta(hours=ANSWER_HOURS),
        decided_at=ret.decided_at,
        completed_at=ret.completed_at,
        preferred=ret.preferred,
        resolution=ret.resolution,
        reject_reason=ret.reject_reason,
        refund_amount=ret.refund_amount,
        courier_id=ret.courier_id,
        courier_name=courier_name(db, ret.courier_id),
        pickup_date=ret.pickup_date,
        pickup_slot=ret.pickup_slot,
        pickup_hours=pricing.SLOT_HOURS[ret.pickup_slot] if ret.pickup_slot else None,
        note=ret.note,
        buyer_name=order.name if staff else None,
        phone=ret.phone if staff else None,
        buyer_district_name=DISTRICT_NAMES[order.district],
    )


def check_evidence(db: Session, body: ReturnIn) -> None:
    ids = [body.video_id] if body.video_id else body.photo_ids
    if (body.video_id and body.photo_ids) or not 1 <= len(ids) <= MAX_PHOTOS:
        raise HTTPException(400, "Gửi 1–3 ảnh hoặc 1 video cho thấy lỗi.")
    kind = "video/" if body.video_id else "image/"
    stored = db.scalars(select(Image.id).where(Image.id.in_(ids), Image.content_type.startswith(kind)))
    if set(stored) != set(ids):
        raise HTTPException(400, "Không tìm thấy ảnh hoặc video đã tải lên. Hãy tải lại.")


def file_return(db: Session, order: Order, listing: Listing, body: ReturnIn, phone: str, buyer: User | None) -> Return:
    if not body.issues:
        raise HTTPException(400, "Chọn ít nhất một nhóm lỗi.")
    check_evidence(db, body)
    if not body.description.strip():
        raise HTTPException(400, "Mô tả lỗi bạn gặp.")
    if not body.not_on_tem_confirmed:
        raise HTTPException(400, "Lỗi đã ghi trên tem hoặc có trong ảnh không thuộc diện đổi trả.")
    if order.status != OrderStatus.delivered or order.delivered_on is None or listing.status != ListingStatus.sold:
        raise HTTPException(409, "Món này chưa được giao nên chưa thể đổi trả.")
    if not pricing.return_open(order.delivered_on, clock.today()):
        until = pricing.return_until(order.delivered_on)
        raise HTTPException(409, f"Đã hết hạn đổi trả 7 ngày (đến {until:%d/%m}).")
    pending = open_return(db, listing)
    if pending is not None:
        raise HTTPException(409, f"Món này đã có yêu cầu {pending.code} đang xem xét.")
    ret = Return(
        code=codes.issue(db, codes.CodeKind.return_),
        order_code=order.code,
        listing_id=listing.id,
        listing=listing,
        buyer_id=buyer.id if buyer else None,
        phone=phone,
        issues=list(dict.fromkeys(body.issues)),
        description=body.description.strip(),
        photo_ids=body.photo_ids,
        video_id=body.video_id,
        not_on_tem_confirmed=True,
        preferred=body.preferred,
        status=ReturnStatus.new,
    )
    db.add(ret)
    return ret


def refund_for(order: Order, listing_id: int) -> int:
    """The item's listed price plus its share, by listed price, of the fee charged for its own trip."""
    line = next(line for line in order.lines if line.listing_id == listing_id)
    if order.delivery_fee == 0:
        return line.listed_price
    trip_total = sum(other.listed_price for other in order.lines if other.trip == line.trip)
    share = pricing.round_1000(order.trips[line.trip]["fee"] * line.listed_price // trip_total)
    return line.listed_price + share


def accept(db: Session, ret: Return, resolution: Resolution) -> None:
    """The item goes back to its seller, whose payout is cancelled; the buyer gets the money or a swap."""
    order = db.get_one(Order, ret.order_code)
    ret.resolution = resolution
    ret.refund_amount = refund_for(order, ret.listing_id)
    ret.listing.status = apply(LISTING_FLOW, ret.listing.status, ListingAction.mark_returned, SYSTEM)
    payout = db.scalar(select(Payout).where(Payout.listing_id == ret.listing_id))
    if payout is not None and payout.status == PayoutStatus.held:
        payout.status = apply(PAYOUT_FLOW, payout.status, PayoutAction.cancel, SYSTEM)
        payout.cancelled_at = clock.now()


# Routes --------------------------------------------------------------------------------------------

router = APIRouter(prefix="/api", tags=["returns"])


@router.post("/me/orders/{code}/returns", status_code=201)
def my_return(code: str, body: MyReturnIn, user: CurrentUser, db: Db) -> ReturnOut:
    order = own_order(db, user, code)
    listing = get_listing(db, body.listing_code)
    if all(line.listing_id != listing.id for line in order.lines):
        raise HTTPException(404, "Món này không có trong đơn.")
    ret = file_return(db, order, listing, body, order.phone, user)
    db.commit()
    return return_out(db, ret, actor_of(user))


@router.post("/tem/{code}/returns", status_code=201)
def tem_return(code: str, body: TemReturnIn, db: Db) -> ReturnOut:
    """No account needed: the phone on the order proves the buyer."""
    listing = get_listing(db, code)
    sale = sale_line(db, listing)
    if sale is None:
        raise HTTPException(409, "Món này chưa được giao nên chưa thể đổi trả.")
    order = sale[1]
    if pricing.normalize_phone(body.phone) != order.phone:
        raise HTTPException(403, "Số điện thoại không khớp với đơn hàng của món này.")
    ret = file_return(db, order, listing, body, order.phone, None)
    db.commit()
    return return_out(db, ret, actor_of(None))


@router.get("/me/returns")
def my_returns(user: CurrentUser, db: Db) -> list[ReturnOut]:
    query = (
        select(Return)
        .join(Order, Order.code == Return.order_code)
        .where(Order.buyer_id == user.id)
        .order_by(Return.created_at.desc())
    )
    return [return_out(db, r, actor_of(user)) for r in db.scalars(query)]


class ReturnPatch(BaseModel):
    action: ReturnAction
    resolution: Resolution | None = None
    reject_reason: RejectReason | None = None
    # With "accept": who picks the item up, and when.
    courier_id: int | None = None
    pickup_date: date | None = None
    pickup_slot: Slot | None = None
    note: str | None = Field(default=None, max_length=500)  # to the buyer; required with "reject"


class ReturnList(BaseModel):
    counts: dict[ReturnStatus, int]
    returns: list[ReturnOut]


@router.get("/admin/returns")
def admin_returns(user: StaffUser, db: Db, status: ReturnStatus | None = None) -> ReturnList:
    rows = list(db.scalars(select(Return).order_by(Return.created_at.desc())))
    actor = actor_of(user)
    return ReturnList(
        counts={s: sum(1 for r in rows if r.status == s) for s in ReturnStatus},
        returns=[return_out(db, r, actor) for r in rows if status is None or r.status == status],
    )


@router.patch("/admin/returns/{code}")
def admin_patch_return(code: str, body: ReturnPatch, user: StaffUser, db: Db) -> ReturnOut:
    ret = db.get(Return, norm_code(code))
    if ret is None:
        raise HTTPException(404, "Không tìm thấy yêu cầu đổi trả.")
    actor = actor_of(user)
    if body.action == ReturnAction.accept and body.resolution is None:
        raise HTTPException(400, "Chọn hoàn tiền hoặc đổi món.")
    if body.action == ReturnAction.accept:
        if body.courier_id is None or body.pickup_date is None or body.pickup_slot is None:
            raise HTTPException(400, "Phân công Giao vận và khung giờ thu hồi khi chấp nhận đổi trả.")
        if body.pickup_date < clock.today():
            raise HTTPException(400, "Chọn ngày thu hồi từ hôm nay trở đi.")
    note = (body.note or "").strip()
    if body.action == ReturnAction.reject and (body.reject_reason is None or not note):
        raise HTTPException(400, "Chọn lý do từ chối và nhập ghi chú gửi người mua.")
    courier = get_courier(db, body.courier_id) if body.courier_id is not None else None
    ret.status = apply(RETURN_FLOW, ret.status, body.action, actor)
    now = clock.now()
    if body.action == ReturnAction.accept:
        assert body.resolution is not None
        accept(db, ret, body.resolution)
        ret.courier_id = courier.id if courier else None
        ret.pickup_date = body.pickup_date
        ret.pickup_slot = body.pickup_slot
        ret.note = note
        ret.decided_at = now
    elif body.action == ReturnAction.reject:
        ret.reject_reason = body.reject_reason
        ret.note = note
        ret.decided_at = now
    else:
        ret.completed_at = now
    db.commit()
    return return_out(db, ret, actor)
