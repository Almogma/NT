"""Check each due source, keep what changed, and turn changes into feed items."""

import hashlib
import json
import random
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from functools import cache

from sqlalchemy import Connection, Engine, RowMapping, text

from ntintel.connectors import (
    NOISE,
    OPEN,
    ZERO_DECIMAL,
    Listing,
    Unreadable,
    is_opening,
    is_other_page,
    is_restock,
    read_lines,
    read_listing,
    read_product_links,
)
from ntintel.dataset import Dataset, read_dataset
from ntintel.fetch import Fetcher, FetchError
from ntintel.identity import Sought
from ntintel.load import Loader

MAX_BACKOFF = timedelta(hours=24)
QUOTED_LINES = 6

KIND_WORDS = {
    "booster_pack": "booster pack",
    "booster_box": "booster box",
    "booster_case": "booster case",
    "starter_deck": "starter deck",
    "double_pack": "double pack",
    "blister": "blister",
    "blister_case": "case of blisters",
}


def sync_sources(connection: Connection, data: Dataset) -> None:
    """Load the dataset, then match the source list to the reviewed pages in it."""
    loader = Loader(connection)
    loader.load(data)
    # Shipping pages, stock lists and news feeds are followed by the scheduled job only,
    # with its own state.
    pages: dict = {}
    for watch in data.watch:
        if watch.allowed and watch.connector in SAVE:
            # A page is one source here. Its first watch is the box; the job also reads the case.
            pages.setdefault((watch.kind, str(watch.url)), watch)
    allowed = list(pages.values())
    connection.execute(
        text(
            "UPDATE source SET enabled = false, next_run_at = NULL"
            " WHERE connector IN ('official_page', 'product_page', 'collection_page')"
            " AND base_url <> ALL(:urls)"
        ),
        {"urls": [str(w.url) for w in allowed]},
    )
    for watch in allowed:
        config: dict = {"watch": watch.id, "status_reliable": watch.status_reliable}
        if watch.offer:
            config["offer"] = watch.offer.model_dump()
            config["offer_id"] = connection.scalar(
                text(
                    "SELECT id FROM offer WHERE supplier_id = :s AND product_id = :p AND url = :u"
                ),
                {
                    "s": loader.supplier_ids[watch.offer.supplier],
                    "p": loader.product_ids[watch.offer.product, watch.offer.unit],
                    "u": str(watch.url),
                },
            )
        connection.execute(
            text(
                "INSERT INTO source (name, kind, access, base_url, connector, config,"
                "  poll_interval, terms_url, terms_checked_at, enabled, next_run_at)"
                " VALUES (:name, :kind, 'public_page', :url, :connector, cast(:config AS jsonb),"
                "  :every, :terms_url, :terms_checked_at, true, now())"
                " ON CONFLICT (kind, base_url) DO UPDATE SET name = excluded.name,"
                "  connector = excluded.connector, config = excluded.config,"
                "  poll_interval = excluded.poll_interval, terms_url = excluded.terms_url,"
                "  terms_checked_at = excluded.terms_checked_at, enabled = true,"
                "  next_run_at = coalesce(source.next_run_at, now())"
            ),
            {
                "name": watch.name,
                "kind": watch.kind,
                "url": str(watch.url),
                "connector": watch.connector,
                "config": json.dumps(config),
                "every": timedelta(minutes=watch.every_minutes),
                "terms_url": str(watch.terms_url),
                "terms_checked_at": watch.terms_checked_at,
            },
        )


def run_due(engine: Engine, fetcher: Fetcher, should_stop: Callable[[], bool] = bool) -> int:
    """Check every source whose time has come. Returns how many were checked."""
    done = 0
    while not should_stop():
        with engine.begin() as connection:
            source = (
                connection.execute(
                    text(
                        "SELECT * FROM source WHERE enabled AND next_run_at <= now()"
                        " ORDER BY next_run_at LIMIT 1 FOR UPDATE SKIP LOCKED"
                    )
                )
                .mappings()
                .first()
            )
            if source is None:
                return done
            _check(connection, source, fetcher)
            done += 1
    return done


