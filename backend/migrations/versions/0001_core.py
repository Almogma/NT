"""Core schema: sources, catalog, suppliers, offers, evidence, alerts, orders.

The SQL lives in 0001_core.sql because it leans on enums, constraint triggers
and views that read better as SQL.
"""

from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None

SQL = Path(__file__).parent.parent / "0001_core.sql"


def upgrade() -> None:
    # Through the driver directly: SQLAlchemy would read ":" and "%" as parameters.
    op.get_bind().connection.driver_connection.execute(SQL.read_text(encoding="utf-8"))


def downgrade() -> None:
    raise NotImplementedError("The first migration is not reversible; restore a backup instead.")
