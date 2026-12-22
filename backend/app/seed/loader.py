"""Load the demo dataset into an empty database, with design dates moved to the seeding day."""

import json
from dataclasses import asdict
from datetime import date, datetime, time, timedelta
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import clock, codes, pricing
from app.account import Address
from app.cart import shipping
from app.images import Image
from app.items import District, Group, ItemType
from app.market import (
    Appointment,
    AppointmentStatus,
    Combo,
    ComboItem,
    ComboSource,
    Listing,
    ListingStatus,
    Order,
    OrderLine,
    OrderStatus,
    PaymentMethod,
    Payout,
    PayoutAccount,
    PayoutStatus,
    PhotoSlot,
    Resolution,
    Return,
    ReturnIssue,
    ReturnStatus,
)
from app.pricing import QC_CRITERIA, Check, Grade, Slot
from app.returns import refund_for
from app.seed import data
from app.seller import record_transfer
from app.users import Role, User, UserStatus, hash_password

SEED_DIR = Path(__file__).parent
MANIFEST = SEED_DIR / "images.json"
PICTURES = SEED_DIR / "images"
SEED_LOCK = 20261213
PHOTO_SLOTS = [PhotoSlot.overview, PhotoSlot.defect]  # the seed's photos: the listing, then its defect
SLOT_START = {Slot.morning: time(8, 30), Slot.afternoon: time(13, 30), Slot.evening: time(18, 30)}


class Shift:
    """Moves design dates so that 13 December 2026 lands on the seeding day."""

    def __init__(self, now: datetime) -> None:
        self.now = now
        self.delta = now.date() - data.DESIGN_TODAY

    def day(self, value: date) -> date:
        return value + self.delta

    def at(self, value: datetime) -> datetime:
        return value.replace(tzinfo=clock.HANOI) + self.delta

    def on(self, value: date, at: time) -> datetime:
        return self.at(datetime.combine(value, at))


def seed_if_empty(db: Session) -> bool:
    """Seed once: a second start, or a second process racing the first, finds users and stops."""
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": SEED_LOCK})
    if db.scalar(select(func.count()).select_from(User)):
        db.rollback()
        return False
    load(db, clock.now())
    db.commit()
    return True


def load(db: Session, now: datetime) -> None:
    shift = Shift(now)
    load_pictures(db)
    users = load_users(db, shift)
    appointments = load_appointments(db, shift, users)
    listings = load_listings(db, shift, users, appointments)
    load_combos(db, shift, users, listings)
    load_orders(db, shift, users, listings)
    load_payouts(db, shift, listings)
    load_returns(db, shift, users, listings)
    db.flush()
    sync_counters(db)


def load_pictures(db: Session) -> None:
    for entry in json.loads(MANIFEST.read_text(encoding="utf-8")):
        path = PICTURES / f"{entry['id']}.webp"
        if path.exists():
            db.add(Image(id=entry["id"], content_type="image/webp", data=path.read_bytes()))


def load_users(db: Session, shift: Shift) -> dict[str, User]:
    users: dict[str, User] = {}
    for row in data.USERS:
        user = User(
            code=row["code"],
            name=row["name"],
            phone=row.get("phone"),
            email=row.get("email"),
            password_hash=hash_password(data.PASSWORD),
            role=Role(row["role"]),
            status=UserStatus(row.get("status", "active")),
            verified=row.get("verified", False),
            district=District(row["district"]) if "district" in row else None,
            districts=row.get("districts"),
            created_at=shift.on(row["created"], time(9)),
        )
        db.add(user)
        users[user.code] = user
    db.flush()
    for owner, bank, account_no, holder in data.PAYOUT_ACCOUNTS:
        db.add(PayoutAccount(user_id=users[owner].id, bank_code=bank, account_no=account_no, holder=holder))
    for owner, name, phone, district, detail, is_default in data.ADDRESSES:
        db.add(
            Address(
                user_id=users[owner].id,
                name=name,
                phone=phone,
                district=District(district),
                detail=detail,
                is_default=is_default,
            )
        )
    return users


def load_appointments(db: Session, shift: Shift, users: dict[str, User]) -> dict[str, Appointment]:
    appointments: dict[str, Appointment] = {}
    for code, seller_code, day, slot, status, inspector in data.APPOINTMENTS:
        seller = users[seller_code]
        assert seller.district is not None and seller.phone is not None
        visit = shift.on(day, SLOT_START[Slot(slot)])
        done = status == "done"
        appointment = Appointment(
            code=code,
            seller_id=seller.id,
            date=shift.day(day),
            slot=Slot(slot),
            address=data.SELLER_ADDRESSES[seller_code],
            district=seller.district,
            contact_name=seller.name,
            phone=seller.phone,
            note=data.APPOINTMENT_NOTE.get(code, ""),
            inspector_id=users[inspector].id if inspector else None,
            status=AppointmentStatus(status),
            created_at=shift.on(day - timedelta(days=2), time(20)),
            confirmed_at=shift.on(day, time(7, 30)) if done else None,
            done_at=visit + timedelta(minutes=40) if done else None,
        )
        db.add(appointment)
        appointments[code] = appointment
    db.flush()
    return appointments


