"""What buyers see: live listings, combos with their swap options, and the public tem page."""

from datetime import date
from enum import StrEnum

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock, pricing
from app.db import Db
from app.items import COMBO_MIN_ITEMS, DISTRICT_NAMES, GROUP_NAMES, TYPES, District, Group, ItemType, combo_ok
from app.market import (
    Combo,
    ComboItem,
    ComboSource,
    Listing,
    ListingStatus,
    Order,
    OrderLine,
    OrderStatus,
    PhotoSlot,
    Return,
    ReturnStatus,
)
from app.pricing import Check, Grade
from app.users import User

FEE_NOTE = "đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit"
NO_DEFECTS = "Không có lỗi nào được ghi nhận"


def norm_code(code: str) -> str:
    return code.strip().upper().lstrip("#")


def get_listing(db: Session, code: str) -> Listing:
    listing = db.scalar(select(Listing).where(Listing.code == norm_code(code)))
    if listing is None:
        raise HTTPException(404, "Không tìm thấy món đồ.")
    return listing


def get_any_combo(db: Session, code: str) -> Combo:
    """Staff only: also finds a combo that is off sale."""
    combo = db.get(Combo, norm_code(code))
    if combo is None:
        raise HTTPException(404, "Không tìm thấy combo.")
    return combo


def get_combo(db: Session, code: str) -> Combo:
    combo = get_any_combo(db, code)
    if not combo.active:
        raise HTTPException(404, "Không tìm thấy combo.")
    return combo


def seller_district(db: Session, listing: Listing) -> District:
    return listing.appointment.district


def locked_ids(db: Session) -> set[int]:
    """Listings inside an active "Chỉ bán cả bộ" set: never sold singly, never swapped into another combo."""
    query = select(ComboItem.listing_id).join(Combo).where(Combo.active, Combo.whole_set_only)
    return set(db.scalars(query))


def combo_codes_of(db: Session, listing_id: int) -> list[Combo]:
    query = select(Combo).join(ComboItem).where(ComboItem.listing_id == listing_id, Combo.active).order_by(Combo.code)
    return list(db.scalars(query))


# Size ----------------------------------------------------------------------------------------------


def is_bulky(listing: Listing) -> bool:
    return pricing.is_bulky(listing.length_cm, listing.width_cm, listing.height_cm, listing.weight_kg)


def size_text(listing: Listing) -> str:
    """ "120 × 60 × 75 cm · 12,5 kg · Gỗ cao su", without the material part when there is none."""
    weight = f"{round(listing.weight_kg, 2):g}".replace(".", ",")
    parts = [f"{listing.length_cm} × {listing.width_cm} × {listing.height_cm} cm", f"{weight} kg", listing.material]
    return " · ".join(p for p in parts if p)


class Size(BaseModel):
    length_cm: int
    width_cm: int
    height_cm: int
    weight_kg: float
    material: str
    bulky: bool  # over 20 kg or a side over 60 cm: +15.000 ₫ on its trip
    size_material: str  # display string built from the fields above


def size_of(listing: Listing) -> Size:
    return Size(
        length_cm=listing.length_cm,
        width_cm=listing.width_cm,
        height_cm=listing.height_cm,
        weight_kg=listing.weight_kg,
        material=listing.material,
        bulky=is_bulky(listing),
        size_material=size_text(listing),
    )


# Listing views -------------------------------------------------------------------------------------


class CheckRow(BaseModel):
    criterion: str
    result: Check | None


class ListingCard(Size):
    code: str
    item_type: ItemType
    type_name: str
    group: Group
    title: str
    grade: Grade | None
    listed_price: int
    status: ListingStatus
    district: District
    district_name: str
    live_on: date | None
    defects: list[str]
    image_id: str | None
    defect_image_id: str | None  # ReFit's close-up of the recorded defects
    combo_code: str | None  # a ReFit or seller combo this item is part of
    whole_set_only: bool


class ComboRef(BaseModel):
    code: str
    name: str


