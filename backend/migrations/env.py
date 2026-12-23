"""Alembic environment. The database URL comes from DATABASE_URL only."""

import os

from alembic import context
from sqlalchemy import create_engine


def run() -> None:
    engine = create_engine(os.environ["DATABASE_URL"])
    with engine.connect() as connection:
        context.configure(connection=connection)
        with context.begin_transaction():
            context.run_migrations()


run()
