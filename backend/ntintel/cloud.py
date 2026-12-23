"""One monitoring pass without a database, for a scheduled job: `python -m ntintel.cloud DIR`.

DIR keeps these files between passes. All of them end up in a public repository.
`live.json` is what the website shows. `state.json` is what the next pass needs.
`opportunities.json`, `changes.json`, `runs.json` and `reports/` come from daily.py and runs.py.
Pages themselves are never kept: only prices, stock status, addresses and line fingerprints.
"""

import hashlib
import json
import logging
import os
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from functools import cache
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel import alerts, daily
from ntintel import runs as run_log
from ntintel.agent import ZONE, AgentSettings, Factor, read_settings
from ntintel.connectors import (
    OPEN,
    ZERO_DECIMAL,
    Listing,
    Unreadable,
    read_codes,
    read_lines,
    read_listing,
    read_product_links,
    read_site_links,
)
from ntintel.credibility import credibility
from ntintel.dataset import (
    DATA_DIR,
    Dataset,
    Event,
    Money,
    MsrpRecord,
    Offer,
    Post,
    Product,
    Supplier,
    Watch,
    find_problems,
    read_dataset,
)
from ntintel.fetch import Fetcher, FetchError
from ntintel.items import UNITS, Item, Kind, Text, days_left, listing_title, money, premium_text
from ntintel.monitor import describe_change, settle
from ntintel.msrp import OfficialPrice, premium, read_official_prices
from ntintel.opportunities import Opportunity, Ranking, Rating, reasons
from ntintel.runs import EVERY_MINUTES

EARLY = timedelta(minutes=10)  # a pass may come a little early; do not skip a whole turn for it
MAX_BACKOFF = timedelta(hours=24)
FEED_SIZE = 300
HISTORY_POINTS = 500
KNOWN_LINES = 3000
PENDING_FOR = timedelta(days=3)  # older news is no longer worth a notification
STALE_AFTER = timedelta(days=7)
PROBLEM_AFTER = 5  # failures in a row
DEADLINE_DAYS = (14, 3, 1, 0)
BULK = 5  # more new records of one kind than this become one line

WHY: dict[Factor, Text] = {
    "premium": Text(en="price near or below official", he="מחיר קרוב למחיר הרשמי או מתחתיו"),
    "market": Text(en="cheaper than other sellers", he="זול ממוכרים אחרים"),
    "credibility": Text(en="credible seller", he="מוכר אמין"),
    "evidence": Text(en="well evidenced", he="ראיות טובות"),
    "sealed_case": Text(en="sealed case", he="קרטון סגור"),
    "quantity": Text(en="large quantity", he="כמות גדולה"),
    "allocation": Text(en="in stock", he="במלאי"),
    "israel": Text(en="ships to Israel", he="משלוח לישראל"),
    "international": Text(en="ships abroad", he="משלוח בינלאומי"),
    "forwarder": Text(en="reachable by a forwarder", he="אפשר דרך חברת שילוח"),
    "paypal": Text(en="accepts PayPal", he="מקבל PayPal"),
    "deadline": Text(en="closes soon", he="נסגר בקרוב"),
    "landed": Text(en="low cost to Israel", he="עלות נמוכה עד ישראל"),
}

log = logging.getLogger("ntintel.cloud")


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")  # an older version must be able to read newer files


class SourceHealth(Model):
    watch: str
    name: str
    kind: str
    url: str
    every_minutes: int
    health: Literal["ok", "failing", "waiting"]
    last_checked_at: AwareDatetime | None
    last_error: str | None
    failures: int
    next_run_at: AwareDatetime | None


class CurrentOffer(Model):
    supplier: str
    product: str
    unit: str
    state: str
    price_minor: int | None
    currency: str | None
    checked_at: AwareDatetime


class Point(Model):
    at: AwareDatetime
    state: str
    price_minor: int | None
    currency: str | None


class History(Model):
    supplier: str
    product: str
    unit: str
    points: list[Point]


class OfficialReading(Model):
    """A price read on one of Bandai's product lists."""

    product: str
    region: str
    unit: str | None  # None when the page does not say what the price buys
    amount_minor: int
    currency: str
    tax_included: bool | None
    url: str
    first_seen_at: AwareDatetime
    checked_at: AwareDatetime


class Channel(Model):
    channel: str
    configured: bool
    last_sent_at: AwareDatetime | None = None
    last_test_at: AwareDatetime | None = None
    last_error: str | None = None


class Problem(Model):
    """Something in the data that needs a second look."""

    kind: Literal["stale_price", "price_differs", "page_gone", "event_passed"]
    record: str
    url: str
    since: AwareDatetime


class Live(Model):
    version: Literal[1] = 1
    ran_at: AwareDatetime
    every_minutes: int = EVERY_MINUTES
    sources: list[SourceHealth] = []
    offers: list[CurrentOffer] = []
    history: list[History] = []
    feed: list[Item] = []  # newest first
    channels: list[Channel] = []
    problems: list[Problem] = []
    msrp: list[OfficialReading] = []


class SourceState(Model):
    next_run_at: AwareDatetime | None = None
    last_checked_at: AwareDatetime | None = None
    last_error: str | None = None
    last_status: int | None = None
    failures: int = 0
    known: list[str] | None = None  # fingerprints or slugs; None before the first reading
    links: list[str] = []
    codes: list[str] = []


class Seen(Model):
    """The dataset as the last pass saw it, to notice what research added."""

    products: list[str] = []
    suppliers: list[str] = []
    to_israel: list[str] = []
    offers: list[str] = []
    posts: list[str] | None = None  # None in files from before posts were followed