class ListingDetail(ListingCard):
    description: str
    photo_ids: list[str]
    photo_slots: list[PhotoSlot]  # what each photo shows, in the same order
    checklist: list[CheckRow]
    inspected_on: date | None
    combos: list[ComboRef]
    fee_note: str


def checklist_rows(listing: Listing) -> list[CheckRow]:
    results = listing.checklist or [None] * len(pricing.QC_CRITERIA)
    return [CheckRow(criterion=c, result=r) for c, r in zip(pricing.QC_CRITERIA, results, strict=True)]


def defect_photo(listing: Listing) -> str | None:
    if not listing.defects or PhotoSlot.defect not in listing.refit_photo_slots:
        return None
    return listing.refit_photo_ids[listing.refit_photo_slots.index(PhotoSlot.defect)]


def listing_card(db: Session, listing: Listing, locked: set[int] | None = None) -> ListingCard:
    district = seller_district(db, listing)
    combos = combo_codes_of(db, listing.id)
    is_locked = listing.id in (locked if locked is not None else locked_ids(db))
    photos = listing.refit_photo_ids or listing.photo_ids
    return ListingCard(
        **size_of(listing).model_dump(),
        code=listing.code,
        item_type=listing.item_type,
        type_name=TYPES[listing.item_type].name,
        group=TYPES[listing.item_type].group,
        title=listing.title,
        grade=listing.grade,
        listed_price=pricing.listed_price(listing.seller_price),
        status=listing.status,
        district=district,
        district_name=DISTRICT_NAMES[district],
        live_on=listing.live_on,
        defects=listing.defects,
        image_id=photos[0] if photos else None,
        defect_image_id=defect_photo(listing),
        combo_code=combos[0].code if combos else None,
        whole_set_only=is_locked,
    )


def listing_detail(db: Session, listing: Listing) -> ListingDetail:
    return ListingDetail(
        **listing_card(db, listing).model_dump(),
        description=listing.description,
        photo_ids=listing.refit_photo_ids,
        photo_slots=listing.refit_photo_slots,
        checklist=checklist_rows(listing),
        inspected_on=listing.inspected_at.date() if listing.inspected_at else None,
        combos=[ComboRef(code=c.code, name=c.name) for c in combo_codes_of(db, listing.id)],
        fee_note=FEE_NOTE,
    )


# Combo views ---------------------------------------------------------------------------------------


class SlotState(StrEnum):
    live = "live"
    sold = "sold"  # "Đã bán · chọn món thay"
    unavailable = "unavailable"  # withdrawn or returned


class ComboSlot(BaseModel):
    position: int
    core: bool
    state: SlotState
    listing: ListingCard
    swaps: list[ListingCard]  # live listings of the same type the buyer may pick instead (Đổi món)


class ComboCard(BaseModel):
    code: str
    name: str
    group: Group
    group_name: str
    source: ComboSource
    whole_set_only: bool
    price: int  # the sum of the listed prices of its live items
    item_count: int
    seller_count: int
    districts: list[str]
    grades: list[Grade]
    image_id: str | None
    buyable: bool


class ComboDetail(ComboCard):
    slots: list[ComboSlot]
    core_types: list[ItemType]
    min_items: int
    fee_note: str


def slot_state(listing: Listing) -> SlotState:
    if listing.status == ListingStatus.live:
        return SlotState.live
    return SlotState.sold if listing.status == ListingStatus.sold else SlotState.unavailable


def combo_live_items(combo: Combo) -> list[Listing]:
    return [ci.listing for ci in combo.items if ci.listing.status == ListingStatus.live]


def combo_buyable(combo: Combo) -> bool:
    live = combo_live_items(combo)
    if combo.whole_set_only and len(live) != len(combo.items):
        return False
    return combo.active and combo_ok(combo.group, [item.item_type for item in live])


