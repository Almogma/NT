import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, Engine, create_engine, text


@pytest.fixture(scope="session")
def engine() -> Engine:
    """A database rebuilt from the migrations. DATABASE_URL must name a disposable one."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("DATABASE_URL is not set")
    engine = create_engine(url)
    name = engine.url.database or ""
    if "test" not in name:
        pytest.exit(f"refusing to wipe {name!r}: the test database name must contain 'test'")
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    command.upgrade(Config(Path(__file__).parents[1] / "alembic.ini"), "head")
    return engine


@pytest.fixture
def db(engine: Engine) -> Iterator[Connection]:
    with engine.connect() as connection:
        yield connection
        connection.rollback()


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    """A message that could not be sent is tried again a few seconds later."""
    waited: list[float] = []
    monkeypatch.setattr("ntintel.alerts.clock.sleep", waited.append)
    return waited