class State(Model):
    version: Literal[1] = 1
    sources: dict[str, SourceState] = {}
    dataset: Seen | None = None
    reminded: list[str] = []
    pending: dict[str, list[str]] = {}
    snapshot: daily.Snapshot | None = None  # None before opportunities were ranked
    rates: dict[str, float] = {}  # the last ones received, for when the service is down
    research_missed: date | None = None  # the last day its absence was reported


# ---------- Keeping state ----------


def load(directory: Path) -> tuple[Live | None, State]:
    """The last pass. A damaged file raises: starting over would lose the price history."""
    live, state = directory / "live.json", directory / "state.json"
    if not live.exists() and not state.exists():
        return None, State()
    return (
        Live.model_validate_json(live.read_text(encoding="utf-8")),
        State.model_validate_json(state.read_text(encoding="utf-8")),
    )


def store(directory: Path, live: Live, state: State) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    for name, record in (("live.json", live), ("state.json", state)):
        temporary = directory / f"{name}.new"
        temporary.write_text(record.model_dump_json(indent=1) + "\n", encoding="utf-8")
        temporary.replace(directory / name)


# ---------- One pass ----------


class Pass:
    def __init__(
        self,
        data: Dataset,
        live: Live | None,
        state: State,
        fetcher: Fetcher,
        now: datetime,
        rates: Callable[[], alerts.Rates] = dict,
    ) -> None:
        self.data = data
        self.state = state
        self.fetcher = fetcher
        self.rates = rates
        self.now = now
        self.live = live.model_copy(deep=True) if live else Live(ran_at=now)
        self.live.ran_at = now
        self.live.every_minutes = EVERY_MINUTES
        self.found: list[Item] = []
        self.quotes: dict[str, str] = {}  # private: goes into messages, never into a file
        self.products = {p.id: p for p in data.products}
        self.suppliers = {s.id: s for s in data.suppliers}
        self.watched = [w for w in data.watch if w.allowed and w.publish]
        self.read: list[Watch] = []  # tried in this pass

    def run(self) -> None:
        for watch in _alternate(self.watched):
            source = self.state.sources.setdefault(watch.id, SourceState())
            if source.next_run_at is None or source.next_run_at <= self.now + EARLY:
                self._check(watch, source)
        ids = {w.id for w in self.watched}
        self.state.sources = {k: v for k, v in self.state.sources.items() if k in ids}
        self._compare_dataset()
        self._remind()
        self._publish()
        self._measure()

    def _check(self, watch: Watch, source: SourceState) -> None:
        retry_after = 0
        self.read.append(watch)
        try:
            page = self.fetcher.get(str(watch.url))
            read = {
                "product_page": self._read_offer,
                "official_page": self._read_bandai,
                "collection_page": self._read_collection,
            }[watch.connector]
            read(watch, source, page)
        except FetchError as failure:
            source.last_error, source.last_status = str(failure), failure.status
            retry_after = failure.retry_after or 0
        except Unreadable as failure:
            source.last_error, source.last_status = str(failure), 200
        except Exception as failure:  # One broken page must not stop the others.
            log.exception("reading %s", watch.id)
            source.last_error = f"unexpected {type(failure).__name__}"
            source.last_status = None
        else:
            source.last_error, source.last_status, source.failures = None, 200, 0
            source.last_checked_at = self.now
        every = timedelta(minutes=watch.every_minutes)
        if source.last_error:
            source.failures += 1
            log.warning("%s: %s", watch.id, source.last_error)
            if source.failures == PROBLEM_AFTER:
                self._report_problem(watch)
        wait = min(every * 2 ** min(source.failures, 10), max(MAX_BACKOFF, every))
        source.next_run_at = self.now + max(wait, timedelta(seconds=min(retry_after, 7 * 86_400)))

    def _add(self, key: str, **fields) -> Item:
        digest = hashlib.sha256(f"{key}|{self.now.isoformat()}".encode()).hexdigest()
        item = Item(id=digest[:16], found_at=self.now, **fields)
        self.found.append(item)
        return item

    def _report_problem(self, watch: Watch) -> None:
        self._add(
            f"problem:{watch.id}",
            kind="source_problem",
            title=Text(
                en=f"{watch.name}: the page cannot be read, checks are slowing down",
                he=f"{watch.name}: לא ניתן לקרוא את הדף, הבדיקות מואטות",
            ),
            url=str(watch.url),
            source=watch.id,
            status="verified",
            priority=2,
        )

    # ---------- Shops ----------

    def _read_offer(self, watch: Watch, source: SourceState, page: str) -> None:
        ref = watch.offer
        assert ref is not None
        product = self.products[ref.product]
        released = bool(product.release_date and product.release_date <= self.now.date())
        now = read_listing(page, released=released)
        history = self._history(watch)
        last = history.points[-1]
        before = Listing(last.state, last.price_minor, last.currency)
        now = settle(before, now, watch.status_reliable)
        if now == before:
            return
        history.points.append(Point(at=self.now, **vars(now)))
        del history.points[:-HISTORY_POINTS]
        change = describe_change(before, now)
        if change is None:
            return
        kind = {"other": "sold_out"}.get(change.kind, change.kind)
        if kind == "price_change":
            down = (now.price_minor or 0) < (before.price_minor or 0)
            kind = "price_down" if down else "price_up"
        supplier = self.suppliers[ref.supplier]
        self._add(
            f"offer:{watch.id}",
            kind=kind,
            title=listing_title(
                kind,
                product.code or product.name,
                ref.unit,
                supplier.name,
                money(now.price_minor, now.currency),
                money(before.price_minor, before.currency),
            ),
            url=str(watch.url),
            source=watch.id,
            status="unverified",
            priority=change.priority,
            product=ref.product,
            supplier=ref.supplier,
            unit=ref.unit,
            language=product.language,
            country=supplier.country,
            codes=[product.code] if product.code else [],
            state=now.state,
            price_minor=now.price_minor,
            previous_price_minor=before.price_minor if kind.startswith("price_") else None,
            currency=now.currency,
        )

    def _history(self, watch: Watch) -> History:
        """The listing's readings so far. They begin with the one in the dataset."""
        ref = watch.offer
        assert ref is not None
        for history in self.live.history:
            if (history.supplier, history.product, history.unit) == (
                ref.supplier,
                ref.product,
                ref.unit,
            ):
                return history
        offer = next(
            o
            for o in self.data.offers
            if (o.supplier, o.product, o.unit, o.url)
            == (ref.supplier, ref.product, ref.unit, watch.url)
        )
        first = Point(
            at=offer.checked_at,
            state=offer.state,
            price_minor=offer.price.minor if offer.price else None,
            currency=offer.price.currency if offer.price else None,
        )
        history = History(**ref.model_dump(), points=[first])
        self.live.history.append(history)
        return history

    def _read_collection(self, watch: Watch, source: SourceState, page: str) -> None:
        links = read_product_links(page, str(watch.url))
        known = source.known
        source.known = [*dict.fromkeys([*(known or []), *links])][-KNOWN_LINES:]
        if known is None:
            return  # The first reading is the starting point, not news.
        shop = next((s for s in self.data.suppliers if _same_site(s.website, watch.url)), None)
        for slug, url in links.items():
            if slug in known:
                continue
            words = re.sub(r"^\d+ |-", " ", slug).strip()
            case = re.search(r"\b(case|carton|cajon|karton|cartone)\b", words) is not None
            name = shop.name if shop else watch.name
            self._add(
                f"listing:{url}",
                kind="new_listing",
                title=Text(
                    en=f"New at {name}: {words}",
                    he=f"מוצר חדש ב-{name}: {words}",
                ),
                url=url,
                source=watch.id,
                status="unverified",
                priority=1 if case else 2,
                supplier=shop.id if shop else None,
                country=shop.country if shop else None,
                unit="booster_case" if case else None,
                codes=read_codes(words),
            )

    # ---------- Bandai ----------

    def _read_bandai(self, watch: Watch, source: SourceState, page: str) -> None:
        self._read_official(watch, source, page)
        if (watch.url.path or "").endswith("/products/"):
            for price in read_official_prices(page, str(watch.url), self.data):
                self._read_msrp(watch, price)

    def _read_msrp(self, watch: Watch, now: OfficialPrice) -> None:
        def same(record: OfficialReading | MsrpRecord) -> bool:
            return (record.product, record.region, record.unit) == (
                now.product,
                now.region,
                now.unit,
            )

        reading = next((r for r in self.live.msrp if same(r)), None)
        record = next((r for r in self.data.msrp if same(r) and r.price), None)
        before = None
        if reading:
            before = (reading.amount_minor, reading.currency)
        elif record and record.price:
            before = (record.price.minor, record.price.currency)
        amount = (now.amount_minor, now.currency)
        if reading and before == amount:
            reading.checked_at, reading.tax_included = self.now, now.tax_included
            return
        first_seen = record.seen_at if record and before == amount else None
        fresh = OfficialReading(
            **vars(now), first_seen_at=first_seen or self.now, checked_at=self.now
        )
        self.live.msrp = [*(r for r in self.live.msrp if not same(r)), fresh]
        if before == amount:
            return
        product = self.products[now.product]
        label = f"{product.code or product.name}"
        region = {
            "global": Text(en="global", he="עולמי"),
            "japan": Text(en="Japan", he="יפן"),
            "asia": Text(en="Asia", he="אסיה"),
        }[now.region]
        plain = (now.unit or "").replace("_", " ")
        unit = UNITS.get(now.unit or "", Text(en=plain, he=plain))
        if now.unit is None:
            unit = Text(en="unit not stated", he="היחידה לא צוינה")
        price = money(*amount)
        if before:
            en, he = (
                f"changed from {money(*before)} to {price}",
                (f"השתנה מ-{money(*before)} ל-{price}"),
            )
        else:
            en, he = f"published: {price}", f"פורסם: {price}"
        self._add(
            f"msrp:{now.product}:{now.region}:{now.unit}",
            kind="msrp_changed" if before else "msrp_published",
            title=Text(
                en=f"Official price of {label} ({region.en}, {unit.en}) {en}",
                he=f"המחיר הרשמי של {label} ({region.he}, {unit.he}) {he}",
            ),
            url=now.url,
            source=watch.id,
            status="verified",
            priority=1,
            product=now.product,
            unit=now.unit,
            language=product.language,
            codes=[product.code] if product.code else [],
            price_minor=now.amount_minor,
            previous_price_minor=before[0] if before and before[1] == now.currency else None,
            currency=now.currency,
        )

    def _measure(self) -> None:
        """Compare what was found with Bandai's prices, once every page has been read."""
        for item in self.found:
            supplier = self.suppliers.get(item.supplier or "")
            if supplier:
                item.wholesale = bool(supplier.wholesale) or supplier.kind in (
                    "distributor",
                    "wholesaler",
                )
        records = self._official_prices()
        priced = {r.product for r in records if r.price}
        if not any(item.product in priced for item in self.found):
            return  # Nothing to compare, so no exchange rates are needed.
        data = self.data.model_copy(update={"msrp": records})
        rates = self.rates()

        def percent(product, unit, minor, currency, country) -> float | None:
            return premium(data, product, unit, minor, currency, country, rates)

        for item in self.found:
            if item.product not in priced:
                continue
            if item.kind.startswith("msrp_"):
                self._add_cheapest(item, percent)
            elif item.price_minor:
                where = (item.currency, item.country)
                item.premium = percent(item.product, item.unit, item.price_minor, *where)
                item.previous_premium = percent(
                    item.product, item.unit, item.previous_price_minor, *where
                )

    def _add_cheapest(self, item: Item, percent: Callable) -> None:
        """A new official price can turn a listing that did not change into a good one."""
        live = {(o.supplier, o.product, o.unit): o for o in self.live.offers}
        best: tuple[float, str] | None = None
        for offer in self.data.offers:
            if offer.product != item.product:
                continue
            current = live.get((offer.supplier, offer.product, offer.unit))
            state = current.state if current else offer.state
            minor = current.price_minor if current else offer.price and offer.price.minor
            currency = current.currency if current else offer.price and offer.price.currency
            shop = self.suppliers[offer.supplier]
            above = percent(offer.product, offer.unit, minor, currency, shop.country)
            if state in OPEN and above is not None and (best is None or above < best[0]):
                best = (above, shop.name)
        if best:
            item.premium = best[0]
            words = premium_text(best[0])
            item.title = Text(
                en=f"{item.title.en}. Lowest open listing: {best[1]}, {words.en}",
                he=f"{item.title.he}. ההצעה הפתוחה הזולה ביותר: {best[1]}, {words.he}",
            )

    def _official_prices(self) -> list[MsrpRecord]:
        """The researched prices, with the newer ones that monitoring read."""
        records = list(self.data.msrp)
        for reading in self.live.msrp:
            if reading.unit is None:
                continue  # Nobody knows what it buys, so nothing is measured against it.
            place = [
                i
                for i, r in enumerate(records)
                if (r.product, r.region) == (reading.product, reading.region)
                and (r.unit == reading.unit or r.price is None)
            ]
            if not place:
                continue
            index = next((i for i in place if records[i].unit == reading.unit), place[0])
            if records[index].source.checked_at > reading.checked_at:
                continue
            per = 1 if reading.currency in ZERO_DECIMAL else 100
            records[index] = records[index].model_copy(
                update={
                    "unit": reading.unit,
                    "state": "published",
                    "price": Money(amount=reading.amount_minor / per, currency=reading.currency),
                    "tax_included": reading.tax_included,
                }
            )
        return records

    def _read_official(self, watch: Watch, source: SourceState, page: str) -> None:
        lines = read_lines(page)
        prints = {_fingerprint(line): line for line in lines}
        links = read_site_links(page, str(watch.url))
        codes = read_codes("\n".join(lines), official=True)
        known, known_links, known_codes = source.known, source.links, source.codes
        source.known = [*dict.fromkeys([*(known or []), *prints])][-KNOWN_LINES:]
        source.links = [*dict.fromkeys([*known_links, *links])][-KNOWN_LINES:]
        source.codes = [*dict.fromkeys([*known_codes, *codes])]
        if known is None:
            return
        added = [line for key, line in prints.items() if key not in known]
        if not added:
            return
        new_links = [link for link in links if link not in known_links]
        about = read_codes("\n".join(added), official=True)
        language = _edition(watch)
        # News and product pages of one edition tell the same story: only the first is urgent.
        elsewhere = {
            code
            for other in self.watched
            if other.id != watch.id
            and other.connector == "official_page"
            and language in (None, _edition(other))
            for code in self.state.sources.get(other.id, SourceState()).codes
        }
        new_codes = [c for c in codes if c not in known_codes and c not in elsewhere]
        if new_codes:
            names = ", ".join(new_codes)
            title = Text(
                en=f"{watch.name}: {names} appeared for the first time",
                he=f"{watch.name}: {names} הופיע לראשונה",
            )
        else:
            suffix = f" ({', '.join(about)})" if about else ""
            title = Text(
                en=f"{watch.name}: page updated{suffix}", he=f"{watch.name}: הדף עודכן{suffix}"
            )
        item = self._add(
            f"official:{watch.id}",
            kind="new_product" if new_codes else "official_update",
            title=title,
            url=new_links[0] if new_links else str(watch.url),
            source=watch.id,
            status="verified",
            priority=1 if new_codes else 2,
            language=language,
            codes=new_codes or about,
        )
        self.quotes[item.id] = "\n".join(added[:6])[: alerts.QUOTE_LIMIT]

    # ---------- Research ----------

    def _compare_dataset(self) -> None:
        """Turn what research added to the dataset since the last pass into news."""
        listings = {f"{o.supplier}/{o.product}/{o.unit}": o for o in self.data.offers}
        now = Seen(
            products=sorted(self.products),
            suppliers=sorted(self.suppliers),
            to_israel=sorted(s.id for s in self.data.suppliers if s.ships_to_israel),
            offers=sorted(listings),
            posts=sorted(p.id for p in self.data.posts),
        )
        before, self.state.dataset = self.state.dataset, now
        if before is None:
            return
        fresh_shops = [self.suppliers[i] for i in now.suppliers if i not in before.suppliers]
        fresh_offers = [listings[k] for k in now.offers if k not in before.offers]
        # Someone looking for sealed cases must hear of each one, whatever came with it.
        cases = [o for o in fresh_offers if o.unit == "booster_case"]
        for offer in cases:
            self._add_offer(offer)
        self._each_or_summary(
            [self.products[i] for i in now.products if i not in before.products],
            self._add_product,
            "new_product",
            Text(en="{n} products were added to the catalog", he="{n} מוצרים נוספו לקטלוג"),
            "products",
        )
        self._each_or_summary(
            fresh_shops,
            self._add_supplier,
            "new_supplier",
            Text(en="{n} shops and distributors were added", he="נוספו {n} חנויות ומפיצים"),
            "suppliers",
        )
        self._each_or_summary(
            [self.suppliers[i] for i in now.to_israel if i not in before.to_israel],
            self._add_israel,
            "israel_shipping",
            Text(
                en="{n} more shops are confirmed to ship to Israel",
                he="אושר משלוח לישראל בעוד {n} חנויות",
            ),
            "suppliers?israel=1",
        )
        self._each_or_summary(
            [o for o in fresh_offers if o not in cases],
            self._add_offer,
            "new_listing",
            Text(en="{n} new listings were found", he="נמצאו {n} הצעות חדשות"),
            "prices",
        )
        if before.posts is not None:
            self._each_or_summary(
                [p for p in self.data.posts if p.id not in before.posts],
                self._add_post,
                "social_post",
                Text(en="{n} social media posts were collected", he="נאספו {n} פוסטים מרשתות"),
                "feed",
            )

    def _each_or_summary(
        self, records: list, add: Callable, kind: Kind, summary: Text, page: str
    ) -> None:
        """Research comes in batches. A few records are told one by one, a batch in one line."""
        if len(records) <= BULK:
            for record in records:
                add(record)
            return
        n = len(records)
        self._add(
            f"batch:{kind}",
            kind=kind,
            title=Text(en=summary.en.format(n=n), he=summary.he.format(n=n)),
            url=f"{alerts.SITE}#/{page}",
            source="dataset",
            status="unverified",
            priority=2,
        )

    def _add_product(self, product: Product) -> None:
        label = " ".join(filter(None, (product.code, product.name)))
        edition = {
            "en": Text(en="English edition", he="מהדורה אנגלית"),
            "ja": Text(en="Japanese edition", he="מהדורה יפנית"),
        }[product.language]
        self._add(
            f"product:{product.id}",
            kind="new_product",
            title=Text(
                en=f"New in the catalog: {label} ({edition.en})",
                he=f"חדש בקטלוג: {label} ({edition.he})",
            ),
            url=str(product.official_url or product.sources[0].url),
            source="dataset",
            status=product.status,
            priority=2,
            product=product.id,
            language=product.language,
            codes=[product.code] if product.code else [],
        )

    def _add_supplier(self, supplier: Supplier) -> None:
        self._add(
            f"supplier:{supplier.id}",
            kind="new_supplier",
            title=Text(en=f"New shop: {supplier.name}", he=f"חנות חדשה: {supplier.name}"),
            url=str(supplier.website or supplier.claims[0].url),
            source="dataset",
            status="unverified",
            priority=2 if supplier.naruto_listed else 3,
            supplier=supplier.id,
            country=supplier.country,
        )

    def _add_israel(self, supplier: Supplier) -> None:
        self._add(
            f"israel:{supplier.id}",
            kind="israel_shipping",
            title=Text(
                en=f"{supplier.name} is confirmed to ship to Israel",
                he=f"{supplier.name}: אושר משלוח לישראל",
            ),
            url=str(supplier.website or supplier.claims[0].url),
            source="dataset",
            status="unverified",
            priority=2,
            supplier=supplier.id,
            country=supplier.country,
        )

    def _add_offer(self, offer: Offer) -> None:
        product, supplier = self.products[offer.product], self.suppliers[offer.supplier]
        price = money(offer.price.minor, offer.price.currency) if offer.price else None
        suffix = f", {price}" if price else ""
        code = product.code or product.name
        plain = offer.unit.replace("_", " ")
        unit = UNITS.get(offer.unit, Text(en=plain, he=plain))
        self._add(
            f"found:{offer.supplier}/{offer.product}/{offer.unit}",
            kind="new_listing",
            title=Text(
                en=f"New listing at {supplier.name}: {code} {unit.en}{suffix}",
                he=f"הצעה חדשה ב-{supplier.name}: {code} {unit.he}{suffix}",
            ),
            url=str(offer.url),
            source="dataset",
            status=offer.status,
            priority=1 if offer.unit == "booster_case" else 2,
            product=offer.product,
            supplier=offer.supplier,
            unit=offer.unit,
            language=product.language,
            country=supplier.country,
            state=offer.state,
            price_minor=offer.price.minor if offer.price else None,
            currency=offer.price.currency if offer.price else None,
        )

    def _add_post(self, post: Post) -> None:
        """A post research collected. The title is our own summary, never the post's text."""
        product = self.products.get(post.products[0]) if len(post.products) == 1 else None
        channel = next(c for c in self.data.channels if c.id == post.channel)
        buyable = post.kind in ("preorder", "interest_list", "allocation", "restock")
        soon = post.deadline is not None and 0 <= (post.deadline - self.now.date()).days <= 3
        self._add(
            f"post:{post.id}",
            kind="social_post",
            title=Text(en=post.summary.en, he=post.summary.he),
            url=str(post.url),
            source="dataset",
            status=post.status,
            priority=1 if buyable and (soon or post.unit == "booster_case") else 2,
            product=product.id if product else None,
            supplier=channel.supplier,
            unit=post.unit,
            language=product.language if product else None,
            country=channel.country,
            codes=[c for i in post.products if (c := self.products[i].code)],
            price_minor=post.price.minor if post.price else None,
            currency=post.price.currency if post.price else None,
            due=post.deadline,
        )

    def _remind(self) -> None:
        today = self.now.astimezone(ZoneInfo("Asia/Jerusalem")).date()
        keep: list[str] = []
        for dated in [*map(_from_event, self.data.events), *map(self._from_post, self.data.posts)]:
            for moment, day in dated.moments:
                left = (day - today).days
                stage = min((d for d in DEADLINE_DAYS if left <= d), default=None)
                if left < 0 or stage is None:
                    continue
                keys = [f"{dated.id}:{moment}:{day}:{d}" for d in DEADLINE_DAYS if d >= stage]
                due = keys[-1] not in self.state.reminded
                keep += keys
                if due:
                    self._remind_of(dated, moment, day, left)
        self.state.reminded = keep

    def _from_post(self, post: Post) -> "Dated":
        names = ", ".join(self.products[i].code or self.products[i].name for i in post.products)
        plain = (post.unit or "").replace("_", " ")
        unit = UNITS.get(post.unit or "", Text(en=plain, he=plain))
        channel = next(c.name for c in self.data.channels if c.id == post.channel)
        product = self.products[post.products[0]] if len(post.products) == 1 else None
        return Dated(
            id=f"post:{post.id}",
            title=Text(
                en=" ".join(filter(None, (names, unit.en, f"({channel})"))),
                he=" ".join(filter(None, (names, unit.he, f"({channel})"))),
            ),
            url=str(post.url),
            status=post.status,
            language=product.language if product else None,
            moments=[("deadline", post.deadline)] if post.deadline else [],
            product=product.id if product else None,
            unit=post.unit,
        )

    def _remind_of(self, dated: "Dated", moment: str, day: date, left: int) -> None:
        when = days_left(left)
        verb = {
            "opens": Text(en="opens", he="נפתח"),
            "closes": Text(en="closes", he="נסגר"),
            "deadline": Text(en="deadline", he="מועד אחרון"),
            "release": Text(en="release", he="יציאה"),
        }[moment]
        self._add(
            f"event:{dated.id}:{moment}:{left}",
            kind="deadline",
            title=Text(
                en=f"{dated.title.en}: {verb.en} {when.en}",
                he=f"{dated.title.he}: {verb.he} {when.he}",
            ),
            url=dated.url,
            source="dataset",
            status=dated.status,
            priority=1 if left <= 3 and moment != "release" else 2,
            product=dated.product,
            unit=dated.unit,
            language=dated.language,
            due=day,
        )

    # ---------- Opportunities and the daily report ----------

    def review(
        self,
        files: daily.Files,
        settings: AgentSettings,
        ratings: dict[str, Rating],
        *,
        report_now: bool = False,
    ) -> run_log.Run:
        """Rank what is open, log what changed, and write the report when its hour has come."""
        told = len(self.found)
        self.state.rates = dict(self.rates()) or self.state.rates
        data = self.data.model_copy(update={"msrp": self._official_prices()})
        ranking = Ranking(
            data,
            settings,
            self.now,
            current=daily.current_offers(self.live.offers),
            ratings=ratings,
            rates=self.state.rates,
            before=files.opportunities,
        )
        ranked = ranking.rank()
        before, now = self.state.snapshot, daily.snapshot(data, ranked, ratings)
        changes = daily.compare(before, now, data, ranked, self.now) if before else []
        files.opportunities, self.state.snapshot = ranked, now
        files.changes.items = [*changes, *files.changes.items][: daily.KEEP_CHANGES]

        for item in ranked.items if before else []:
            was = before.opportunities.get(item.id) if before else None
            if item.tier == "hot" and (was is None or was.tier != "hot"):
                self._add_opportunity(item)
        self._miss_research(files.runs, settings)

        clock = settings.report.daily_at
        if before and (report_now or daily.report_due(files.index, clock, self.now)):
            feed = [*self.found, *self.live.feed]
            since = daily.report_since(files.index, self.now)
            report = daily.build_report(
                data, ranked, files.changes.items, feed, files.runs, settings, since, self.now
            )
            daily.file_report(files, report)
            if settings.report.send:
                self._add_report(report)
        self.live.feed = [*reversed(self.found[told:]), *self.live.feed][:FEED_SIZE]

        failed = [w for w in self.read if self.state.sources[w.id].last_error]
        fresh = [c for c in changes if c.field == "added"]
        return run_log.Run(
            id="pending",
            agent="monitor",
            started_at=self.now,
            finished_at=max(self.now, datetime.now(UTC)),
            status="partial" if failed else "ok",
            trigger="manual",
            sources_checked=len(self.read),
            sources_failed=len(failed),
            new_suppliers=sum(c.record == "supplier" for c in fresh),
            new_opportunities=sum(c.record == "opportunity" for c in fresh),
            records_updated=len({(c.record, c.ref) for c in changes if c.field != "added"}),
            duplicates_prevented=sum(
                max(0, state.also_at - before.opportunities[ref].also_at)
                for ref, state in now.opportunities.items()
                if ref in before.opportunities
            )
            if before
            else 0,
            errors=[
                run_log.Failure(
                    source=w.name,
                    message=(self.state.sources[w.id].last_error or "")[:300],
                    url=str(w.url),
                )
                for w in failed
            ],
        )

    def _add_opportunity(self, item: Opportunity) -> None:
        name = daily.label(item, self.data)
        why = ", ".join(WHY[factor].en for factor in reasons(item)[:4])
        why_he = ", ".join(WHY[factor].he for factor in reasons(item)[:4])
        supplier = self.suppliers.get(item.supplier or "")
        self._add(
            f"opportunity:{item.id}",
            kind="opportunity",
            title=Text(
                en=f"Strong opportunity, {item.score} of 100: {name.en} ({why})",
                he=f"הזדמנות חזקה, {item.score} מתוך 100: {name.he} ({why_he})",
            ),
            url=item.url,
            source="dataset",
            status=item.status,
            priority=1,
            product=item.product,
            supplier=item.supplier,
            unit=item.unit,
            language=item.language,
            country=item.country,
            state=item.state,
            price_minor=item.price_minor,
            currency=item.currency,
            premium=item.premium,
            due=item.deadline,
            wholesale=bool(supplier and supplier.wholesale),
        )

    def _add_report(self, report: daily.Report) -> None:
        self._add(
            f"report:{report.date}",
            kind="daily_report",
            title=daily.report_text(report),
            url=f"{alerts.SITE}#/reports",
            source="dataset",
            status="verified",
            priority=2,
        )

    def _miss_research(self, runs: run_log.Runs, settings: AgentSettings) -> None:
        """Say once a day that the daily research did not run. It cannot say so itself."""
        last, today = runs.latest("research"), self.now.astimezone(ZONE).date()
        if settings.research.paused or last is None or self.state.research_missed == today:
            return
        if self.now - last.started_at > run_log.RESEARCH_LATE:
            self.state.research_missed = today
            self._add(
                f"research:{today}",
                kind="source_problem",
                title=Text(
                    en="The daily research did not run on time",
                    he="המחקר היומי לא רץ בזמן",
                ),
                url=f"{alerts.SITE}#/agents",
                source="research",
                status="verified",
                priority=2,
            )

    # ---------- Results ----------

    def _publish(self) -> None:
        watched = {
            (w.offer.supplier, w.offer.product, w.offer.unit): w for w in self.watched if w.offer
        }
        self.live.history = [
            h for h in self.live.history if (h.supplier, h.product, h.unit) in watched
        ]
        self.live.offers = []
        for history in self.live.history:
            source = self.state.sources[watched[history.supplier, history.product, history.unit].id]
            if source.last_checked_at:
                last = history.points[-1].model_dump(exclude={"at"})
                self.live.offers.append(
                    CurrentOffer(
                        **history.model_dump(exclude={"points"}),
                        **last,
                        checked_at=source.last_checked_at,
                    )
                )
        self.live.sources = [
            SourceHealth(
                watch=watch.id,
                name=watch.name,
                kind=watch.kind,
                url=str(watch.url),
                every_minutes=watch.every_minutes,
                health="failing"
                if source.failures
                else "ok"
                if source.last_checked_at
                else "waiting",
                **source.model_dump(
                    include={"last_checked_at", "last_error", "failures", "next_run_at"}
                ),
            )
            for watch in self.watched
            for source in [self.state.sources[watch.id]]
        ]
        self.live.feed = [*reversed(self.found), *self.live.feed][:FEED_SIZE]
        self.live.problems = self._problems(watched)

    def _problems(self, watched: dict[tuple[str, str, str], Watch]) -> list[Problem]:
        problems = []
        for offer in self.data.offers:
            key = (offer.supplier, offer.product, offer.unit)
            record = "/".join(key)
            url = str(offer.url)
            current = next(
                (o for o in self.live.offers if (o.supplier, o.product, o.unit) == key), None
            )
            if current and offer.url == watched[key].url:
                price = (offer.price.minor, offer.price.currency) if offer.price else (None, None)
                if current.price_minor and price != (current.price_minor, current.currency):
                    problems.append(
                        Problem(
                            kind="price_differs", record=record, url=url, since=current.checked_at
                        )
                    )
            elif self.now - offer.checked_at > STALE_AFTER:
                problems.append(
                    Problem(kind="stale_price", record=record, url=url, since=offer.checked_at)
                )
        for watch in self.watched:
            source = self.state.sources[watch.id]
            if source.last_status in (404, 410):
                since = source.last_checked_at or self.now
                problems.append(
                    Problem(kind="page_gone", record=watch.id, url=str(watch.url), since=since)
                )
        for event in self.data.events:
            end = event.end or event.start
            if end < self.now.date():
                since = datetime(end.year, end.month, end.day, tzinfo=UTC)
                problems.append(
                    Problem(
                        kind="event_passed", record=event.id, url=str(event.source.url), since=since
                    )
                )
        return problems


