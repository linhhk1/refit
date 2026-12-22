"""Users, sessions, sign-in, and the one registry that maps roles to permissions."""

import hashlib
import hmac
import secrets
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, or_, select, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from app import clock, codes
from app.config import settings
from app.db import Base, Db
from app.items import District
from app.pricing import is_email, is_phone, normalize_phone, password_ok

COOKIE = "refit_session"


class Role(StrEnum):
    buyer = "buyer"
    seller = "seller"
    admin = "admin"  # Quản trị
    ops = "ops"  # Vận hành
    inspector = "inspector"  # Kiểm định viên: inspection, cleaning, photos, tem
    courier = "courier"  # Giao vận: pickup from sellers, delivery, return pickups


class Perm(StrEnum):
    staff = "staff"  # read every admin page
    orders = "orders"
    appointments = "appointments"
    inspect = "inspect"
    listings = "listings"  # listings and combos
    returns = "returns"
    delivery = "delivery"  # picking, delivering, delivered and return pickups
    accounts = "accounts"
    partner = "partner"  # the seller pages


ROLE_PERMS: dict[Role, frozenset[Perm]] = {
    Role.buyer: frozenset(),
    Role.seller: frozenset({Perm.partner}),
    Role.admin: frozenset(Perm) - {Perm.partner},
    Role.ops: frozenset({Perm.staff, Perm.orders, Perm.appointments, Perm.listings, Perm.returns}),
    Role.inspector: frozenset({Perm.staff, Perm.inspect}),
    Role.courier: frozenset({Perm.staff, Perm.delivery}),
}
STAFF_ROLES = (Role.admin, Role.ops, Role.inspector, Role.courier)


class UserStatus(StrEnum):
    pending = "pending"  # registered, OTP not verified yet
    invited = "invited"  # staff invited, not activated yet
    active = "active"
    locked = "locked"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(20), unique=True)
    email: Mapped[str | None] = mapped_column(String(200), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(200))
    role: Mapped[Role] = mapped_column(String(16))
    status: Mapped[UserStatus] = mapped_column(String(16))
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    # False after the user types a new number; guest orders join an account only through a verified one.
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    district: Mapped[District | None] = mapped_column(String(16))
    # Staff only: the districts they cover, None for all of them.
    districts: Mapped[list[District] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=clock.now)


class AuthSession(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}${digest.hex()}"


def check_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    salt, digest = stored.split("$")
    candidate = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return hmac.compare_digest(candidate.hex(), digest)


@dataclass(frozen=True)
class Actor:
    """Who is asking: the signed-in user's id and permissions, or the system itself."""

    user_id: int | None
    perms: frozenset[Perm]
    system: bool = False


SYSTEM = Actor(user_id=None, perms=frozenset(), system=True)


def actor_of(user: User | None) -> Actor:
    return Actor(user.id, ROLE_PERMS[user.role]) if user else Actor(None, frozenset())


# Sessions ------------------------------------------------------------------------------------------


def _find_session(request: Request, db: Session) -> AuthSession | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    row = db.scalar(select(AuthSession).where(AuthSession.token == token))
    return row if row and row.expires_at > clock.now() else None


def _set_cookie(response: Response, token: str, persistent: bool = True) -> None:
    max_age = settings.session_days * 86400 if persistent else None
    response.set_cookie(COOKIE, token, max_age=max_age, httponly=True, samesite="lax", path="/")


def get_session(request: Request, response: Response, db: Db) -> AuthSession:
    """The visitor's session, created on first need."""
    row = _find_session(request, db)
    if row is None:
        row = AuthSession(
            token=secrets.token_urlsafe(32), expires_at=clock.now() + timedelta(days=settings.session_days)
        )
        db.add(row)
        db.flush()
        _set_cookie(response, row.token)
    return row


def get_optional_user(request: Request, db: Db) -> User | None:
    row = _find_session(request, db)
    if row is None or row.user_id is None:
        return None
    user = db.get(User, row.user_id)
    return user if user and user.status == UserStatus.active else None


