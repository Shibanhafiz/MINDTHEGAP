import uuid

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from .base import Base

CONFIDENCE_LEVELS = ("strong", "moderate", "limited")


class RepositoryTechnology(Base):
    __tablename__ = "repository_technologies"
    __table_args__ = (
        UniqueConstraint(
            "analysis_id",
            "technology_name",
            name="repository_technologies_analysis_name_key",
        ),
        CheckConstraint(
            "confidence_level in ('strong', 'moderate', 'limited')",
            name="repository_technologies_confidence_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    analysis_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("repository_analyses.id", ondelete="CASCADE"), nullable=False
    )
    skill_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("skills.id", ondelete="SET NULL"), nullable=True
    )
    technology_name: Mapped[str] = mapped_column(Text, nullable=False)
    detection_source: Mapped[str] = mapped_column(
        String(32), nullable=False
    )
    evidence_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    confidence_level: Mapped[str] = mapped_column(
        String(16), nullable=False
    )
