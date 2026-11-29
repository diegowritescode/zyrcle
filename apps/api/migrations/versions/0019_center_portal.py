"""collection center portal: center staff, purchases as drafts, code audiences (docs/adr/0048)

Revision ID: 0019
Revises: 0018
Create Date: 2026-11-29 03:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0019"
down_revision: str | None = "0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "center_user",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("center_id", sa.UUID(), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("added_by", sa.String(length=254), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["center_id"],
            ["collection_center.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_index(op.f("ix_center_user_center_id"), "center_user", ["center_id"], unique=False)
    op.create_table(
        "center_purchase",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("center_id", sa.UUID(), nullable=False),
        sa.Column("submitted_by", sa.String(length=254), nullable=False),
        sa.Column("ticket_ref", sa.String(length=100), nullable=False),
        sa.Column("bought_on", sa.Date(), nullable=False),
        sa.Column("lines", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("total_cop", sa.BigInteger(), nullable=False),
        sa.Column("ticket_scan_id", sa.UUID(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("reviewed_by", sa.String(length=254), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sale_id", sa.UUID(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'accepted', 'rejected')", name="center_purchase_status_valid"
        ),
        sa.CheckConstraint("total_cop > 0", name="center_purchase_total_positive"),
        sa.ForeignKeyConstraint(
            ["center_id"],
            ["collection_center.id"],
        ),
        sa.ForeignKeyConstraint(
            ["sale_id"],
            ["sale.id"],
        ),
        sa.ForeignKeyConstraint(
            ["ticket_scan_id"],
            ["ticket_scan.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("sale_id"),
    )
    op.create_index(
        "center_purchase_center_idx", "center_purchase", ["center_id", "created_at"], unique=False
    )
    op.add_column(
        "operator_code",
        sa.Column(
            "audience", sa.String(length=16), server_default=sa.text("'operator'"), nullable=False
        ),
    )
    op.drop_index(op.f("operator_code_lookup_idx"), table_name="operator_code")
    op.create_index(
        "operator_code_lookup_idx",
        "operator_code",
        ["audience", "email", "created_at"],
        unique=False,
    )
    op.create_check_constraint(
        "operator_code_audience_valid", "operator_code", "audience IN ('operator', 'center')"
    )
    # A photo kept as evidence without reading it (docs/adr/0048).
    op.drop_constraint("ticket_scan_status_valid", "ticket_scan", type_="check")
    op.create_check_constraint(
        "ticket_scan_status_valid", "ticket_scan", "status IN ('read', 'failed', 'kept')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM center_purchase")
    op.execute("DELETE FROM ticket_scan WHERE status = 'kept'")
    op.drop_constraint("ticket_scan_status_valid", "ticket_scan", type_="check")
    op.create_check_constraint(
        "ticket_scan_status_valid", "ticket_scan", "status IN ('read', 'failed')"
    )
    op.execute("DELETE FROM operator_code WHERE audience <> 'operator'")
    op.drop_constraint("operator_code_audience_valid", "operator_code", type_="check")
    op.drop_index("operator_code_lookup_idx", table_name="operator_code")
    op.create_index(
        op.f("operator_code_lookup_idx"), "operator_code", ["email", "created_at"], unique=False
    )
    op.drop_column("operator_code", "audience")
    op.drop_index("center_purchase_center_idx", table_name="center_purchase")
    op.drop_table("center_purchase")
    op.drop_index(op.f("ix_center_user_center_id"), table_name="center_user")
    op.drop_table("center_user")