def combo_card(db: Session, combo: Combo) -> ComboCard:
    items = [ci.listing for ci in combo.items]
    live = combo_live_items(combo)
    shown = live or items
    return ComboCard(
        code=combo.code,
        name=combo.name,
        group=combo.group,
        group_name=GROUP_NAMES[combo.group],
        source=combo.source,
        whole_set_only=combo.whole_set_only,
        price=sum(pricing.listed_price(i.seller_price) for i in shown),
        item_count=len(shown),
        seller_count=len({i.seller_id for i in shown}),
        districts=sorted({DISTRICT_NAMES[seller_district(db, i)] for i in shown}),
        grades=sorted({i.grade for i in shown if i.grade}),
        image_id=combo.image_id,
        buyable=combo_buyable(combo),
    )


def swap_options(db: Session, combo: Combo, listing: Listing, locked: set[int]) -> list[Listing]:
    if combo.whole_set_only:
        return []
    in_combo = {ci.listing_id for ci in combo.items}
    query = (
        select(Listing)
        .where(Listing.status == ListingStatus.live, Listing.item_type == listing.item_type)
        .order_by(Listing.code)
    )
    return [c for c in db.scalars(query) if c.id not in in_combo and c.id not in locked]


def combo_detail(db: Session, combo: Combo) -> ComboDetail:
    locked = locked_ids(db)
    return ComboDetail(
        **combo_card(db, combo).model_dump(),
        slots=[
            ComboSlot(
                position=ci.position,
                core=TYPES[ci.listing.item_type].core,
                state=slot_state(ci.listing),
                listing=listing_card(db, ci.listing, locked),
                swaps=[listing_card(db, s, locked) for s in swap_options(db, combo, ci.listing, locked)],
            )
            for ci in combo.items
        ],
        core_types=sorted(t for t, info in TYPES.items() if info.group == combo.group and info.core),
        min_items=COMBO_MIN_ITEMS,
        fee_note=FEE_NOTE,
    )


# Tem page ------------------------------------------------------------------------------------------


class ReturnWindow(BaseModel):
    order_code: str
    delivered_on: date
    return_until: date
    days_left: int
    open: bool


class TemOut(Size):
    """The public QR page. It never names the seller or shows a street: only the district."""

    code: str
    title: str
    item_type: ItemType
    type_name: str
    grade: Grade | None
    status: ListingStatus
    district_name: str
    inspected_on: date | None
    inspector_name: str | None
    cleaned: bool
    checklist: list[CheckRow]
    defects: list[str]
    photo_ids: list[str]
    photo_slots: list[PhotoSlot]  # what each photo shows, in the same order
    listed_price: int
    return_window: ReturnWindow | None
    open_return_code: str | None


def sale_line(db: Session, listing: Listing) -> tuple[OrderLine, Order] | None:
    """The order line of the listing's current sale (not a cancelled order)."""
    query = (
        select(OrderLine, Order)
        .join(Order, Order.code == OrderLine.order_code)
        .where(OrderLine.listing_id == listing.id, Order.status != OrderStatus.cancelled)
        .order_by(Order.created_at.desc())
    )
    row = db.execute(query).first()
    return (row[0], row[1]) if row else None


def open_return(db: Session, listing: Listing) -> Return | None:
    query = select(Return).where(Return.listing_id == listing.id, Return.status == ReturnStatus.new)
    return db.scalar(query)


def return_window(order: Order, today: date) -> ReturnWindow | None:
    if order.status != OrderStatus.delivered or order.delivered_on is None:
        return None
    return ReturnWindow(
        order_code=order.code,
        delivered_on=order.delivered_on,
        return_until=pricing.return_until(order.delivered_on),
        days_left=pricing.return_days_left(order.delivered_on, today),
        open=pricing.return_open(order.delivered_on, today),
    )


