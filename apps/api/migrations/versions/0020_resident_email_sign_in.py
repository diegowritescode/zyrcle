"""Participants may sign in from a browser with an emailed code (docs/adr/0050).

Revision ID: 0020
Revises: 0019
Create Date: 2026-11-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0020"
down_revision: str | None = "0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("operator_code_audience_valid", "operator_code", type_="check")
    op.create_check_constraint(
        "operator_code_audience_valid",
        "operator_code",
        "audience IN ('operator', 'center', 'resident')",
    )


def downgrade() -> None:
    op.execute("DELETE FROM operator_code WHERE audience = 'resident'")
    op.drop_constraint("operator_code_audience_valid", "operator_code", type_="check")
    op.create_check_constraint(
        "operator_code_audience_valid", "operator_code", "audience IN ('operator', 'center')"
    )
