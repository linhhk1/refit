"""Pictures live in Postgres: seeded ones keep the manifest id, uploads get a random hex id."""

import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Response, UploadFile
from sqlalchemy import DateTime, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, Db

MAX_UPLOAD_BYTES = 8 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


class Image(Base):
    __tablename__ = "images"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(64))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))


router = APIRouter(prefix="/api/images", tags=["images"])


@router.get("/{image_id}")
def read_image(image_id: str, db: Db) -> Response:
    image = db.get(Image, image_id)
    if image is None:
        raise HTTPException(404, "Không tìm thấy ảnh")
    # An id never changes content: seeded ids are redrawn under the same id only by reseeding a fresh database.
    return Response(image.data, media_type=image.content_type, headers={"Cache-Control": "public, max-age=86400"})


@router.post("", status_code=201)
def upload_image(file: UploadFile, db: Db) -> dict[str, str]:
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF")
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Ảnh tối đa 8 MB")
    image = Image(id=secrets.token_hex(16), content_type=file.content_type, data=data)
    db.add(image)
    db.commit()
    return {"id": image.id}