def _alternate(watched: list[Watch]) -> list[Watch]:
    """Take sites in turn, so the pause between two requests to one is spent on the others."""
    turns: dict[str, int] = {}
    order = []
    for watch in watched:
        turn = turns[watch.url.host or ""] = turns.get(watch.url.host or "", 0) + 1
        order.append((turn, watch))
    return [watch for _, watch in sorted(order, key=lambda pair: pair[0])]


def _edition(watch: Watch) -> Literal["en", "ja"] | None:
    """The edition a Bandai page is about. English in Asia is the English edition too."""
    path = watch.url.path or ""
    return "ja" if path.startswith("/jp/") else "en" if "en/" in path else None


@dataclass(frozen=True)
class Dated:
    """Anything with a day worth a reminder."""

    id: str
    title: Text
    url: str
    status: str
    language: str | None
    moments: list[tuple[str, date]]
    product: str | None = None
    unit: str | None = None


def _from_event(event: Event) -> Dated:
    moments = []
    if event.kind == "sale":
        moments = [("opens", event.start), *([("closes", event.end)] if event.end else [])]
    elif event.kind in ("deadline", "release"):
        moments = [(event.kind, event.start)]
    return Dated(
        id=event.id,
        title=Text(en=event.title, he=_hebrew().get(event.title, event.title)),
        url=str(event.source.url),
        status=event.status,
        language=event.language,
        moments=moments,
    )


