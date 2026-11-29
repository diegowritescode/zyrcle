"""Operator accounts and their sign-in codes (docs/adr/0014)."""

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    String,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base, _now

OPERATOR_ROLES = ("admin", "operator")


class Operator(Base):
    """A person who runs Zyrcle from the console (docs/adr/0014). Signs in with an email code."""

    __tablename__ = "operator"
    __table_args__ = (
        CheckConstraint(
            "role IN (" + ", ".join(f"'{r}'" for r in OPERATOR_ROLES) + ")",
            name="operator_role_valid",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(16))
    active: Mapped[bool] = mapped_column(default=True, server_default=text("true"))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


CODE_AUDIENCES = ("operator", "center", "resident")


class OperatorCode(Base):
    """A sign-in code sent to an operator's email, or to a collection center's staff
    (`audience`, docs/adr/0048). Keyed by the address, not the account, so an address that belongs
    to nobody is limited and answered exactly like one that does."""

    __tablename__ = "operator_code"
    __table_args__ = (
        Index("operator_code_lookup_idx", "audience", "email", "created_at"),
        CheckConstraint(
            "audience IN (" + ", ".join(f"'{a}'" for a in CODE_AUDIENCES) + ")",
            name="operator_code_audience_valid",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    audience: Mapped[str] = mapped_column(
        String(16), default="operator", server_default=text("'operator'")
    )
    email: Mapped[str] = mapped_column(String(254))
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