def get_user(user: Annotated[User | None, Depends(get_optional_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Vui lòng đăng nhập.")
    return user


VisitorSession = Annotated[AuthSession, Depends(get_session)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]
CurrentUser = Annotated[User, Depends(get_user)]


def require(*perms: Perm) -> Callable[[User], User]:
    """A dependency that passes only users whose role grants one of `perms`."""

    def check(user: CurrentUser) -> User:
        if ROLE_PERMS[user.role].isdisjoint(perms):
            raise HTTPException(403, "Bạn không có quyền thực hiện thao tác này.")
        return user

    return check


StaffUser = Annotated[User, Depends(require(Perm.staff))]


# Schemas ------------------------------------------------------------------------------------------


class UserOut(BaseModel):
    id: int
    code: str
    name: str
    role: Role
    phone: str | None
    email: str | None
    status: UserStatus
    verified: bool
    district: District | None
    districts: list[District] | None
    created_at: datetime
    permissions: list[Perm]


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        code=user.code,
        name=user.name,
        role=user.role,
        phone=user.phone,
        email=user.email,
        status=user.status,
        verified=user.verified,
        district=user.district,
        districts=user.districts,
        created_at=user.created_at,
        permissions=sorted(ROLE_PERMS[user.role]),
    )


class LoginIn(BaseModel):
    login: str
    password: str
    remember: bool = True


class RegisterIn(BaseModel):
    role: Role
    name: str
    phone: str
    email: str
    password: str
    district: District | None = None
    agree: bool


class PhoneIn(BaseModel):
    phone: str


class OtpIn(BaseModel):
    phone: str
    code: str


class ResetIn(BaseModel):
    login: str


class ResetOut(BaseModel):
    channel: str


# Routes -------------------------------------------------------------------------------------------

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _normalize_login(raw: str) -> str:
    text = raw.strip().lower()
    return text if "@" in text else normalize_phone(text)


def find_by_login(db: Session, login: str) -> User | None:
    key = _normalize_login(login)
    return db.scalar(select(User).where(or_(User.phone == key, User.email == key)))


def sign_in(db: Session, request: Request, response: Response, user: User, remember: bool = True) -> None:
    """Attach the user to the visitor's session under a fresh token, keeping the cart."""
    row = _find_session(request, db)
    if row is None:
        row = AuthSession(token="", expires_at=clock.now())
        db.add(row)
    row.token = secrets.token_urlsafe(32)
    row.user_id = user.id
    row.expires_at = clock.now() + timedelta(days=settings.session_days)
    _set_cookie(response, row.token, remember)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Db) -> UserOut:
    key = _normalize_login(body.login)
    if not key:
        raise HTTPException(400, "Nhập số điện thoại hoặc email.")
    if not (is_phone(key) or is_email(key)):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, hoặc nhập email đúng định dạng.")
    user = find_by_login(db, key)
    if user is None:
        raise HTTPException(404, "Chưa có tài khoản với thông tin này. Hãy đăng ký mới.")
    if not check_password(body.password, user.password_hash):
        raise HTTPException(401, "Mật khẩu chưa đúng.")
    if user.status == UserStatus.locked:
        raise HTTPException(403, "Tài khoản đã bị khóa. Liên hệ ReFit để được hỗ trợ.")
    if user.status != UserStatus.active:
        raise HTTPException(403, "Tài khoản chưa xác minh số điện thoại.")
    sign_in(db, request, response, user, body.remember)
    db.commit()
    return user_out(user)


@router.post("/register", status_code=201)
def register(body: RegisterIn, db: Db) -> PhoneIn:
    phone = normalize_phone(body.phone)
    email = body.email.strip().lower()
    if body.role not in (Role.buyer, Role.seller):
        raise HTTPException(400, "Chỉ đăng ký được tài khoản người mua hoặc người bán.")
    if not body.name.strip():
        raise HTTPException(400, "Vui lòng nhập họ và tên.")
    if not is_phone(phone):
        raise HTTPException(400, "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.")
    if not is_email(email):
        raise HTTPException(400, "Email chưa đúng định dạng.")
    if body.district is None:
        reason = "để ReFit xếp lịch kiểm định" if body.role == Role.seller else "bạn sinh sống tại Hà Nội"
        raise HTTPException(400, f"Chọn quận {reason}.")
    if not password_ok(body.password):
        raise HTTPException(400, "Ít nhất 8 ký tự, có cả chữ và số.")
    if not body.agree:
        raise HTTPException(400, "Cần đồng ý điều khoản để tạo tài khoản.")
    if db.scalar(select(User.id).where(User.phone == phone)):
        raise HTTPException(409, "Số này đã có tài khoản. Hãy đăng nhập.")
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "Email này đã có tài khoản. Hãy đăng nhập.")
    is_buyer = body.role == Role.buyer
    db.add(
        User(
            code=codes.issue(db, codes.CodeKind.buyer if is_buyer else codes.CodeKind.seller),
            name=body.name.strip(),
            phone=phone,
            email=email,
            password_hash=hash_password(body.password),
            role=body.role,
            status=UserStatus.pending,
            district=body.district,
        )
    )
    db.commit()
    return PhoneIn(phone=phone)


@router.post("/otp/verify")
def verify_otp(body: OtpIn, request: Request, response: Response, db: Db) -> UserOut:
    """Demo OTP: any 6 digits verify. Activates a pending account and signs it in."""
    if not (len(body.code) == 6 and body.code.isdigit()):
        raise HTTPException(400, "Mã xác minh gồm 6 chữ số.")
    user = db.scalar(select(User).where(User.phone == normalize_phone(body.phone)))
    if user is None:
        raise HTTPException(404, "Chưa có tài khoản với số điện thoại này.")
    if user.status == UserStatus.locked:
        raise HTTPException(403, "Tài khoản đã bị khóa. Liên hệ ReFit để được hỗ trợ.")
    user.status = UserStatus.active
    user.phone_verified = True
    sign_in(db, request, response, user)
    db.commit()
    return user_out(user)


@router.post("/otp/resend", status_code=204)
def resend_otp(body: PhoneIn, db: Db) -> None:
    if db.scalar(select(User.id).where(User.phone == normalize_phone(body.phone))) is None:
        raise HTTPException(404, "Chưa có tài khoản với số điện thoại này.")


@router.post("/password-reset")
def password_reset(body: ResetIn) -> ResetOut:
    key = _normalize_login(body.login)
    if is_email(key):
        return ResetOut(channel="email")
    if is_phone(key):
        return ResetOut(channel="sms")
    raise HTTPException(400, "Nhập số điện thoại hoặc email để lấy lại mật khẩu.")


@router.post("/logout", status_code=204)
def logout(request: Request, db: Db) -> None:
    row = _find_session(request, db)
    if row is not None:
        row.user_id = None
        db.commit()


@router.get("/me")
def me(user: OptionalUser) -> UserOut | None:
    """The signed-in user, or null for a guest."""
    return user_out(user) if user else None


def end_sessions(db: Session, user_id: int, keep: int | None = None) -> None:
    """Sign a user out everywhere, as when staff lock the account, except on the session `keep`."""
    query = update(AuthSession).where(AuthSession.user_id == user_id)
    if keep is not None:
        query = query.where(AuthSession.id != keep)
    db.execute(query.values(user_id=None))
