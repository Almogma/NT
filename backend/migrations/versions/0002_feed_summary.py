"""Feed items carry the text found at the source, in its own language."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.execute("ALTER TABLE opportunity ADD COLUMN summary text")


def downgrade() -> None:
    op.execute("ALTER TABLE opportunity DROP COLUMN summary")