def _check(connection: Connection, source: RowMapping, fetcher: Fetcher) -> None:
    started = datetime.now(UTC)
    error: str | None = None
    status: int | None = 200
    retry_after = 0
    new = 0
    try:
        page = fetcher.get(source["base_url"])
        # A savepoint, so a failure while saving still leaves the failed run on record.
        with connection.begin_nested():
            new = SAVE[source["connector"]](connection, source, page)
    except FetchError as failure:
        error, status, retry_after = str(failure), failure.status, failure.retry_after or 0
    except Unreadable as failure:
        error = str(failure)
    except Exception as failure:  # One broken page must not stop the others.
        error = f"unexpected {type(failure).__name__}"

    connection.execute(
        text(
            "INSERT INTO source_run"
            "  (source_id, started_at, finished_at, ok, http_status, items_seen, items_new, error)"
            " VALUES (:id, :started, clock_timestamp(), :ok, :status, :seen, :new, :error)"
        ),
        {
            "id": source["id"],
            "started": started,
            "ok": error is None,
            "status": status,
            "seen": int(error is None),
            "new": new,
            "error": error,
        },
    )
    wait = _next_wait(source["poll_interval"], _failures(connection, source["id"]))
    wait = max(wait * random.uniform(1, 1.1), timedelta(seconds=min(retry_after, 7 * 86_400)))
    connection.execute(
        text("UPDATE source SET next_run_at = clock_timestamp() + :wait WHERE id = :id"),
        {"wait": wait, "id": source["id"]},
    )


def _next_wait(every: timedelta, failures: int) -> timedelta:
    """The normal interval, doubled for each failure in a row, up to a day."""
    return min(every * 2 ** min(failures, 10), max(MAX_BACKOFF, every))


def _failures(connection: Connection, source_id: int) -> int:
    return connection.scalar(
        text(
            "SELECT count(*) FROM source_run WHERE source_id = :id AND NOT ok AND id >"
            " coalesce((SELECT max(id) FROM source_run WHERE source_id = :id AND ok), 0)"
        ),
        {"id": source_id},
    )


# ---------- Shops ----------


def _save_listing(connection: Connection, source: RowMapping, page: str) -> int:
    offer = (
        connection.execute(
            text(
                "SELECT o.id, o.url, o.product_id, o.supplier_id, s.name AS supplier,"
                " p.code, p.name, p.kind, p.release_date <= current_date AS released"
                " FROM offer o JOIN product p ON p.id = o.product_id"
                " JOIN supplier s ON s.id = o.supplier_id WHERE o.id = :id"
            ),
            {"id": source["config"]["offer_id"]},
        )
        .mappings()
        .one()
    )
    row = (
        connection.execute(
            text("SELECT state, price_minor, currency FROM offer_current WHERE offer_id = :id"),
            {"id": offer["id"]},
        )
        .mappings()
        .first()
    )
    before = Listing(row["state"], row["price_minor"], row["currency"]) if row else None
    products = {p.id: p for p in _dataset().products}
    watched = source["config"]["offer"]
    now = read_listing(
        page,
        released=bool(offer["released"]),
        goods=Sought(products[watched["product"]], watched["unit"]),
        known=before,
        asked=offer["url"],
        address=getattr(page, "url", None) or offer["url"],
    )
    now = settle(before, now, source["config"]["status_reliable"])
    if now == before:
        return 0

    raw_id, _ = _raw_item(connection, source, json.dumps(vars(now), sort_keys=True))
    observation = connection.scalar(
        text(
            "INSERT INTO offer_observation"
            "  (offer_id, raw_item_id, observed_at, state, price_minor, currency)"
            " VALUES (:offer, :raw, clock_timestamp(), :state, :price, :currency) RETURNING id"
        ),
        {
            "offer": offer["id"],
            "raw": raw_id,
            "state": now.state,
            "price": now.price_minor,
            "currency": now.currency,
        },
    )
    change = describe_change(before, now) if before else None
    if change is None:
        return 0
    label = f"{offer['code'] or offer['name']} {KIND_WORDS.get(offer['kind'], '')}".strip()
    _feed_item(
        connection,
        raw_id,
        kind=change.kind,
        title=f"{label} at {offer['supplier']}: {change.text}",
        summary=None,
        url=offer["url"],
        dedupe=f"offer:{observation}",
        priority=change.priority,
        evidence="retailer_page",
        ids={k: offer[k] for k in ("product_id", "supplier_id")} | {"offer_id": offer["id"]},
    )
    return 1


@cache
def _dataset() -> Dataset:
    return read_dataset()


def settle(before: Listing | None, now: Listing, status_reliable: bool) -> Listing:
    """Correct a reading for what is known about how shops mark their pages."""
    if not status_reliable:
        now = replace(now, state=before.state if before else "unknown")
    if before and before.state in ("announced", "interest_list") and now.state == "sold_out":
        # Shops also mark a listing "out of stock" before its orders open.
        now = replace(now, state=before.state)
    return now


@dataclass(frozen=True)
class Change:
    kind: str
    text: str
    priority: int  # 1 is the most urgent


def describe_change(before: Listing, now: Listing) -> Change | None:
    """What a buyer would want to hear about. None when the change is only in our knowledge."""
    price = _price(now)
    if is_opening(before.state, now.state):
        if before.state == "unknown":
            return None
        suffix = f", {price}" if price else ""
        if is_restock(before.state, now.state):
            return Change("restock", f"available again{suffix}", 1)
        return Change("preorder_open", f"orders are open{suffix}", 1)
    if now.state == "sold_out" and before.state in OPEN:
        return Change("other", "sold out", 3)
    if now.price_minor and before.price_minor and now.currency == before.currency:
        if abs(now.price_minor / before.price_minor - 1) >= NOISE:
            down = now.price_minor < before.price_minor
            word = "price down" if down else "price up"
            return Change(
                "price_change", f"{word} from {_price(before)} to {price}", 2 if down else 3
            )
    return None


