"""Read-only API for the website, which it also serves.

It has no sign-in, so it answers only to local addresses. Add sign-in before
putting it on a network.
"""

import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Query, Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import Connection, Engine, create_engine, text
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

SITE = Path(__file__).parents[2] / "frontend" / "dist"
STREAM_PAUSE = 5  # seconds between looks for news


class SourceHealth(BaseModel):
    watch: str
    name: str
    kind: str
    url: str
    health: Literal["ok", "failing", "waiting"]
    last_checked_at: datetime | None
    last_error: str | None
    failures: int
    next_run_at: datetime | None


class Status(BaseModel):
    worker: Literal["running", "stopped"]
    sources: list[SourceHealth]


class FeedItem(BaseModel):
    id: int
    kind: str
    title: str
    summary: str | None
    url: str
    language: Literal["en", "ja"] | None
    status: str
    priority: int
    discovered_at: datetime


class CurrentOffer(BaseModel):
    supplier: str
    product: str
    unit: str
    state: str
    price_minor: int | None
    currency: str | None
    checked_at: datetime


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
    yield
    app.state.engine.dispose()


def get_engine(request: Request) -> Engine:
    return request.app.state.engine


def database(engine: Annotated[Engine, Depends(get_engine)]):
    with engine.connect() as connection:
        yield connection


Database = Annotated[Connection, Depends(database)]

app = FastAPI(title="NT Command Center", version="0.2.0", lifespan=lifespan)
# Stops other websites from reaching the API through a name that points at this computer.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.middleware("http")
async def refuse_framing(request: Request, call_next):
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = "frame-ancestors 'none'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


LAST_RUNS = """
SELECT s.id, s.config, s.name, s.kind, s.base_url AS url, s.next_run_at,
  (SELECT max(finished_at) FROM source_run r WHERE r.source_id = s.id AND r.ok) AS last_checked_at,
  (SELECT count(*) FROM source_run r WHERE r.source_id = s.id AND NOT r.ok AND r.id >
     coalesce((SELECT max(id) FROM source_run k WHERE k.source_id = s.id AND k.ok), 0)) AS failures,
  (SELECT error FROM source_run r WHERE r.source_id = s.id ORDER BY id DESC LIMIT 1) AS last_error
FROM source s WHERE s.enabled
"""


@app.get("/api/status")
def status(db: Database) -> Status:
    # A page left unchecked well past its time means that nothing is running the schedule.
    overdue = db.scalar(
        text(
            "SELECT count(*) = 0 OR bool_or(next_run_at < now() - interval '10 minutes')"
            " FROM source WHERE enabled"
        )
    )
    rows = db.execute(text(LAST_RUNS + " ORDER BY s.id")).mappings()
    return Status(
        worker="stopped" if overdue else "running",
        sources=[
            SourceHealth(
                **{k: row[k] for k in SourceHealth.model_fields if k in row},
                watch=row["config"]["watch"],
                health="failing"
                if row["failures"]
                else "ok"
                if row["last_checked_at"]
                else "waiting",
            )
            for row in rows
        ],
    )


@app.get("/api/feed")
def feed(
    db: Database,
    before: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[FeedItem]:
    rows = db.execute(
        text(
            "SELECT o.id, o.kind, o.title, o.summary, o.source_url AS url, p.language,"
            " o.status, o.priority, o.discovered_at"
            " FROM opportunity o LEFT JOIN product p ON p.id = o.product_id"
            " WHERE cast(:before AS bigint) IS NULL OR o.id < :before"
            " ORDER BY o.id DESC LIMIT :limit"
        ),
        {"before": before, "limit": limit},
    ).mappings()
    return [FeedItem(**row) for row in rows]


@app.get("/api/offers")
def offers(db: Database) -> list[CurrentOffer]:
    """The latest reading of each monitored offer, once its page has been read."""
    rows = db.execute(
        text(
            f"WITH s AS ({LAST_RUNS} AND s.connector = 'product_page')"
            " SELECT s.config, s.last_checked_at AS checked_at, c.state, c.price_minor, c.currency"
            " FROM s JOIN offer_current c ON c.offer_id = (s.config->>'offer_id')::bigint"
            " WHERE s.last_checked_at IS NOT NULL"
        )
    ).mappings()
    return [
        CurrentOffer(**row["config"]["offer"], **{k: v for k, v in row.items() if k != "config"})
        for row in rows
    ]


@app.get("/api/stream")
async def stream(engine: Annotated[Engine, Depends(get_engine)]) -> StreamingResponse:
    """Server-sent events: one `change` whenever a check has finished."""

    def latest() -> int:
        with engine.connect() as db:
            return db.scalar(text("SELECT coalesce(max(id), 0) FROM source_run"))

    async def events() -> AsyncIterator[str]:
        seen = await run_in_threadpool(latest)
        yield "retry: 10000\n\n"
        while True:
            await asyncio.sleep(STREAM_PAUSE)
            now = await run_in_threadpool(latest)
            # The comment line keeps the connection open and reveals a closed one.
            yield f"event: change\ndata: {now}\n\n" if now != seen else ": waiting\n\n"
            seen = now

    return StreamingResponse(
        events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
    )


if SITE.is_dir():
    app.mount("/", StaticFiles(directory=SITE, html=True))