def checklist(grade: Grade, defect_at: int) -> list[Check | None]:
    results: list[Check | None] = [Check.passed] * len(QC_CRITERIA)
    marked = {Grade.A: [], Grade.B: [defect_at], Grade.C: [defect_at, defect_at - 3, defect_at - 2]}[grade]
    for index in marked:
        results[index] = Check.defect
    return results


def details(code: str) -> dict:
    length, width, height, weight, material, description = data.LISTING_DETAILS[code]
    return {
        "length_cm": length,
        "width_cm": width,
        "height_cm": height,
        "weight_kg": weight,
        "material": material,
        "description": description,
    }


def load_listings(
    db: Session, shift: Shift, users: dict[str, User], appointments: dict[str, Appointment]
) -> dict[str, Listing]:
    listings: dict[str, Listing] = {}
    locked = {code for row in data.COMBOS if row[5] for code in row[7]}
    for position, row in enumerate(data.LISTINGS):
        code, appt, item_type, title, grade, price, live_on, status, defects, photos, defect_at = row
        appointment = appointments[appt]
        grade = Grade(grade)
        results = checklist(grade, defect_at)
        assert pricing.inspection_grade(results) == grade, code
        visit = datetime.combine(appointment.date, SLOT_START[appointment.slot]).replace(tzinfo=clock.HANOI)
        listing = Listing(
            code=code,
            seller_id=appointment.seller_id,
            appointment=appointment,
            position=position,
            item_type=ItemType(item_type),
            title=title,
            **details(code),
            seller_price=price,
            grade=grade,
            defects=defects,
            checklist=results,
            cleaned=True,
            photo_ids=[],
            refit_photo_ids=photos,
            refit_photo_slots=PHOTO_SLOTS[: len(photos)],
            whole_set_only=code in locked,
            inspector_id=appointment.inspector_id,
            inspected_at=visit,
            live_on=shift.day(live_on) if live_on else None,
            status=ListingStatus(status),
            created_at=appointment.created_at,
        )
        db.add(listing)
        listings[code] = listing
    for position, (code, appt, item_type, title, price, status, photos, reason) in enumerate(data.UNLISTED, start=100):
        appointment = appointments[appt]
        refused = status == "refused"
        results: list[Check | None] = [Check.fail, *[Check.passed] * (len(QC_CRITERIA) - 1)] if refused else []
        listing = Listing(
            code=code,
            seller_id=appointment.seller_id,
            appointment=appointment,
            position=position,
            item_type=ItemType(item_type),
            title=title,
            **details(code),
            seller_price=price,
            defects=[],
            checklist=results,
            photo_ids=photos,
            refit_photo_ids=photos if refused else [],
            refit_photo_slots=PHOTO_SLOTS[: len(photos)] if refused else [],
            refuse_reason=reason or None,
            inspector_id=appointment.inspector_id if refused else None,
            inspected_at=datetime.combine(appointment.date, SLOT_START[appointment.slot]).replace(tzinfo=clock.HANOI)
            if refused
            else None,
            status=ListingStatus(status),
            created_at=appointment.created_at,
        )
        db.add(listing)
        listings[code] = listing
    db.flush()
    return listings


def load_combos(db: Session, shift: Shift, users: dict[str, User], listings: dict[str, Listing]) -> None:
    for code, group, name, source, seller, whole, image, items in data.COMBOS:
        first = listings[items[0]]
        db.add(
            Combo(
                code=code,
                group=Group(group),
                name=name,
                source=ComboSource(source),
                seller_id=users[seller].id if seller else None,
                whole_set_only=whole,
                image_id=image,
                created_at=first.inspected_at,
                created_by=users[seller].id if seller else users["S-08"].id,
                items=[ComboItem(position=i, listing_id=listings[c].id) for i, c in enumerate(items)],
            )
        )
    db.flush()


