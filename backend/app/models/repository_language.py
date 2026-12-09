import uuid

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from .base import Base


class RepositoryLanguage(Base):
    __tablename__ = "repository_languages"
    __table_args__ = (
        UniqueConstraint(
            "analysis_id", "language_name", name="repository_languages_analysis_name_key"
        ),
        CheckConstraint("bytes_count >= 0", name="repository_languages_bytes_check"),
        CheckConstraint(
            "percentage >= 0 and percentage <= 100",
            name="repository_languages_percentage_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    analysis_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("repository_analyses.id", ondelete="CASCADE"), nullable=False
    )
    language_name: Mapped[str] = mapped_column(Text, nullable=False)
    bytes_count: Mapped[int] = mapped_column(Integer, nullable=False)
    percentage: Mapped[float] = mapped_column(Float, nullable=False)
