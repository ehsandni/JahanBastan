from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, DateTime, LargeBinary, String, Text, func
from sqlalchemy.orm import Mapped, column_property, mapped_column

from app.db.base import Base


class JobApplication(Base):
    __tablename__ = "job_applications"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(150))
    phone: Mapped[str] = mapped_column(String(16))
    email: Mapped[str | None] = mapped_column(String(254))
    position: Mapped[str] = mapped_column(String(120))
    city: Mapped[str | None] = mapped_column(String(100))
    experience: Mapped[str] = mapped_column(Text)
    resume_pdf: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    answers: Mapped[dict[str, str] | None] = mapped_column(JSON(none_as_null=True))
    photo_data: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    has_photo = column_property(photo_data.is_not(None))
    has_resume = column_property(resume_pdf.is_not(None))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