def _price(listing: Listing) -> str | None:
    if not listing.price_minor:
        return None
    if listing.currency in ZERO_DECIMAL:
        return f"{listing.currency} {listing.price_minor:,}"
    return f"{listing.currency} {listing.price_minor / 100:,.2f}"


# ---------- Bandai ----------


def _save_official(connection: Connection, source: RowMapping, page: str) -> int:
    lines = read_lines(page)
    before = connection.scalar(
        text("SELECT body FROM raw_item WHERE source_id = :id ORDER BY id DESC LIMIT 1"),
        {"id": source["id"]},
    )
    if is_other_page(lines, (before or "").splitlines()):
        raise Unreadable("the site answers with something else than this page")
    return _save_lines(connection, source, lines, "page updated", 1)


def _save_collection(connection: Connection, source: RowMapping, page: str) -> int:
    links = sorted(read_product_links(page, source["base_url"]).values())
    return _save_lines(connection, source, links, "new listing", 2)


def _save_lines(
    connection: Connection, source: RowMapping, lines: list[str], news: str, priority: int
) -> int:
    previous = connection.scalar(
        text("SELECT body FROM raw_item WHERE source_id = :id ORDER BY id DESC LIMIT 1"),
        {"id": source["id"]},
    )
    raw_id, is_new = _raw_item(connection, source, "\n".join(lines))
    if previous is None or not is_new:
        return 0  # The first reading is the starting point, not news.
    known = set(previous.splitlines())
    added = [line for line in lines if line not in known]
    if not added:
        return 0
    quote = "\n".join(added[:QUOTED_LINES])
    if len(added) > QUOTED_LINES:
        quote += f"\n({len(added) - QUOTED_LINES} more lines)"
    official = source["kind"] == "official_site"
    _feed_item(
        connection,
        raw_id,
        kind="other",
        title=f"{source['name']}: {news}",
        summary=quote,
        url=source["base_url"],
        dedupe=f"page:{raw_id}",
        priority=priority,
        evidence="official_statement" if official else "retailer_page",
        ids={},
    )
    return 1


SAVE = {
    "product_page": _save_listing,
    "official_page": _save_official,
    "collection_page": _save_collection,
}


# ---------- Shared ----------


def _raw_item(connection: Connection, source: RowMapping, body: str) -> tuple[int, bool]:
    """Store a reading once. Returns its id and whether it was new."""
    values = {
        "source": source["id"],
        "url": source["base_url"],
        "body": body,
        "hash": hashlib.sha256(body.encode()).digest(),
    }
    row_id = connection.scalar(
        text(
            "INSERT INTO raw_item (source_id, external_id, url, body, content_hash)"
            " VALUES (:source, :url, :url, :body, :hash) ON CONFLICT DO NOTHING RETURNING id"
        ),
        values,
    )
    if row_id is not None:
        return row_id, True
    query = (
        "SELECT id FROM raw_item"
        " WHERE source_id = :source AND external_id = :url AND content_hash = :hash"
    )
    return connection.scalar(text(query), values), False


def _feed_item(
    connection: Connection,
    raw_id: int,
    *,
    kind: str,
    title: str,
    summary: str | None,
    url: str,
    dedupe: str,
    priority: int,
    evidence: str,
    ids: dict[str, int],
) -> None:
    ids = {"product_id": None, "supplier_id": None, "offer_id": None} | ids
    item = connection.scalar(
        text(
            "INSERT INTO opportunity (kind, title, summary, product_id, supplier_id, offer_id,"
            "  dedupe_key, source_url, discovered_at, priority, status)"
            " VALUES (:kind, :title, :summary, :product_id, :supplier_id, :offer_id,"
            "  :dedupe, :url, clock_timestamp(), :priority, :status) RETURNING id"
        ),
        {
            "kind": kind,
            "title": title,
            "summary": summary,
            "dedupe": dedupe,
            "url": url,
            "priority": priority,
            "status": "verified" if evidence == "official_statement" else "unverified",
            **ids,
        },
    )
    connection.execute(
        text("INSERT INTO opportunity_item (opportunity_id, raw_item_id) VALUES (:item, :raw)"),
        {"item": item, "raw": raw_id},
    )
    connection.execute(
        text(
            "INSERT INTO evidence (opportunity_id, kind, url, quote)"
            " VALUES (:item, :kind, :url, :quote)"
        ),
        {"item": item, "kind": evidence, "url": url, "quote": summary or title},
    )