def tem_out(db: Session, listing: Listing) -> TemOut:
    inspector = db.get(User, listing.inspector_id) if listing.inspector_id else None
    sale = sale_line(db, listing)
    pending = open_return(db, listing)
    district = seller_district(db, listing)
    return TemOut(
        **size_of(listing).model_dump(),
        code=listing.code,
        title=listing.title,
        item_type=listing.item_type,
        type_name=TYPES[listing.item_type].name,
        grade=listing.grade,
        status=listing.status,
        district_name=DISTRICT_NAMES[district],
        inspected_on=listing.inspected_at.date() if listing.inspected_at else None,
        inspector_name=inspector.name if inspector else None,
        cleaned=listing.cleaned,
        checklist=checklist_rows(listing),
        defects=listing.defects,
        photo_ids=listing.refit_photo_ids,
        photo_slots=listing.refit_photo_slots,
        listed_price=pricing.listed_price(listing.seller_price),
        return_window=return_window(sale[1], clock.today()) if sale and listing.status == ListingStatus.sold else None,
        open_return_code=pending.code if pending else None,
    )


# Routes --------------------------------------------------------------------------------------------

router = APIRouter(prefix="/api", tags=["listings"])


class ListingSort(StrEnum):
    new = "new"
    price_asc = "price_asc"
    price_desc = "price_desc"


def _newest_first(live_on: date | None) -> int:
    return -(live_on or date.min).toordinal()


@router.get("/listings")
def list_listings(
    db: Db,
    group: Group | None = None,
    item_type: ItemType | None = None,
    grade: Grade | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    district: District | None = None,
    sort: ListingSort = ListingSort.new,
) -> list[ListingCard]:
    """Live listings a buyer can put in the cart on their own: items of a "Chỉ bán cả bộ" set stay out."""
    locked = locked_ids(db)
    rows = db.scalars(select(Listing).where(Listing.status == ListingStatus.live).order_by(Listing.code))
    cards = [listing_card(db, row, locked) for row in rows if row.id not in locked]
    cards = [
        c
        for c in cards
        if (group is None or c.group == group)
        and (item_type is None or c.item_type == item_type)
        and (grade is None or c.grade == grade)
        and (min_price is None or c.listed_price >= min_price)
        and (max_price is None or c.listed_price <= max_price)
        and (district is None or c.district == district)
    ]
    if sort == ListingSort.new:
        cards.sort(key=lambda c: (_newest_first(c.live_on), c.code))
    else:
        cards.sort(key=lambda c: c.listed_price, reverse=sort == ListingSort.price_desc)
    return cards


@router.get("/listings/{code}")
def read_listing(code: str, db: Db) -> ListingDetail:
    """Any listing that went live, sold ones included (they show "Đã bán")."""
    listing = get_listing(db, code)
    if listing.live_on is None:
        raise HTTPException(404, "Không tìm thấy món đồ.")
    return listing_detail(db, listing)


@router.get("/combos")
def list_combos(
    db: Db,
    group: Group | None = None,
    source: ComboSource | None = None,
    budget: int | None = None,
    grade: Grade | None = None,
    district: District | None = None,
) -> list[ComboCard]:
    """Combos a buyer can order now, cheapest first."""
    combos = [c for c in db.scalars(select(Combo).where(Combo.active).order_by(Combo.code)) if combo_buyable(c)]
    cards = []
    for combo in combos:
        live = combo_live_items(combo)
        if district is not None and all(seller_district(db, i) != district for i in live):
            continue
        if grade is not None and any((i.grade or Grade.C) > grade for i in live):
            continue
        card = combo_card(db, combo)
        if (group is None or card.group == group) and (source is None or card.source == source):
            if budget is None or card.price <= budget:
                cards.append(card)
    return cards


@router.get("/combos/{code}")
def read_combo(code: str, db: Db) -> ComboDetail:
    return combo_detail(db, get_combo(db, code))


@router.get("/tem/{code}")
def read_tem(code: str, db: Db) -> TemOut:
    listing = get_listing(db, code)
    if listing.inspected_at is None or listing.status == ListingStatus.refused:
        raise HTTPException(404, "Không tìm thấy tem kiểm định.")
    return tem_out(db, listing)