def load_orders(db: Session, shift: Shift, users: dict[str, User], listings: dict[str, Listing]) -> None:
    for row in data.ORDERS:
        buyer = users[row["buyer"]]
        created = shift.at(row["created_at"])
        sold_on = created.date()
        district = District(row["district"])
        has_combo = any(combo for _, combo in row["lines"])
        ship = shipping(db, [listings[code] for code, _ in row["lines"]], has_combo, district)
        assert ship.cost is not None and ship.fee is not None
        lines = []
        for position, (code, combo) in enumerate(row["lines"]):
            listing = listings[code]
            assert listing.live_on is not None
            listing.sold_on = sold_on
            terms = pricing.sale_terms(listing.seller_price, listing.live_on, sold_on)
            lines.append(
                OrderLine(
                    position=position,
                    listing_id=listing.id,
                    combo_code=combo,
                    listed_price=pricing.listed_price(listing.seller_price),
                    seller_price=listing.seller_price,
                    commission=terms.commission,
                    platform_fee=pricing.platform_fee(listing.seller_price),
                    bonus=terms.bonus,
                    trip=ship.trip_of[listing.id],
                )
            )
        subtotal = sum(line.listed_price for line in lines)
        status = OrderStatus(row["status"])
        delivered_on = shift.day(row["delivered_on"]) if "delivered_on" in row else None
        payment = PaymentMethod(row["payment"])
        cod_paid = shift.on(delivered_on, time(15)) if delivered_on else None
        assert buyer.phone is not None
        db.add(
            Order(
                code=row["code"],
                buyer_id=buyer.id,
                status=status,
                payment=payment,
                paid_at=created if payment == PaymentMethod.qr else cod_paid,
                delivery_date=shift.day(row["delivery"][0]),
                delivery_slot=Slot(row["delivery"][1]),
                name=buyer.name,
                phone=buyer.phone,
                address=row["address"],
                district=district,
                subtotal=subtotal,
                delivery_fee=ship.fee,
                delivery_cost=ship.cost,
                trips=[asdict(t) for t in ship.trips],
                total=subtotal + ship.fee,
                courier_id=users["S-09"].id if status != OrderStatus.pending else None,
                created_at=created,
                confirmed_at=created + timedelta(minutes=30) if status != OrderStatus.pending else None,
                dispatched_at=shift.on(delivered_on, time(13)) if delivered_on else None,
                delivered_on=delivered_on,
                lines=lines,
            )
        )
    db.flush()


def load_payouts(db: Session, shift: Shift, listings: dict[str, Listing]) -> None:
    for code, listing_code, status, paid_at in data.PAYOUTS:
        listing = listings[listing_code]
        line = db.scalars(select(OrderLine).where(OrderLine.listing_id == listing.id)).one()
        order = db.get_one(Order, line.order_code)
        assert order.delivered_on is not None
        payout = Payout(
            code=code,
            seller_id=listing.seller_id,
            order_code=order.code,
            listing_id=listing.id,
            seller_price=line.seller_price,
            commission=line.commission,
            bonus=line.bonus,
            amount=line.seller_price - line.commission,
            release_on=pricing.payout_on(order.delivered_on),
            status=PayoutStatus(status),
            created_at=shift.on(order.delivered_on, time(16)),
        )
        if paid_at:
            record_transfer(payout, db.get(PayoutAccount, listing.seller_id), shift.at(paid_at))
        db.add(payout)
    db.flush()


def load_returns(db: Session, shift: Shift, users: dict[str, User], listings: dict[str, Listing]) -> None:
    for row in data.RETURNS:
        order = db.get_one(Order, row["order"])
        listing = listings[row["listing"]]
        status = ReturnStatus(row["status"])
        accepted = status in (ReturnStatus.accepted, ReturnStatus.refunded)
        db.add(
            Return(
                code=row["code"],
                order_code=order.code,
                listing_id=listing.id,
                buyer_id=order.buyer_id,
                phone=order.phone,
                issues=[ReturnIssue(i) for i in row["issues"]],
                description=row["description"],
                photo_ids=row["photos"],
                not_on_tem_confirmed=True,
                status=status,
                preferred=Resolution(row["preferred"]),
                resolution=Resolution(row["resolution"]) if "resolution" in row else None,
                refund_amount=refund_for(order, listing.id) if accepted else None,
                courier_id=users["S-09"].id if accepted else None,
                created_at=shift.at(row["created_at"]),
                decided_at=shift.at(row["decided_at"]) if "decided_at" in row else None,
                completed_at=shift.at(row["completed_at"]) if "completed_at" in row else None,
            )
        )
        if accepted:
            payout = db.scalars(select(Payout).where(Payout.listing_id == listing.id)).one()
            payout.cancelled_at = shift.at(row["decided_at"])
    db.flush()


def sync_counters(db: Session) -> None:
    """Record every seeded code so the next issued one follows it."""
    kinds = {
        codes.CodeKind.order: select(Order.code),
        codes.CodeKind.appointment: select(Appointment.code),
        codes.CodeKind.payout: select(Payout.code),
        codes.CodeKind.return_: select(Return.code),
        codes.CodeKind.buyer: select(User.code).where(User.role == Role.buyer),
        codes.CodeKind.seller: select(User.code).where(User.role == Role.seller),
        codes.CodeKind.staff: select(User.code).where(User.role.not_in((Role.buyer, Role.seller))),
    }
    for kind, query in kinds.items():
        for code in db.scalars(query):
            codes.observe(db, kind, code)
    for code in db.scalars(select(Listing.code)):
        codes.observe_listing(db, code)
    codes.observe_listing(db, f"RF-XX-{data.NEXT_LISTING_SERIAL:04d}")
    for code in db.scalars(select(Combo.code)):
        codes.observe_combo(db, code)
