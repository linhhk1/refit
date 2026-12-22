"""The signed-in user's own record: contact details, password and the delivery address book."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, select, text, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from app import clock
from app.db import Base, Db
from app.items import DISTRICT_NAMES, District
from app.orders import claim_guest_orders
from app.pricing import is_email, is_phone, normalize_phone, password_ok
from app.users import CurrentUser, User, UserOut, VisitorSession, check_password, end_sessions, hash_password, user_out

Name = Annotated[str, Field(max_length=120)]


class Address(Base):
    __tablename__ = "addresses"
    __table_args__ = (
        Index("one_default_address", "user_id", unique=True, postgresql_where=text("is_default")),
        Index("ix_addresses_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    district: Mapped[District] = mapped_column(String(16))
    detail: Mapped[str] = mapped_column(String(300))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)


class ProfileIn(BaseModel):
    name: Name
    phone: str
    email: Annotated[str, Field(max_length=200)] | None = None


class PasswordIn(BaseModel):
    current: str
    new: str


class AddressIn(BaseModel):
    name: Name
    phone: str
    district: District
    detail: Annotated[str, Field(max_length=300)]


class AddressOut(BaseModel):
    id: int
    name: str
    phone: str
    district: District
    district_name: str
    detail: str
    is_default: bool


router = APIRouter(prefix="/api/me", tags=["account"])


@router.put("/profile")
def update_profile(body: ProfileIn, user: CurrentUser, db: Db) -> UserOut:
    name = body.name.strip()
    phone = normalize_phone(body.phone)
    email = (body.email or "").strip().lower() or None
    if not name:
        raise HTTPException(400, "Vui lòng nhập họ và tên.")
    if not is_phone(phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    if email is not None and not is_email(email):
        raise HTTPException(400, "Email chưa đúng định dạng.")
    if db.scalar(select(User.id).where(User.phone == phone, User.id != user.id)):
        raise HTTPException(409, "Số điện thoại này đã dùng cho tài khoản khác.")
    if email is not None and db.scalar(select(User.id).where(User.email == email, User.id != user.id)):
        raise HTTPException(409, "Email này đã dùng cho tài khoản khác.")
    if phone != user.phone:
        claim_guest_orders(db, user)
        user.phone = phone
        user.phone_verified = False
    user.name = name
    user.email = email
    db.commit()
    return user_out(user)


@router.post("/password", status_code=204)
def change_password(body: PasswordIn, user: CurrentUser, session: VisitorSession, db: Db) -> None:
    """Sets the new password and signs the user out on every other device."""
    if not check_password(body.current, user.password_hash):
        raise HTTPException(403, "Mật khẩu hiện tại chưa chính xác.")
    if not password_ok(body.new):
        raise HTTPException(400, "Ít nhất 8 ký tự, có cả chữ và số.")
    user.password_hash = hash_password(body.new)
    end_sessions(db, user.id, keep=session.id)
    db.commit()


# Address book --------------------------------------------------------------------------------------


def address_book(db: Session, user: User) -> list[AddressOut]:
    """The default address first, then the newest."""
    query = select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.id.desc())
    return [
        AddressOut(
            id=a.id,
            name=a.name,
            phone=a.phone,
            district=a.district,
            district_name=DISTRICT_NAMES[a.district],
            detail=a.detail,
            is_default=a.is_default,
        )
        for a in db.scalars(query)
    ]


def own_address(db: Session, user: User, address_id: int) -> Address:
    address = db.get(Address, address_id)
    if address is None or address.user_id != user.id:
        raise HTTPException(404, "Không tìm thấy địa chỉ.")
    return address


@router.get("/addresses")
def my_addresses(user: CurrentUser, db: Db) -> list[AddressOut]:
    return address_book(db, user)


@router.post("/addresses", status_code=201)
def add_address(body: AddressIn, user: CurrentUser, db: Db) -> list[AddressOut]:
    """The first address becomes the default."""
    phone = normalize_phone(body.phone)
    if not body.name.strip() or not body.detail.strip():
        raise HTTPException(400, "Vui lòng nhập đủ thông tin địa chỉ nhận hàng.")
    if not is_phone(phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    db.refresh(user, with_for_update=True)
    has_default = db.scalar(select(Address.id).where(Address.user_id == user.id, Address.is_default))
    db.add(
        Address(
            user_id=user.id,
            name=body.name.strip(),
            phone=phone,
            district=body.district,
            detail=body.detail.strip(),
            is_default=has_default is None,
        )
    )
    db.commit()
    return address_book(db, user)


@router.post("/addresses/{address_id}/default")
def set_default_address(address_id: int, user: CurrentUser, db: Db) -> list[AddressOut]:
    db.refresh(user, with_for_update=True)
    address = own_address(db, user, address_id)
    db.execute(update(Address).where(Address.user_id == user.id, Address.is_default).values(is_default=False))
    address.is_default = True
    db.commit()
    return address_book(db, user)


@router.delete("/addresses/{address_id}")
def delete_address(address_id: int, user: CurrentUser, db: Db) -> list[AddressOut]:
    db.refresh(user, with_for_update=True)
    address = own_address(db, user, address_id)
    if address.is_default:
        raise HTTPException(409, "Đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ này.")
    db.delete(address)
    db.commit()
    return address_book(db, user)