@cache
def _hebrew() -> dict[str, str]:
    """The site's translations of the dataset's own English."""
    return json.loads((DATA_DIR / "he.json").read_text(encoding="utf-8"))


def _same_site(website, url) -> bool:
    return website is not None and (website.host or "").removeprefix("www.") == (
        url.host or ""
    ).removeprefix("www.")


def _fingerprint(line: str) -> str:
    return hashlib.sha256(line.encode()).hexdigest()[:12]


# ---------- Notifications ----------


def notify(
    run: Pass, env: dict[str, str], client: httpx.Client, *, test: bool, problems: list[str]
) -> None:
    """Send to each channel that has its secrets, and record honestly what happened."""
    senders = alerts.configured(env, client)
    earlier = {c.channel: c for c in run.live.channels}
    channels = {
        name: earlier.get(name, Channel(channel=name, configured=False)) for name in alerts.CHANNELS
    }
    for name, channel in channels.items():
        channel.configured = name in senders
        if not channel.configured:
            channel.last_error = None
    run.live.channels = [*channels.values()]
    run.state.pending = {k: v for k, v in run.state.pending.items() if k in senders}

    if test and "telegram" not in senders:
        try:
            if alerts.answer_telegram_newcomers(env, client):
                log.info("telegram: the bot sent each chat its id; save yours as TELEGRAM_CHAT_ID")
        except alerts.AlertError as error:
            problems.append(f"telegram: {error}")
    try:
        settings = alerts.read_settings(env)
    except alerts.AlertError as error:
        # Alerts matter more than their settings, so fall back to the defaults.
        problems.append(str(error))
        settings = alerts.Settings()

    rates = run.rates
    by_id = {item.id: item for item in run.live.feed}
    for name, send in senders.items():
        channel = channels[name]
        if test:
            channel.last_test_at = run.now
            try:
                send(alerts.test_message(settings.language))
                channel.last_error = None
                log.info("%s: test message sent", name)
            except alerts.AlertError as error:
                channel.last_error = str(error)
                problems.append(f"{name}: {error}")
                continue
        waiting = [*run.state.pending.get(name, []), *(item.id for item in run.found)]
        items = [
            by_id[i] for i in waiting if i in by_id and run.now - by_id[i].found_at < PENDING_FOR
        ]
        outcome = alerts.deliver(name, send, items, settings, run.quotes, rates, run.now)
        run.state.pending[name] = outcome.pending
        if outcome.error:
            channel.last_error = outcome.error
            problems.append(f"{name}: {outcome.error}")
        elif outcome.sent:
            channel.last_error, channel.last_sent_at = None, run.now
            log.info("%s: sent", name)


