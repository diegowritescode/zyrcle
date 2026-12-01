"""Asking for a part, bank accounts kept encrypted, institutions paid in pesos (ADR 0052)."""

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base, _now

REQUEST_KINDS = ("collector", "merchant", "host", "center")
# Asked from the app, by a signed-in participant; the others come from the web, with no account.
APP_REQUEST_KINDS = ("collector", "merchant")
REQUEST_STATUSES = ("pending", "approved", "rejected")


class RoleRequest(Base):
    """Someone asking to collect, to sell, to host containers or to sell to Zyrcle as a collection
    center. A person approves or rejects it in the console; approving gives the part.

    pending -> approved | rejected
    """

    __tablename__ = "role_request"
    __table_args__ = (
        CheckConstraint(
            "kind IN (" + ", ".join(f"'{k}'" for k in REQUEST_KINDS) + ")",
            name="role_request_kind_valid",
        ),
        CheckConstraint(
            "status IN (" + ", ".join(f"'{s}'" for s in REQUEST_STATUSES) + ")",
            name="role_request_status_valid",
        ),
        # The app's kinds come from an account; the web's carry an email instead.
        CheckConstraint(
            "(kind IN ('collector', 'merchant')) = (resident_id IS NOT NULL)",
            name="role_request_account_valid",
        ),
        CheckConstraint(
            "kind IN ('collector', 'merchant') OR email IS NOT NULL",
            name="role_request_email_valid",
        ),
        # One pending request per account and kind, and per email and kind.
        Index(
            "one_pending_request_per_account",
            "resident_id",
            "kind",
            unique=True,
            postgresql_where=text("status = 'pending' AND resident_id IS NOT NULL"),
        ),
        Index(
            "one_pending_request_per_email",
            "email",
            "kind",
            unique=True,
            postgresql_where=text("status = 'pending' AND resident_id IS NULL"),
        ),
        Index("role_request_status_idx", "status", "created_at"),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), server_default=text("'pending'"))
    resident_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("resident.id"), index=True)
    # The person to talk to: themselves, or the institution's or center's contact.
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(254))
    phone: Mapped[str | None] = mapped_column(String(40))
    # What the kind asks for, never the bank account: that is in `bank_account`, encrypted.
    details: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = _now()
    reviewed_by: Mapped[str | None] = mapped_column(String(254))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Shown to the person when rejected.
    note: Mapped[str | None] = mapped_column(String(1000))
    # What approving created: the resident, host or collection center id.
    result_ref: Mapped[str | None] = mapped_column(String(64))


BANK_OWNERS = ("request", "merchant", "host")
BANK_ACCOUNT_TYPES = ("ahorros", "corriente")
HOLDER_ID_TYPES = ("CC", "CE", "NIT", "PP")


class BankAccount(Base):
    """Where Zyrcle transfers pesos: merchants' redemptions, institutions' shares (docs/adr/0052).

    The bank, the kind of account, the holder's name and the last four digits are in clear, so the
    console can say which account it is. The account number and the holder's ID number are in
    `sealed`, encrypted with the server's bank key and bound to `owner_kind:owner_id`.
    """

    __tablename__ = "bank_account"
    __table_args__ = (
        CheckConstraint(
            "owner_kind IN (" + ", ".join(f"'{k}'" for k in BANK_OWNERS) + ")",
            name="bank_account_owner_valid",
        ),
        CheckConstraint(
            "account_type IN (" + ", ".join(f"'{t}'" for t in BANK_ACCOUNT_TYPES) + ")",
            name="bank_account_type_valid",
        ),
        CheckConstraint(
            "holder_id_type IN (" + ", ".join(f"'{t}'" for t in HOLDER_ID_TYPES) + ")",
            name="bank_account_holder_id_type_valid",
        ),
        Index("one_bank_account_per_owner", "owner_kind", "owner_id", unique=True),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    owner_kind: Mapped[str] = mapped_column(String(16))
    # The request's id, the merchant's resident id or the host's id.
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID)
    bank: Mapped[str] = mapped_column(String(80))
    account_type: Mapped[str] = mapped_column(String(16))
    holder_name: Mapped[str] = mapped_column(String(200))
    holder_id_type: Mapped[str] = mapped_column(String(8))
    last4: Mapped[str] = mapped_column(String(4))
    sealed: Mapped[str] = mapped_column(Text)
    updated_by: Mapped[str | None] = mapped_column(String(254))
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()


class BankReveal(Base):
    """Who saw a whole bank account number, and when (docs/adr/0052)."""

    __tablename__ = "bank_reveal"
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    bank_account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("bank_account.id", ondelete="CASCADE"), index=True
    )
    revealed_by: Mapped[str] = mapped_column(String(254))
    created_at: Mapped[datetime] = _now()


HOST_PAYOUT_STATUSES = ("pending", "settled", "refunded")
PAYOUT_MODES = ("transfer", "account")


class HostPayout(Base):
    """An institution's share paid in pesos (docs/adr/0052): the custody key redeemed the ZYR owed
    to it, and the operator transfers the pesos.

    pending (redeemed on chain, waiting for the transfer) -> settled (transferred: ZYR retired)
                                                          | refunded (back to the custody key)
    """

    __tablename__ = "host_payout"
    __table_args__ = (
        CheckConstraint(
            "status IN (" + ", ".join(f"'{s}'" for s in HOST_PAYOUT_STATUSES) + ")",
            name="host_payout_status_valid",
        ),
        CheckConstraint("amount_cop > 0", name="host_payout_amount_positive"),
        # One payout in flight per institution, so what is owed is never redeemed twice.
        Index(
            "one_host_payout_pending",
            "host_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    host_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("host.id"), index=True)
    amount_cop: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(16))
    request_tx: Mapped[str] = mapped_column(String(66))
    decision_tx: Mapped[str | None] = mapped_column(String(66))
    bank_ref: Mapped[str | None] = mapped_column(String(100))
    created_by: Mapped[str] = mapped_column(String(254))
    decided_by: Mapped[str | None] = mapped_column(String(254))
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()
