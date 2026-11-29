"""Collection centers, the reference price each pays per material (docs/adr/0037), and the center
staff who register their purchases in the portal (docs/adr/0048)."""

import uuid
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base, _now

PRICE_SOURCES = ("manual", "sales")
PURCHASE_STATUSES = ("draft", "accepted", "rejected")


class CollectionCenter(Base):
    """A buyer of sealed bags. Sites sell to one; each sale names the one that bought."""

    __tablename__ = "collection_center"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    tax_id: Mapped[str | None] = mapped_column(String(32))  # NIT
    address: Mapped[str | None] = mapped_column(String(300))
    contact: Mapped[str | None] = mapped_column(String(200))
    active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = _now()


class CenterPrice(Base):
    """What a center pays per kilogram of a material, used to size advances at the sites that sell
    to it. `sales` when the operator accepted the median of its recent sales."""

    __tablename__ = "center_price"
    __table_args__ = (
        CheckConstraint("cop_per_kg >= 0", name="center_price_cop_per_kg_check"),
        CheckConstraint(
            "source IN (" + ", ".join(f"'{s}'" for s in PRICE_SOURCES) + ")",
            name="center_price_source_valid",
        ),
    )
    center_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("collection_center.id"), primary_key=True
    )
    material: Mapped[str] = mapped_column(String(32), primary_key=True)
    cop_per_kg: Mapped[int] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(16))
    updated_by: Mapped[str] = mapped_column(String(254))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class CenterUser(Base):
    """A person at a collection center who registers its purchases in the portal (docs/adr/0048).
    Signs in with an email code, like operators; sees only their own center."""

    __tablename__ = "center_user"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    center_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("collection_center.id"), index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    added_by: Mapped[str] = mapped_column(String(254))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


class CenterPurchase(Base):
    """A purchase a center registered (docs/adr/0048): a draft until an operator accepts it, which
    records the sale, or rejects it with a reason. Its lines are the center's own numbers: the bag
    code, the weight on its scale in grams and the pesos it paid."""

    __tablename__ = "center_purchase"
    __table_args__ = (
        CheckConstraint(
            "status IN (" + ", ".join(f"'{s}'" for s in PURCHASE_STATUSES) + ")",
            name="center_purchase_status_valid",
        ),
        CheckConstraint("total_cop > 0", name="center_purchase_total_positive"),
        Index("center_purchase_center_idx", "center_id", "created_at"),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    center_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("collection_center.id"))
    submitted_by: Mapped[str] = mapped_column(String(254))
    ticket_ref: Mapped[str] = mapped_column(String(100))
    bought_on: Mapped[date] = mapped_column(Date)
    # [{"bag": code, "buyer_g": int, "amount_cop": int}, ...]
    lines: Mapped[list] = mapped_column(JSONB)
    total_cop: Mapped[int] = mapped_column(BigInteger)
    ticket_scan_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("ticket_scan.id"))
    status: Mapped[str] = mapped_column(String(16))
    reason: Mapped[str | None] = mapped_column(Text)
    reviewed_by: Mapped[str | None] = mapped_column(String(254))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sale_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sale.id"), unique=True)
    created_at: Mapped[datetime] = _now()