def credibility_ratings(data: Dataset, now: datetime) -> dict[str, Rating]:
    found = {s.id: credibility(data, s.id, now) for s in data.suppliers}
    return {name: Rating(each.score, each.band) for name, each in found.items()}


def _rates_once(client: httpx.Client):
    """Exchange rates, asked for only when a price limit needs them."""
    table: dict[str, float] | None = None

    def rates() -> dict[str, float]:
        nonlocal table
        if table is None:
            try:
                rows = client.get("https://api.frankfurter.dev/v2/rates?base=ILS").json()
                table = {row["quote"]: float(row["rate"]) for row in rows}
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                table = {}
        return table

    return rates


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # These log full addresses, and some addresses hold a token.
    for name in ("httpx", "httpcore", "urllib3", "pywebpush"):
        logging.getLogger(name).setLevel(logging.ERROR)
    directory = Path(sys.argv[1])
    data = read_dataset()
    if found := find_problems(data):
        raise SystemExit("\n".join(found))
    live, state = load(directory)
    settings, files, env = read_settings(), daily.Files.load(directory), dict(os.environ)
    if told := env.get("RESEARCH_RUN", "").strip():
        research = run_log.Run.model_validate_json(told)
        if research.agent != "research":
            raise SystemExit("RESEARCH_RUN must describe a run of the research agent")
        files.runs.add(research)
    if settings.monitor.paused:
        files.runs.describe(settings, datetime.now(UTC))
        files.store()
        log.info("paused in data/agent.json: no page was read")
        return 0
    hosts = {w.url.host for w in data.watch if w.allowed and w.publish and w.url.host}
    problems: list[str] = []
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        run = Pass(
            data, live, state, Fetcher(client, hosts), datetime.now(UTC), _rates_once(client)
        )
        run.run()
        record = run.review(
            files,
            settings,
            credibility_ratings(data, run.now),
            report_now=env.get("REPORT_NOW") == "true",
        )
        files.runs.add(record.model_copy(update=run_log.identity(env)))
        files.runs.describe(settings, datetime.now(UTC))
        test = os.environ.get("TEST_NOTIFICATION") == "true"
        notify(run, alerts.environment(), client, test=test, problems=problems)
    store(directory, run.live, run.state)
    files.store()
    ok = sum(s.health == "ok" for s in run.live.sources)
    log.info("%d of %d pages read, %d new", ok, len(run.live.sources), len(run.found))
    for problem in problems:
        print(f"::warning::{problem}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
