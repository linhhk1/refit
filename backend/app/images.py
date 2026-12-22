"""Pictures and return videos live in Postgres: seeded ones keep the manifest id, uploads get a random hex id."""

import re
import secrets
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Response, UploadFile
from sqlalchemy import DateTime, LargeBinary, String
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base, Db

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_VIDEO_BYTES = 30 * 1024 * 1024
MP4_BRANDS = {b"isom", b"iso2", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"M4V ", b"MSNV"}


class Image(Base):
    __tablename__ = "images"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(64))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))


def image_type(data: bytes) -> str | None:
    """The picture's type read from its first bytes; the name and type the browser sent are not trusted."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def video_type(data: bytes) -> str | None:
    """MP4 and MOV open with an `ftyp` box naming their brand; HEIC and AVIF pictures do too, under other brands."""
    if data[4:8] != b"ftyp":
        return None
    brand = data[8:12]
    if brand == b"qt  ":
        return "video/quicktime"
    return "video/mp4" if brand in MP4_BRANDS else None


def store(db: Session, content_type: str, data: bytes) -> dict[str, str]:
    image = Image(id=secrets.token_hex(16), content_type=content_type, data=data)
    db.add(image)
    db.commit()
    return {"id": image.id}


router = APIRouter(prefix="/api/images", tags=["images"])


def byte_range(header: str | None, size: int) -> tuple[int, int] | None:
    """The first and last byte of a single `Range: bytes=...`, or None to send the whole file."""
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header or "")
    if match is None or match.group() == "bytes=-":
        return None
    first, last = match.groups()
    if not first:
        start, end = max(size - int(last), 0), size - 1
    else:
        start, end = int(first), min(int(last), size - 1) if last else size - 1
    if start > end:
        raise HTTPException(416, "Khoảng dữ liệu không hợp lệ", headers={"Content-Range": f"bytes */{size}"})
    return start, end


@router.get("/{image_id}")
def read_image(image_id: str, db: Db, range_: Annotated[str | None, Header(alias="Range")] = None) -> Response:
    image = db.get(Image, image_id)
    if image is None:
        raise HTTPException(404, "Không tìm thấy ảnh")
    # An id never changes content: seeded ids are redrawn under the same id only by reseeding a fresh database.
    headers = {"Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes"}
    # Safari plays a video only when the server answers byte ranges.
    span = byte_range(range_, len(image.data))
    if span is None:
        return Response(image.data, media_type=image.content_type, headers=headers)
    start, end = span
    headers["Content-Range"] = f"bytes {start}-{end}/{len(image.data)}"
    return Response(image.data[start : end + 1], status_code=206, media_type=image.content_type, headers=headers)


@router.post("", status_code=201)
def upload_image(file: UploadFile, db: Db) -> dict[str, str]:
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    content_type = image_type(data)
    if content_type is None:
        raise HTTPException(415, "Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Ảnh tối đa 8 MB")
    return store(db, content_type, data)


@router.post("/video", status_code=201)
def upload_video(file: UploadFile, db: Db) -> dict[str, str]:
    data = file.file.read(MAX_VIDEO_BYTES + 1)
    content_type = video_type(data)
    if content_type is None:
        raise HTTPException(415, "Chỉ nhận video MP4 hoặc MOV")
    if len(data) > MAX_VIDEO_BYTES:
        raise HTTPException(413, "Video tối đa 30 MB")
    return store(db, content_type, data)
