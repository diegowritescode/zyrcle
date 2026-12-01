"""Requests for a part, bank accounts kept encrypted, institutions paid in pesos, and paying part
of a charge in ZYR (docs/adr/0052).

Revision ID: 0021
Revises: 0020
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "role_request",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column(
            "status", sa.String(length=16), server_default=sa.text("'pending'"), nullable=False
        ),
        sa.Column("resident_id", sa.UUID(), nullable=True),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column(
            "details",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("reviewed_by", sa.String(length=254), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.String(length=1000), nullable=True),
        sa.Column("result_ref", sa.String(length=64), nullable=True),
        sa.CheckConstraint(
            "kind IN ('collector', 'merchant', 'host', 'center')", name="role_request_kind_valid"
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')", name="role_request_status_valid"
        ),
        sa.CheckConstraint(
            "(kind IN ('collector', 'merchant')) = (resident_id IS NOT NULL)",
            name="role_request_account_valid",
        ),
        sa.CheckConstraint(
            "kind IN ('collector', 'merchant') OR email IS NOT NULL",
            name="role_request_email_valid",
        ),
        sa.ForeignKeyConstraint(["resident_id"], ["resident.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_role_request_resident_id", "role_request", ["resident_id"])
    op.create_index("role_request_status_idx", "role_request", ["status", "created_at"])
    op.create_index(
        "one_pending_request_per_account",
        "role_request",
        ["resident_id", "kind"],
        unique=True,
        postgresql_where=sa.text("status = 'pending' AND resident_id IS NOT NULL"),
    )
    op.create_index(
        "one_pending_request_per_email",
        "role_request",
        ["email", "kind"],
        unique=True,
        postgresql_where=sa.text("status = 'pending' AND resident_id IS NULL"),
    )

    op.create_table(
        "bank_account",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("owner_kind", sa.String(length=16), nullable=False),
        sa.Column("owner_id", sa.UUID(), nullable=False),
        sa.Column("bank", sa.String(length=80), nullable=False),
        sa.Column("account_type", sa.String(length=16), nullable=False),
        sa.Column("holder_name", sa.String(length=200), nullable=False),
        sa.Column("holder_id_type", sa.String(length=8), nullable=False),
        sa.Column("last4", sa.String(length=4), nullable=False),
        sa.Column("sealed", sa.Text(), nullable=False),
        sa.Column("updated_by", sa.String(length=254), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "owner_kind IN ('request', 'merchant', 'host')", name="bank_account_owner_valid"
        ),
        sa.CheckConstraint(
            "account_type IN ('ahorros', 'corriente')", name="bank_account_type_valid"
        ),
        sa.CheckConstraint(
            "holder_id_type IN ('CC', 'CE', 'NIT', 'PP')",
            name="bank_account_holder_id_type_valid",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "one_bank_account_per_owner", "bank_account", ["owner_kind", "owner_id"], unique=True
    )

    op.create_table(
        "bank_reveal",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("bank_account_id", sa.UUID(), nullable=False),
        sa.Column("revealed_by", sa.String(length=254), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(["bank_account_id"], ["bank_account.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_bank_reveal_bank_account_id", "bank_reveal", ["bank_account_id"])

    op.create_table(
        "host_payout",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("host_id", sa.UUID(), nullable=False),
        sa.Column("amount_cop", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("request_tx", sa.String(length=66), nullable=False),
        sa.Column("decision_tx", sa.String(length=66), nullable=True),
        sa.Column("bank_ref", sa.String(length=100), nullable=True),
        sa.Column("created_by", sa.String(length=254), nullable=False),
        sa.Column("decided_by", sa.String(length=254), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'settled', 'refunded')", name="host_payout_status_valid"
        ),
        sa.CheckConstraint("amount_cop > 0", name="host_payout_amount_positive"),
        sa.ForeignKeyConstraint(["host_id"], ["host.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_host_payout_host_id", "host_payout", ["host_id"])
    op.create_index(
        "one_host_payout_pending",
        "host_payout",
        ["host_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )

    # Hosts that exist keep being paid at their address; new ones start paid by transfer.
    op.add_column(
        "host",
        sa.Column(
            "payout_mode", sa.String(length=16), server_default=sa.text("'account'"), nullable=False
        ),
    )
    op.alter_column("host", "payout_mode", server_default=sa.text("'transfer'"))
    op.create_check_constraint(
        "host_payout_mode_valid", "host", "payout_mode IN ('transfer', 'account')"
    )

    op.add_column("payment_request", sa.Column("total_cop", sa.BigInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("payment_request", "total_cop")
    op.drop_constraint("host_payout_mode_valid", "host", type_="check")
    op.drop_column("host", "payout_mode")
    op.drop_index("one_host_payout_pending", table_name="host_payout")
    op.drop_index("ix_host_payout_host_id", table_name="host_payout")
    op.drop_table("host_payout")
    op.drop_index("ix_bank_reveal_bank_account_id", table_name="bank_reveal")
    op.drop_table("bank_reveal")
    op.drop_index("one_bank_account_per_owner", table_name="bank_account")
    op.drop_table("bank_account")
    op.drop_index("one_pending_request_per_email", table_name="role_request")
    op.drop_index("one_pending_request_per_account", table_name="role_request")
    op.drop_index("role_request_status_idx", table_name="role_request")
    op.drop_index("ix_role_request_resident_id", table_name="role_request")
    op.drop_table("role_request")
