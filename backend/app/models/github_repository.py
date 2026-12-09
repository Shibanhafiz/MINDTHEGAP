import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from .base import Base


class GithubRepository(Base):
    __tablename__ = "github_repositories"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "github_repository_id", name="github_repositories_user_repo_key"
        ),
        UniqueConstraint(
            "user_id", "repository_url", name="github_repositories_user_url_key"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    github_owner: Mapped[str] = mapped_column(Text, nullable=False)
    repository_name: Mapped[str] = mapped_column(Text, nullable=False)
    repository_url: Mapped[str] = mapped_column(Text, nullable=False)
    github_repository_id: Mapped[int] = mapped_column(Integer, nullable=False)
    default_branch: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    primary_language: Mapped[str | None] = mapped_column(Text, nullable=True)
    stars_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    forks_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    open_issues_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    repository_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    visibility: Mapped[str] = mapped_column(Text, nullable=False, default="public")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
