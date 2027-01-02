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
import time
from collections import Counter
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, timedelta
from functools import cache
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel import alerts, cards, daily, discord, outbox, rhythm, shipping, social
from ntintel import health as system
from ntintel import runs as run_log
from ntintel.agent import Intervals, read_settings
from ntintel.connectors import (
    OPEN,
    ZERO_DECIMAL,
    Listing,
    NothingStated,
    Unreadable,
    cart_is_closed,
    is_blocked,
    is_other_page,
    last_stated,
    product_slug,
    read_codes,
    read_game_links,
    read_lines,
    read_listing,
    read_newest_products,
    read_product_links,
    read_site_links,
    read_sitemap_products,
    read_sold_out,
    says_sold_out,
)
from ntintel.credibility import RULES, assess, open_risks
from ntintel.dataset import (
    Dataset,
    Event,
    Offer,
    Post,
    Product,
    Supplier,
    Watch,
    WatchedOffer,
    comes_later,
    find_problems,
    read_dataset,
)
from ntintel.evidence import matched
from ntintel.fetch import Fetcher, FetchError, Unchanged
from ntintel.games import GAME, data_file, read_games
from ntintel.history import Facts
from ntintel.hot import CREDIBLE_SHOP, premium_of, refused
from ntintel.identity import Sought, identify
from ntintel.items import UNITS, Item, Kind, Text, days_left, listing_title, money, premium_text
from ntintel.monitor import Change, describe_change, settle
from ntintel.msrp import (
    OfficialPrice,
    OfficialReading,
    merge_readings,
    note_reading,
    of_another_edition,
    premium,
    read_official_prices,
)
from ntintel.opportunities import Opportunity, Rating
from ntintel.radar_priority import prioritize
from ntintel.runs import EVERY_MINUTES
from ntintel.sentinel import rotate
from ntintel.shipping import Laid
from ntintel.sites import Sites
from ntintel.trust import Trust
from ntintel.value import priced_as_one

EARLY = timedelta(minutes=10)  # a pass may come a little early; do not skip a whole turn for it
MAX_BACKOFF = timedelta(hours=24)
# A short pass between two whole ones reads only a few pages, so it asks no shop for much.
QUICK_PAGES = 16  # of Shopify's shops, and as many of the others
QUICK_OF_A_SHOP = 3
# Then it stops reading: quick.yml ends a pass at 150, before it is published. The other games have
# less, because Naruto's next short pass waits for them.
QUICK_SECONDS = 75 if GAME.id == "naruto" else 45
# A whole pass stops reading too: monitor.yml ends another game's pass at 240, and with it all that
# the pass read.
WHOLE_SECONDS = 420 if GAME.id == "naruto" else 170
QUICK_AFTER_NEWS = (
    15  # seconds a short pass still reads once a sale opened, so its news leaves soon
)
QUICK_EARLY = timedelta(minutes=2)  # a whole pass in between must not cost a page its turn
SHARED_MINUTES = 5  # Shopify counts all requests from GitHub together, so its shops are asked less
QUICK_LASTS = timedelta(hours=1)  # without a short pass for so long, none is counted on
FEED_SIZE = 300
HISTORY_POINTS = 500
MEASURED = 5  # good readings, from which the real pace of a page is worked out
# An offer counts as watched while its page was read well within three turns of it, and at any rate
# within a day. A slower page has until its last reading is too old to rely on.
TURNS, WATCHED, WATCHED_MOST = 3, timedelta(hours=24), timedelta(hours=36)
GONE_AFTER = timedelta(hours=1)  # between two answers that a page does not exist
KNOWN_LINES = 3000
PENDING_FOR = timedelta(days=3)  # older news is no longer worth a notification
STALE_AFTER = timedelta(days=7)
# Of all shops together, in one pass. The games are read one after another from one address.
SHOP_PAGES = 28 if GAME.id == "naruto" else 10
TURN_PAGES = 20  # of another game, when it is its turn to ask Shopify first
# In one of so many passes another game asks Shopify first, and Naruto leaves it alone. Naruto
# matters most to the user: with every second whole pass given up, its pages were read too late.
# Its awaited pages come again with the next short pass, three minutes later. Without short passes
# they would wait for half an hour, so Naruto then gives up fewer turns.
EVERY_TURN = {"whole": 4, "quick": 6, "whole_alone": 6}
OTHERS_SHARE = 3  # one in so many turns is for pages that are not urgent
ASKED_AGAIN = 8  # refused pages in one pass, most of them last and only where Shopify answers
AGAIN_FIRST = 2  # of them, those that waited longest come before the other pages
LATER = timedelta(hours=6)  # what a page of cards that are not in English lets others go first
SITEMAPS = 4  # in one pass, after everything else: Shopify must not refuse the stock pages for them
SITEMAP_AFTER = 2  # pages of Shopify in a short pass, which show that it answers this machine
SLOW_DOWN_AFTER = 3  # "too many requests" in one pass
SHOPIFY = re.compile(r"/(products|collections|policies|pages)/|/meta\.json$")  # its addresses
JUMP = (0.6, 1.6)  # of the last price. Outside of it one reading is not enough
HELD_ALIKE = 0.1  # so near to the first reading the second has to be
SALE_OPENED = ("preorder_open", "restock")
CLOSED = ("announced", "interest_list", "sold_out")  # nothing can be ordered
READ_WHOLE = timedelta(hours=24)
SECOND_LOOK = timedelta(minutes=10)  # at a price or at official news that was read once
PROBLEM_AFTER = 5  # failures in a row
GONE = (404, 410)
CLOCKS_DIFFER = timedelta(minutes=2)
DEADLINE_DAYS = (14, 3, 1, 0)
JUST_OPENED = timedelta(hours=2)  # later than this it is no news that a sale opened
ISRAEL = ZoneInfo("Asia/Jerusalem")
# What makes a new line on Bandai's pages worth a message of its own, in the order it is named.
SUBJECTS = (
    (Text(en="price", he="מחיר"), r"\bprices?\b|\bmsrp\b|価格|價格|售價|定価"),
    (
        Text(en="release date", he="מועד יציאה"),
        r"\breleas(e|es|ed|ing)\b|\bon sale\b|\bpostpone|\bdelay|発売|發售|延期",
    ),
    (
        Text(en="orders and supply", he="הזמנות והקצאה"),
        r"\bpre-?orders?\b|\ballocat|\breprint|\brestock|\blottery\b|\bpurchase limit"
        r"|予約|抽選|再販|受注|預購|抽選|再版",
    ),
)
BULK = 5  # more new records of one kind than this become one line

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
    offer: WatchedOffer | None = Field(default=None, exclude_if=lambda value: value is None)
    status_reliable: bool | None = Field(default=None, exclude_if=lambda value: value is None)
    # How often it was really read well lately. `every_minutes` is only the aim.
    measured_minutes: int | None = Field(default=None, exclude_if=lambda value: value is None)


class CurrentOffer(Model):
    supplier: str
    product: str
    unit: str
    state: str
    price_minor: int | None
    currency: str | None
    checked_at: AwareDatetime
    # What was said before, where this reading or the one before it says nothing of the stock.
    stated: str | None = Field(default=None, exclude_if=lambda value: value is None)
    # Percent below what its pieces cost at this shop, so far that the page's price is of something
    # smaller. Then the offer has no price.
    too_low: int | None = Field(default=None, exclude_if=lambda value: value is None)
    # Its page is still read, and was read well not long ago.
    lately: bool = Field(default=True, exclude_if=lambda value: value)
    gone_at: AwareDatetime | None = Field(default=None, exclude_if=lambda value: value is None)


class Point(Model):
    at: AwareDatetime
    state: str
    price_minor: int | None
    currency: str | None
    raw: str | None = Field(default=None, exclude_if=lambda value: value is None)  # see evidence.py


class History(Model):
    supplier: str
    product: str
    unit: str
    points: list[Point]
    too_low: int | None = Field(default=None, exclude_if=lambda value: value is None)


class Channel(Model):
    channel: str
    configured: bool
    last_sent_at: AwareDatetime | None = None
    last_test_at: AwareDatetime | None = None
    last_error: str | None = None


class Problem(Model):
    """Something in the data that needs a second look."""

    kind: Literal[
        "stale_price",
        "price_differs",
        "page_gone",
        "event_passed",
        "shipping_differs",  # the checkout says otherwise than the shop's own page
        "shipping_page_changed",  # its lines about shipping, which a person or research must read
    ]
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
    health: system.Health | None = None
    msrp: list[OfficialReading] = []
    shipping: list[Laid] = []  # newer than data/suppliers.json


class Held(Model):
    """A price so far from the last one that it waits for a second reading."""

    at: AwareDatetime
    state: str
    price_minor: int
    currency: str


class SourceState(Model):
    next_run_at: AwareDatetime | None = None
    last_attempt_at: AwareDatetime | None = None
    last_checked_at: AwareDatetime | None = None
    read_whole_at: AwareDatetime | None = None
    last_error: str | None = None
    last_status: int | None = None
    failures: int = 0
    known: list[str] | None = None  # fingerprints or slugs; None before the first reading
    links: list[str] = []
    codes: list[str] = []
    # Of a page about shipping. An answer counts once it was read twice in a row.
    candidate: list[str] | None = None
    agreed_at: AwareDatetime | None = None  # when `known` was last read
    changed_at: AwareDatetime | None = None
    changed: list[str] = []  # what the changed lines are about
    sold_out: list[str] | None = None  # slugs that a list marked, when it was last read
    hinted: bool = False  # a list showed that this product's page may have changed
    held: Held | None = Field(default=None, exclude_if=lambda value: value is None)
    # Of an official page: the lines when it was last read, and those that were read only once.
    shown: list[str] | None = Field(default=None, exclude_if=lambda value: value is None)
    once: list[str] = Field(default=[], exclude_if=lambda value: not value)
    read_at: list[AwareDatetime] = []  # the last good readings, the oldest first
    gone_since: AwareDatetime | None = None  # the shop answers that there is no such page
    gone_at: AwareDatetime | None = None  # it said so again, long enough after the first time


class DoubtedRate(Model):
    """A rate far from the last one, until it has stayed there."""

    rate: float
    since: date


class Seen(Model):
    """The dataset as the last pass saw it, to notice what research added."""

    products: list[str] = []
    suppliers: list[str] = []
    offers: list[str] = []
    posts: list[str] | None = None  # None in files from before posts were followed


class Told(Model):
    tier: str
    at: AwareDatetime
    lost: bool = False  # and it was told that it is hot no longer


class GoodPrice(Model):
    price_minor: int
    currency: str | None


class Shown(Model):
    price_minor: int | None
    currency: str | None
    at: AwareDatetime


class Round(Model):
    """The last round-up, and what was read since."""

    sent_at: AwareDatetime | None = None
    read: int = 0
    failed: int = 0


class State(Model):
    version: Literal[1] = 1
    sources: dict[str, SourceState] = {}
    dataset: Seen | None = None
    reminded: list[str] = []
    pending: dict[str, list[str]] = {}
    facts: Facts | None = None  # as the last pass knew them; None before they were followed
    pace: dict[str, float] = {}  # by watch: how much longer or shorter than usual it waits
    told: dict[str, Told] = {}  # by opportunity: the last message about it
    round: Round | None = None
    quick: list[str] = []  # the watches of the short passes, the most awaited first
    quick_at: AwareDatetime | None = None
    # Shopify answers a machine a few times and then refuses it. So the games take turns at asking
    # its shops first. How many whole and short passes there were, and whose turn the last one was.
    turns: dict[str, int] = {}
    turn: str | None = None
    host_retry_at: dict[str, AwareDatetime] = Field(
        default_factory=dict, exclude_if=lambda hosts: not hosts
    )
    shown: dict[str, Shown] = {}  # by offer: the last message that it opened or got cheaper
    good: dict[str, GoodPrice] = {}  # by opportunity still open: the price that was told
    etags: dict[str, str] = {}  # by address, so that an unchanged page is not sent again
    rates: dict[str, float] = {}  # the last ones received, for when the service is down
    rates_on: date | None = None  # the day they are of, and who gave them
    rates_from: str | None = None
    rates_doubted: dict[str, DoubtedRate] = Field(default={}, exclude_if=lambda value: not value)
    deliveries: list[system.Delivery] = []
    discord_after: str | None = None  # the last message read in the owner's own channel
    research_missed: date | None = None  # the last day its absence was reported
    rules: str | None = None  # by which the last pass judged, see rules.py
    records: dict[str, str] = {}  # of each supplier, a digest of what was written about it then
    # Shops whose good score came with our own rules, which is no news.
    raised: list[str] = Field(default=[], exclude_if=lambda shops: not shops)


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
    run_log.write(directory / "live.json", live)
    run_log.write(directory / "state.json", state)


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
        shop_pages: int | None = None,
        patience: int = SLOW_DOWN_AFTER,
        of_a_shop: int | None = None,
        intervals: Intervals | None = None,
        quick: bool = False,
        radar_priority: str = "",
        sentinel: bool = False,
        habits: rhythm.Rhythm | None = None,
    ) -> None:
        self.habits = habits or rhythm.Rhythm()
        self.quick = quick
        self.sentinel = sentinel
        if sentinel:
            state.host_retry_at = {h: at for h, at in state.host_retry_at.items() if at > now}
        self.radar_priority = radar_priority
        self.intervals = intervals or Intervals()
        self.data = data
        self.shop_pages = shop_pages  # how many a pass may read; the others wait for the next
        self.of_a_shop = of_a_shop  # the most pages of one shop on Shopify in a whole pass
        self.patience = patience  # refusals by Shopify before its other shops are left alone
        self.state = state
        self.fetcher = fetcher
        self.rates = rates
        self.now = now
        self.live = live.model_copy(deep=True) if live else Live(ran_at=now)
        if quick:
            state.quick_at = now
        else:  # Only whole passes show that the monitoring works.
            self.live.ran_at = now
        self.live.every_minutes = EVERY_MINUTES
        self._take_back_editions()
        self._take_back_case_prices()
        self.found: list[Item] = []
        self.quotes: dict[str, str] = {}  # private: goes into messages, never into a file
        self.products = {p.id: p for p in data.products}
        self.suppliers = {s.id: s for s in data.suppliers}
        # A page that was just added has no state yet. It waits for a whole pass to read it first.
        self.watched = [
            w
            for w in data.watch
            if w.allowed and w.publish and (not quick or w.id in state.sources)
        ]
        self.shops = {  # by website, also for the pages that are not about one offer
            **{
                (s.website.host or "").removeprefix("www."): s.id
                for s in data.suppliers
                if s.website
            },
            **{
                (w.url.host or "").removeprefix("www."): w.offer.supplier
                for w in data.watch
                if w.offer
            },
        }
        self.shipping_differs: list[str] = []
        self.read: list[Watch] = []  # tried in this pass
        self.pages: dict[str, str | Exception] = {}  # by address, for this pass only
        self.seconds: dict[str, float] = {}  # how long each of them took
        self.seconds_left = QUICK_SECONDS if quick else WHOLE_SECONDS

    def _take_back_editions(self) -> None:
        """On 24 December 2026 the price on an English page was once read as the price of the
        Japanese edition, whose page has the same path on another site. The Japanese prices
        were then told as news without their unit, though research already had them."""
        known = {(r.product, r.price.minor, r.price.currency) for r in self.data.msrp if r.price}

        def wrong(reading: OfficialReading) -> bool:
            if reading.unit is None:
                return (reading.product, reading.amount_minor, reading.currency) in known
            urls = [reading.url, *(h.url for h in reading.history)]
            return any(of_another_edition(self.data.msrp, reading.product, u) for u in urls)

        self.live.msrp = [r for r in self.live.msrp if not wrong(r)]
        self.live.feed = [
            i
            for i in self.live.feed
            if not (i.kind == "msrp_changed" and i.previous_price_minor is None)
            and not (
                i.kind == "msrp_published"
                and i.unit is None
                and (i.product, i.price_minor, i.currency) in known
            )
        ]

    def _take_back_case_prices(self) -> None:
        """Where the price that was read for a case is that of one of its pieces."""
        for history in self.live.history:
            for point in history.points:
                if low := self._too_low(history, point.price_minor, point.currency, point.at):
                    if point is history.points[-1]:
                        history.too_low = low
                    point.price_minor = point.currency = None

    def _too_low(
        self,
        about: WatchedOffer | History,
        minor: int | None,
        currency: str | None,
        at: datetime | None = None,
    ) -> int | None:
        """See `priced_as_one` in value.py. An earlier price is held against what the pieces cost
        `at` that time, because a mistake about them now says nothing of it."""
        singles = {}
        for other in self.live.history:
            if (other.supplier, other.product) == (about.supplier, about.product):
                priced = [p for p in other.points if p.price_minor]
                then = [p for p in priced if at is None or p.at <= at] or priced[:1]
                last = then[-1] if then else None
                if last and last.currency == currency:
                    singles[other.unit] = last.price_minor
        product = next((p for p in self.data.products if p.id == about.product), None)
        return priced_as_one(product, about.unit, minor, singles) if product else None

    def run(self) -> None:
        until, silent = time.monotonic() + self.seconds_left, set()
        for watch in self._due_quickly() if self.quick else self._due():
            if time.monotonic() > until:
                log.info("out of time: the rest is left for the next pass")
                break
            if self._cooling(watch):
                continue
            if self.quick and watch.url.host in silent:
                continue  # Its other page would only cost the same wait again.
            asks_shopify = watch.connector == "product_sitemap" or (
                _marks_sold_out(watch) and _shares_a_limit(watch)
            )
            if self.quick and asks_shopify and not self._shopify_answers():
                continue  # Read only on a machine that Shopify answers.
            if not (_shares_a_limit(watch) and self.told_to_slow_down()):
                source, known = self.state.sources[watch.id], len(self.found)
                self._check(watch, source)
                if self.quick and any(i.kind in SALE_OPENED for i in self.found[known:]):
                    until = min(until, time.monotonic() + QUICK_AFTER_NEWS)
                if source.last_error and source.last_status is None:
                    silent.add(watch.url.host)
        self._lay_shipping()
        ids = {w.id for w in self.watched}
        self.state.sources = {k: v for k, v in self.state.sources.items() if k in ids}
        self._compare_dataset()
        self._remind()
        self._publish()
        self._measure()

    def _cooling(self, watch: Watch) -> bool:
        return self.sentinel and self.state.host_retry_at.get(watch.url.host, self.now) > self.now

    def _lead(self, watch: Watch) -> timedelta:
        """In the hours when its shop puts goods up, a page's turn comes earlier. See rhythm.py."""
        if self.state.sources[watch.id].failures:
            return timedelta()
        shop = self.shops.get((watch.url.host or "").removeprefix("www."))
        return self.habits.lead(shop, self.now)

    def _yields(self, watch: Watch) -> timedelta:
        """English cards first. A fixed wait and not a rank, or the others would never be read."""
        product = self.products.get(watch.offer.product) if watch.offer else None
        return LATER if product and comes_later(product.language) else timedelta()

    def _longest(self, watch: Watch) -> datetime:
        """What sorts pages by how long they waited."""
        asked = self.state.sources[watch.id].last_attempt_at
        return asked - self._lead(watch) if asked else datetime.min.replace(tzinfo=UTC)

    def _due_quickly(self) -> list[Watch]:
        """A few pages, the most awaited first, and of those the ones that waited longest.

        Shopify answers or refuses the machine and not the page. So its first refusal ends its part
        of the pass, and when it answers, every awaited page is read, also one refused before.
        """
        watches = {w.id: w for w in self.watched}
        rank = {name: n // QUICK_PAGES for n, name in enumerate(self.state.quick)}
        first = datetime.min.replace(tzinfo=UTC)
        due, taken = [], Counter()
        queue = sorted(
            (n for n in rank if n in watches and n in self.state.sources),
            key=lambda n: (rank[n], self.state.sources[n].last_attempt_at or first),
        )
        queue = prioritize(
            queue,
            watches,
            self.state.sources,
            self.live.history,
            self.now,
            self.radar_priority,
            self.intervals.quick,
            rank,
            _shares_a_limit,
            self._lead,
        )
        if self.sentinel:
            queue = rotate(
                [n for n in queue if not self._cooling(watches[n])],
                watches,
                self.state.sources,
                self.now,
                QUICK_PAGES,
                _shares_a_limit,
            )
        # What a shop's list calls for comes first, also a page that is not awaited.
        called = [
            w.id
            for w in self.watched
            if self.state.sources[w.id].hinted and w.status_reliable and not self._cooling(w)
        ]
        queue = [*called, *(n for n in queue if n not in called)]
        for name in queue:
            source, watch = self.state.sources[name], watches[name]
            if self._was_refused(watch):
                asked = source.last_attempt_at or first
                later = self.now - asked < timedelta(minutes=SHARED_MINUTES - 1)
            else:
                later = source.next_run_at and source.next_run_at > self.now + QUICK_EARLY
            if later:
                continue
            if any(watch.url == w.url for w in due) or taken[watch.url.host] >= QUICK_OF_A_SHOP:
                continue
            taken[watch.url.host] += 1
            due.append(watch)
        # Shopify may refuse all of its part at once, which must not leave the others waiting.
        parts = [[w for w in due if _shares_a_limit(w) == part] for part in (False, True)]
        chosen = _alternate([w for part in parts for w in part[:QUICK_PAGES]])
        pages = [w for one in chosen for w in self._on_page(one)]
        known = [w for w in self.watched if w.id in self.state.sources]
        # Most whole passes are refused before they come to the sitemaps, and a short pass that
        # Shopify answers runs out of time. So one sitemap has a place among the pages.
        asked = [*{w.url: w for w in pages if _shares_a_limit(w)}][:SITEMAP_AFTER]
        place = max((n for n, w in enumerate(pages, 1) if w.url in asked), default=0)
        first_one, *rest = self._sitemaps_due(known) or [None]
        # A shop's list speaks for many pages, so one has a place there as well.
        among = [w for w in (self._list_due(known), first_one) if w]
        return [
            *{w.id: w for w in (*pages[:place], *among, *pages[place:], *rest)}.values(),
        ]

    def _sitemaps_due(self, watched: Iterable[Watch]) -> list[Watch]:
        first = datetime.min.replace(tzinfo=UTC)
        due = [
            w
            for w in watched
            if w.connector == "product_sitemap"
            and not self._cooling(w)
            and (self.state.sources[w.id].next_run_at or first) <= self.now + EARLY
        ]
        due.sort(key=self._longest)
        return due[:SITEMAPS]

    def _list_due(self, watched: Iterable[Watch]) -> Watch | None:
        """Of the lists that mark what is sold out, the one that waited longest."""
        first = datetime.min.replace(tzinfo=UTC)
        due = [
            w
            for w in watched
            if _marks_sold_out(w)
            and not self._cooling(w)
            and (
                self._was_refused(w) or (self.state.sources[w.id].next_run_at or first) <= self.now
            )
        ]
        return min(due, key=self._longest, default=None)

    def _shopify_answers(self) -> bool:
        """Did it answer in this pass, and refuse nothing?"""
        asked = [self.state.sources[w.id].last_status for w in self.read if _shares_a_limit(w)]
        return 200 in asked and 429 not in asked

    def _due(self) -> list[Watch]:
        """What this pass reads. Of the shops' pages, those that waited longest.

        Most of the pages that were refused last time come after the others, so that they can't
        cost them their turn.
        """
        due = []
        for watch in self.watched:
            source = self.state.sources.setdefault(watch.id, SourceState())
            if self._cooling(watch) or (self.patience == 0 and _shares_a_limit(watch)):
                continue
            awaited = self._was_refused(watch) and (source.hinted or watch.id in self.state.quick)
            if awaited or source.next_run_at is None or source.next_run_at <= self.now + EARLY:
                due.append(watch)
        first = datetime.min.replace(tzinfo=UTC)
        sitemaps = self._sitemaps_due(due)
        due = [w for w in due if w.connector != "product_sitemap"]
        shops = [w for w in due if w.kind == "retailer"]
        refused = {
            w.id
            for w in shops
            if w.id not in self.state.quick
            and any(self.state.sources[p.id].last_status == 429 for p in self._on_page(w))
        }
        shops.sort(
            key=lambda w: (
                w.id in refused,
                not self.state.sources[w.id].hinted,
                self._pace(w) >= 1,
                at - self._lead(w) + self._yields(w)
                if (at := self.state.sources[w.id].next_run_at)
                else first,
            )
        )
        left_out = {w.id for w in shops} - {w.id for w in self._turns(shops, refused)}
        due = [w for w in due if w.id not in left_out]
        again = [w for w in shops if w.id in refused and w.id not in left_out]
        # Shopify refuses the machine and not the page, so whichever is asked first is the one
        # refused. The refused pages that waited longest start, or a machine that answers for a
        # while would never come to them. One more refusal must not end it all, though.
        waited = sorted(again, key=self._longest)[: AGAIN_FIRST if self.patience > 1 else 0]
        again = [w for w in again if w not in waited]
        chosen = waited + _alternate([w for w in due if w.id not in refused]) + again + sitemaps
        chosen = self._few_of_each(chosen)
        # A page that is asked for tells about everything on it, so nothing on it has to ask again.
        return [*{w.id: w for first in chosen for w in self._on_page(first)}.values()]

    def _few_of_each(self, chosen: list[Watch]) -> list[Watch]:
        """Many pages of one shop may have waited together. It should not get them all at once."""
        if self.of_a_shop is None:
            return chosen
        pages: dict[str | None, list[object]] = {}
        for watch in chosen:
            if watch.url not in (found := pages.setdefault(watch.url.host, [])):
                found.append(watch.url)
        return [
            w
            for w in chosen
            if not _shares_a_limit(w) or w.url in pages[w.url.host][: self.of_a_shop]
        ]

    def _turns(self, shops: list[Watch], refused: set[str]) -> list[Watch]:
        """The shops' pages of this pass, from all that are due in their order.

        What is urgent comes first, but when there is more of it than a pass can read it would
        come first in every pass, and the other pages would never be read again. The same holds
        for the pages that were refused: some are asked again on top, those that waited longest.
        """
        if self.shop_pages is None:
            return shops
        others = [w for w in shops if w.id not in refused and self._pace(w) >= 1]
        kept = others[: self.shop_pages // OTHERS_SHARE]
        first = [w for w in shops if w not in kept][: self.shop_pages - len(kept)]
        never = datetime.min.replace(tzinfo=UTC)
        again = sorted(
            (w for w in shops if w.id in refused),
            key=lambda w: (
                at + self._yields(w) if (at := self.state.sources[w.id].last_attempt_at) else never
            ),
        )[:ASKED_AGAIN]
        return [w for w in shops if w in first or w in kept or w in again]

    def _was_refused(self, watch: Watch) -> bool:
        return _shares_a_limit(watch) and self.state.sources[watch.id].last_status == 429

    def _on_page(self, watch: Watch) -> list[Watch]:
        return [watch, *(w for w in self.watched if w.url == watch.url and w.id != watch.id)]

    def told_to_slow_down(self) -> bool:
        """Shopify, which runs most of the shops, answered "too many requests" several times.

        The rest of its shops are left for the next pass. A shop with a server of its own is not.
        """
        busy = {
            w.url
            for w in self.read
            if _shares_a_limit(w) and self.state.sources[w.id].last_status == 429
        }
        return len(busy) >= self.patience

    def _check(self, watch: Watch, source: SourceState) -> None:
        retry_after = 0
        self.read.append(watch)
        started, before = time.monotonic(), self._last_state(watch)
        # Once a day a page is read whole even if it did not change, in case its reader did.
        read_at = [self.state.sources[w.id].read_whole_at for w in self._on_page(watch)]
        old = any(at is None or self.now - at > READ_WHOLE for at in read_at)
        # The index of a sitemap stays the same while a product joins one of its lists.
        again = source.held or source.once  # A second reading has to be a whole one.
        if old or again or watch.supplier or watch.connector == "product_sitemap":
            self.state.etags.pop(str(watch.url), None)
        try:
            page = self._page(str(watch.url))
            read = {
                "product_page": self._read_offer,
                "official_page": self._read_bandai,
                "collection_page": self._read_collection,
                "stock_list": self._read_stock_list,
                "product_sitemap": self._read_sitemap,
                "shop_page": self._read_shop_page,
                "news_feed": self._read_feed,
                "shipping_countries": self._read_shipping,
                "shipping_page": self._read_shipping,
            }[watch.connector]
            read(watch, source, page)
            if watch.connector == "product_page":
                self._keep_words(watch, page)
        except Unchanged:
            self._read_well(source)
        except FetchError as failure:
            source.last_error, source.last_status = str(failure), failure.status
            if failure.status in GONE:
                self._note_gone(watch, source)
            retry_after = failure.retry_after or 0
        except Unreadable as failure:
            source.last_error, source.last_status = str(failure), 200
            source.gone_since = source.gone_at = None
        except Exception as failure:  # One broken page must not stop the others.
            log.exception("reading %s", watch.id)
            source.last_error = f"unexpected {type(failure).__name__}"
            source.last_status = None
        else:
            self._read_well(source)
            source.read_whole_at = self.now
        self.seconds[watch.id] = time.monotonic() - started
        source.last_attempt_at = self.now
        if source.last_status == 200:
            if source.hinted:  # Told in the log, so that what the lists are worth can be counted.
                after = self._last_state(watch)
                answer = "not confirmed" if (after in OPEN) == (before in OPEN) else "confirmed"
                log.info("hint: %s: %s, %s to %s", watch.id, answer, before, after)
            source.hinted = False
        every = timedelta(minutes=self.minutes(watch))
        if source.last_error:
            self.state.etags.pop(str(watch.url), None)  # Read it whole next time.
            source.failures += 1
            log.warning("%s: %s", watch.id, source.last_error)
            if source.failures == PROBLEM_AFTER and not source.gone_at:
                self._report_problem(watch)
        wait = min(every * 2 ** min(source.failures, 10), max(MAX_BACKOFF, every))
        if watch.supplier and (source.failures or source.candidate is not None):
            wait = min(shipping.LOOK_AGAIN * 2 ** min(max(source.failures - 1, 0), 10), every)
        elif source.last_status == 429 and source.failures:
            # It counts every visitor from GitHub's addresses together, so this says nothing
            # of the page. It is asked half as often, not ever less.
            wait = 2 * every
            if self._is_quick(watch):  # Less and less, down to half of what it was asked before.
                usual = timedelta(minutes=self.minutes(watch, quick=False))
                wait = min(every * 2 ** min(source.failures, 10), 2 * usual)
        elif (source.held or source.once) and not source.failures:
            wait = min(wait, SECOND_LOOK)
        retry = timedelta(seconds=min(retry_after, 7 * 86_400))
        source.next_run_at = self.now + max(wait, retry)
        if self.sentinel and watch.url.host:
            # Neither whole-pass early starts nor Shopify retries override an explicit request.
            # A shop of Shopify's waits only as long as it asked: its refusal speaks of the machine.
            shared = _shares_a_limit(watch)
            if retry or (source.last_status == 429 and not shared):
                until = self.now + retry if shared else source.next_run_at
                self.state.host_retry_at[watch.url.host] = until

    def _read_well(self, source: SourceState) -> None:
        source.last_error, source.last_status, source.failures = None, 200, 0
        source.gone_since = source.gone_at = None
        before = source.last_checked_at
        earlier = source.read_at or ([before] if before else [])
        source.read_at = [*earlier, self.now][-MEASURED - 1 :]
        source.last_checked_at = max(before, self.now) if before else self.now

    def _keep_words(self, watch: Watch, page: str) -> None:
        """Beside a reading, the page's own price and stock mark, for whoever doubts it later."""
        points = self._history(watch).points
        last = points[-1]
        if last.raw is None:
            words = watch.sold_out_words if last.state == "sold_out" else []
            last.raw = matched(page, last.state, last.price_minor, last.currency, words)

    def _note_gone(self, watch: Watch, source: SourceState) -> None:
        """A page that is gone sells nothing. One such answer may be a slip, so it takes two."""
        source.gone_since = source.gone_since or self.now
        if source.gone_at or self.now - source.gone_since < GONE_AFTER or not watch.offer:
            return
        source.gone_at = self.now
        points = self._history(watch).points
        before = points[-1].state
        if before == "sold_out":
            return  # That is still the last thing the shop said of it.
        points.append(Point(at=self.now, state="unknown", price_minor=None, currency=None))
        if before not in OPEN:
            return
        product = self.products[watch.offer.product]
        self._add(
            f"gone:{watch.id}",
            kind="source_problem",
            title=Text(
                en=f"{watch.name}: the shop removed the page, so it may not be sold any more",
                he=f"{watch.name}: החנות הסירה את הדף, וייתכן שהמוצר כבר לא נמכר שם",
            ),
            url=str(watch.url),
            source=watch.id,
            status="verified",
            priority=2,
            product=product.id,
            supplier=watch.offer.supplier,
            unit=watch.offer.unit,
            language=product.language,
            state="unknown",
        )

    def _page(self, url: str) -> str:
        """Asked for once in a pass, also where a box and its case are on one page."""
        if url not in self.pages:
            try:
                self.pages[url] = self.fetcher.get(url)
            except (Unchanged, FetchError) as answer:
                self.pages[url] = answer
        page = self.pages[url]
        if isinstance(page, Exception):
            raise page
        return page

    def _is_quick(self, watch: Watch) -> bool:
        lately = self.state.quick_at and self.now - self.state.quick_at < QUICK_LASTS
        return bool(lately) and watch.kind == "retailer" and watch.id in self.state.quick

    def minutes(self, watch: Watch, quick: bool = True) -> int:
        """How often a page should be read, by how much depends on it now. See `Intervals`."""
        if watch.connector == "shop_page":
            return watch.every_minutes  # Short passes read it too, but not as often as they come.
        if quick and self._is_quick(watch):
            soon = self.intervals.quick
            if _shares_a_limit(watch):
                soon = max(soon, SHARED_MINUTES)
            return min(soon, self.minutes(watch, quick=False))
        usual, pace, want = watch.every_minutes, self._pace(watch), self.intervals
        if watch.kind not in ("official_site", "retailer"):
            return usual
        if pace < 1:
            return min(usual, want.critical if pace == 0 else want.high)
        if pace > 1:
            return int(usual * pace)
        if watch.kind == "official_site":
            return min(usual, want.official)
        if not watch.offer or _shares_a_limit(watch):
            return usual  # Shopify counts all requests from GitHub together, so more get refused.
        return min(usual, want.preorder if self._is_open(watch) else want.standard)

    def _is_open(self, watch: Watch) -> bool:
        ref = watch.offer
        return any(
            (o.supplier, o.product, o.unit) == (ref.supplier, ref.product, ref.unit)
            and o.state in OPEN
            for o in self.live.offers
        )

    def _pace(self, watch: Watch) -> float:
        return self.state.pace.get(watch.id, 1)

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
        if went_up := rhythm.published(page, self.now):
            self._note_opening(watch, went_up, "page")
        history = self._history(watch)
        last = history.points[-1]
        before = Listing(last.state, last.price_minor, last.currency)
        priced = next((p for p in reversed(history.points) if p.price_minor), last)
        known = Listing(before.state, priced.price_minor, priced.currency)
        closed = bool(watch.sold_out_words) and says_sold_out(page, watch.sold_out_words)
        try:
            now = read_listing(
                page,
                released=released,
                shared=self._shared(watch),
                goods=self._goods(watch),
                known=known,
                asked=str(watch.url),
                address=getattr(page, "url", None) or str(watch.url),
                now=self.now,
            )
        except Unreadable as error:
            # Before orders open some pages have no data, only the words. A page that was sold out
            # and lost its data is still sold out while its own button says so.
            still = isinstance(error, NothingStated) and before.state == "sold_out"
            if not closed and not (still and cart_is_closed(page)):
                raise
            now = None
        now = now or before
        if not watch.status_reliable:  # To compare with the page before it is trusted.
            log.info("%s: words say closed: %s, data says: %s", watch.id, closed, now.state)
        if closed:
            now = replace(now, state="sold_out")
        now = settle(before, now, watch.status_reliable)
        if source.last_checked_at is None and now.state in OPEN and before.state in CLOSED:
            # Some shops' data always says "in stock". Someone read this page and saw otherwise,
            # so it takes another look at the page itself before buyers are sent there.
            self.live.history.remove(history)
            raise Unreadable("the page's data says it can be ordered, but the page said it cannot")
        history.too_low = self._too_low(ref, now.price_minor, now.currency)
        if history.too_low:
            now = replace(now, price_minor=None, currency=None)
        now = self._hold(source, before, known, now)
        if now == before:
            return
        # What the page said before it left the stock out, which is no news when it comes back.
        said = last_stated(p.state for p in reversed(history.points))
        known = replace(known, state=said or "unknown")
        history.points.append(Point(at=self.now, **vars(now)))
        if watch.status_reliable and known.state in CLOSED and now.state in OPEN:
            self._note_opening(watch, self.now, "reading", source.last_checked_at)
        del history.points[:-HISTORY_POINTS]
        change = describe_change(known, now)
        if (known.state, now.state in OPEN) == ("unknown", True) and source.last_checked_at:
            # The page was read before and did not say so. Buyers wait for this as for any opening.
            price = f", {money(now.price_minor, now.currency)}" if now.price_minor else ""
            change = Change("preorder_open", f"orders are open{price}", 1)
        if change is None:
            return
        if change.kind == "price_change" and source.last_checked_at is None:
            return  # A person read the earlier one, and may have been shown another price.
        kind = {"other": "sold_out"}.get(change.kind, change.kind)
        if kind == "price_change":
            down = (now.price_minor or 0) < (known.price_minor or 0)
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
                money(known.price_minor, known.currency),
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
            previous_price_minor=known.price_minor if kind.startswith("price_") else None,
            currency=now.currency,
        )

    def _note_opening(
        self,
        watch: Watch,
        at: datetime,
        source: Literal["page", "reading"],
        after: datetime | None = None,
    ) -> None:
        ref = watch.offer
        assert ref is not None
        if source == "reading" and after is None:
            return  # A person read the earlier one, so nobody knows since when it is open.
        opening = rhythm.Opening(
            product=ref.product, unit=ref.unit, after=after, at=at, source=source
        )
        self.habits.note(ref.supplier, opening)

    def _hold(self, source: SourceState, before: Listing, known: Listing, now: Listing) -> Listing:
        """A price that jumped may be of something else on the page. It counts once a later pass
        reads it again. Until then the last one stays, and nothing opens because of it."""
        waited, source.held = source.held, None
        if not (now.price_minor and now.currency and self._jumped(known, now)):
            return now
        if waited and waited.at < self.now and waited.currency == now.currency:
            # A price that moves a little every time would otherwise be held for ever.
            if abs(now.price_minor / waited.price_minor - 1) <= HELD_ALIKE:
                return now
        source.held = Held(
            at=self.now, state=now.state, price_minor=now.price_minor, currency=now.currency
        )
        log.info("held: %s %s after %s", now.price_minor, now.currency, known)
        kept = replace(before, price_minor=known.price_minor, currency=known.currency)
        return kept if now.state in OPEN else replace(kept, state=now.state)

    def _jumped(self, known: Listing, now: Listing) -> bool:
        assert now.price_minor and now.currency
        if not known.price_minor or not known.currency:
            return False
        table = {"ILS": 1.0, **self.state.rates}
        rates = [1.0, 1.0]
        if known.currency != now.currency:
            rates = [table.get(known.currency, 0), table.get(now.currency, 0)]
        if not all(rates):
            return True  # Nobody knows what the change is worth.
        minors = [100 if c not in ZERO_DECIMAL else 1 for c in (known.currency, now.currency)]
        was, is_ = known.price_minor / minors[0] / rates[0], now.price_minor / minors[1] / rates[1]
        return not JUMP[0] <= is_ / was <= JUMP[1]

    def _goods(self, watch: Watch) -> Sought:
        ref = watch.offer
        assert ref is not None
        kinds = {
            o.price_kind
            for o in self.data.offers
            if (o.supplier, o.product, o.unit) == (ref.supplier, ref.product, ref.unit)
        }
        return Sought(
            self.products[ref.product],
            ref.unit,
            whole="deposit" not in kinds,
            sizes=self._shared(watch) is None,
        )

    def _shared(self, watch: Watch) -> Literal["single", "case"] | None:
        """Which of the two this watch is about, where a box and its case share a page."""
        units = {
            o.unit.endswith("_case")
            for o in self.data.offers
            if watch.offer
            and (o.supplier, o.product, o.url)
            == (watch.offer.supplier, watch.offer.product, watch.url)
        }
        if len(units) < 2 or not watch.offer:
            return None
        return "case" if watch.offer.unit.endswith("_case") else "single"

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

    def _last_state(self, watch: Watch) -> str | None:
        ref = watch.offer
        points = (
            h.points
            for h in self.live.history
            if ref and (h.supplier, h.product, h.unit) == (ref.supplier, ref.product, ref.unit)
        )
        return next((p[-1].state for p in points if p), None)

    def _read_collection(self, watch: Watch, source: SourceState, page: str) -> None:
        links = read_product_links(page, str(watch.url))
        self._tell_of_listings(watch, source, {s: ("", url) for s, url in links.items()})
        if watch.sold_out_words:
            self._read_stock_list(watch, source, page)

    def _read_stock_list(self, watch: Watch, source: SourceState, page: str) -> None:
        """One request about many products, which only decides whose own page is read next.

        A mark that contradicts the last reading, or that went away since the list was last read,
        calls for the product's page. A product that never had a mark says nothing, because some
        shops leave it out. News comes from the product's page alone.
        """
        marked = read_sold_out(page, str(watch.url), watch.sold_out_words)
        before = set(source.sold_out or [])
        states = {(o.supplier, o.product, o.unit): o.state for o in self.live.offers}
        for other in self.watched:
            ref, slug = other.offer, product_slug(other.url.path or "")
            state = self.state.sources.get(other.id)
            if not ref or not state or other.url.host != watch.url.host or slug not in marked:
                continue
            known = states.get((ref.supplier, ref.product, ref.unit))
            if marked[slug] or slug in before:
                was = state.hinted
                state.hinted = marked[slug] == (known in OPEN)
                if state.hinted and not was:
                    log.info("hint: %s: a list shows a change, last read as %s", other.id, known)
                state.next_run_at = None if state.hinted else state.next_run_at
        source.sold_out = sorted(slug for slug, sold in marked.items() if sold)

    def _read_sitemap(self, watch: Watch, source: SourceState, page: str) -> None:
        """A second request, for the one list that new products join."""
        newest = self._page(read_newest_products(page, str(watch.url)))
        links = read_sitemap_products(newest, str(watch.url))
        self._tell_of_listings(watch, source, {s: ("", url) for s, url in links.items()})

    def _read_shop_page(self, watch: Watch, source: SourceState, page: str) -> None:
        links = read_game_links(page, str(watch.url))
        self._tell_of_listings(watch, source, {url: (words, url) for url, words in links.items()})

    def _tell_of_listings(
        self, watch: Watch, source: SourceState, links: dict[str, tuple[str, str]]
    ) -> None:
        """What each link says and where it leads, by what is remembered of it."""
        known = source.known
        source.known = [*dict.fromkeys([*(known or []), *links])][-KNOWN_LINES:]
        shop = next((s for s in self.data.suppliers if _same_site(s.website, watch.url)), None)
        first = known is None
        if first and (watch.connector != "product_sitemap" or not shop or shop.naruto_listed):
            return  # The first reading is the starting point, not news.
        for key, (title, url) in links.items():
            if key in (known or []):
                continue
            words = title or re.sub(r"^\d+ |-", " ", key).strip()
            found = identify(self.data, title, url=url, country=shop.country if shop else None)
            if any(w.id == "other_game" for w in found.warnings):
                continue
            # A shop that is not known to sell the game may do so already. An old listing of
            # another Naruto game names no code of this one.
            if first and found.confidence not in ("certain", "likely"):
                continue
            case = found.unit is not None and found.unit.endswith("_case")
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
                product=found.product if found.confidence in ("certain", "likely") else None,
                unit=found.unit,
                language=found.language if found.confidence in ("certain", "likely") else None,
                codes=read_codes(words),
            )

    # ---------- News and social posts ----------

    def _read_feed(self, watch: Watch, source: SourceState, page: str) -> None:
        """Tell of new articles about buying. The headline is the site's, so it stays private."""
        articles = social.read_feed(page, str(watch.url))
        known = source.known
        source.known = [*dict.fromkeys([*(known or []), *(a.url for a in articles)])][-KNOWN_LINES:]
        if known is None:
            return  # The first reading is the starting point, not news.
        for article in articles:
            about = social.subject(article.title)
            if article.url in known or about is None:
                continue
            words = social.SUBJECTS[about][1]
            codes = read_codes(article.title)
            suffix = f" ({', '.join(codes)})" if codes else ""
            item = self._add(
                f"article:{article.url}",
                kind="social_post",
                title=Text(
                    en=f"{watch.name}: new article about {words.en}{suffix}",
                    he=f"{watch.name}: כתבה חדשה על {words.he}{suffix}",
                ),
                url=article.url,
                source=watch.id,
                status="unverified",
                priority=2 if about in ("preorder", "restock") else 3,
                codes=codes,
            )
            self.quotes[item.id] = article.title[: alerts.QUOTE_LIMIT]

    def take_posts(self, posts: list[social.Followed]) -> None:
        """Announcements from Discord servers the owner follows. Their text stays private."""
        shops = {c.server: c.supplier for c in self.data.channels if c.server}
        for post in posts:
            found = identify(self.data, post.text)
            if {w.id for w in found.warnings} & {"other_game", "not_this_game"}:
                continue
            sure = found.confidence in ("certain", "likely")
            product = self.products.get(found.product or "") if sure else None
            codes = [product.code] if product and product.code else []
            suffix = f" ({codes[0]})" if codes else ""
            selling = found.product and social.sells(post.text)
            if selling and (shop := shops.get(post.guild)):
                opening = rhythm.Opening(
                    product=product.id if product else None,
                    unit=found.unit,
                    at=social.posted_at(post.id),
                    source="discord",
                )
                self.habits.note(shop, opening)
            item = self._add(
                f"discord:{post.id}",
                kind="social_post",
                title=Text(
                    en=f"{post.server}: new announcement on Discord{suffix}",
                    he=f"{post.server}: הודעה חדשה בדיסקורד{suffix}",
                ),
                url=post.url,
                source="discord",
                status="unverified",
                priority=1 if found.unit == "booster_case" else 2 if selling else 3,
                supplier=shops.get(post.guild),
                product=product.id if product else None,
                unit=found.unit,
                language=product.language if product else None,
                codes=codes,
            )
            self.quotes[item.id] = post.text[: alerts.QUOTE_LIMIT]

    # ---------- Shipping ----------

    def _read_shipping(self, watch: Watch, source: SourceState, page: str) -> None:
        """Believe a new answer only when the next look, some hours later, reads the same."""
        now = shipping.READERS[watch.connector](page)
        if now == source.known:
            source.candidate, source.agreed_at = None, self.now
            return
        if now != source.candidate:
            source.candidate = now
            return
        if source.known is not None:
            source.changed_at = self.now
            source.changed = shipping.topics(source.known, now)
        source.known, source.candidate, source.agreed_at = now, None, self.now

    def _lay_shipping(self) -> None:
        """Put the newest readings over the dataset, for everything that follows in this pass."""
        readings, failures = [], {}
        for watch in self.watched:
            source = self.state.sources[watch.id]
            if watch.connector != shipping.COUNTRIES or not watch.supplier:
                continue
            # A site that never let the monitoring in says nothing about what research read there.
            failures[watch.supplier] = source.failures if source.known is not None else 0
            if source.known is not None and source.agreed_at:
                said = dict(mark.split(":") for mark in source.known)
                readings.append(
                    shipping.Reading(
                        supplier=watch.supplier,
                        url=str(watch.url),
                        israel=said.get("israel"),
                        usa=said.get("usa"),
                        read_at=source.agreed_at,
                    )
                )
        self.data, self.live.shipping, self.shipping_differs = shipping.lay(
            self.data, readings, failures
        )
        self.suppliers = {s.id: s for s in self.data.suppliers}

    def _shipping_problems(self) -> list[Problem]:
        found = []
        looked = {c.ref: c.verified_at for c in self.data.checks if c.topic == "shipping"}
        for watch in self.watched:
            if not watch.supplier:
                continue
            source, url = self.state.sources[watch.id], str(watch.url)
            if watch.connector == shipping.PAGE:
                read = looked.get(watch.supplier)
                if source.changed_at and not (read and read > source.changed_at):
                    found.append(("shipping_page_changed", watch.supplier, url, source.changed_at))
            elif watch.supplier in self.shipping_differs:
                since = source.changed_at or source.agreed_at or self.now
                found.append(("shipping_differs", watch.supplier, url, since))
        return [Problem(kind=k, record=r, url=u, since=s) for k, r, u, s in found]

    # ---------- Bandai ----------

    def _read_bandai(self, watch: Watch, source: SourceState, page: str) -> None:
        self._read_official(watch, source, page)
        if (watch.url.path or "").endswith("/products/"):
            for price in read_official_prices(page, str(watch.url), self.data):
                self._read_msrp(watch, price)

    def _read_msrp(self, watch: Watch, now: OfficialPrice) -> None:
        self.live.msrp, change = note_reading(self.live.msrp, now, self.data.msrp, self.now)
        if change is None or change.field == "tax":
            return  # New wording about tax goes into the history, but is no news.
        before = (change.before.amount_minor, change.before.currency) if change.before else None
        amount = (now.amount_minor, now.currency)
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
        records = merge_readings(self.data.msrp, self.live.msrp)
        priced = {r.product for r in records if r.price}
        if not any(item.product in priced for item in self.found):
            return  # Nothing to compare, so no exchange rates are needed.
        data = self.data.model_copy(update={"msrp": records})
        rates = self.rates()

        kinds = {(o.supplier, o.product, o.unit): o.price_kind for o in self.data.offers}

        def percent(product, unit, minor, currency, country, kind="full") -> float | None:
            return premium(data, product, unit, minor, currency, country, rates, price_kind=kind)

        for item in self.found:
            if item.product not in priced:
                continue
            if item.kind.startswith("msrp_"):
                self._add_cheapest(item, percent)
            elif item.price_minor:
                kind = kinds.get((item.supplier, item.product, item.unit), "full")
                where = (item.currency, item.country, kind)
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
            above = percent(
                offer.product, offer.unit, minor, currency, shop.country, offer.price_kind
            )
            if state in OPEN and above is not None and (best is None or above < best[0]):
                best = (above, shop.name)
        if best:
            item.premium = best[0]
            words = premium_text(best[0])
            item.title = Text(
                en=f"{item.title.en}. Lowest open listing: {best[1]}, {words.en}",
                he=f"{item.title.he}. ההצעה הפתוחה הזולה ביותר: {best[1]}, {words.he}",
            )

    def _read_official(self, watch: Watch, source: SourceState, page: str) -> None:
        lines = read_lines(page)
        prints = {_fingerprint(line): line for line in lines}
        links = read_site_links(page, str(watch.url))
        known, known_links, known_codes = source.known, source.links, source.codes
        if not {*links} & {*known_links}:
            before = source.shown or known or []
            if is_other_page([*prints], before) or (not known and is_other_page(lines, [])):
                gone = not known or self.now - (source.last_checked_at or self.now) < STALE_AFTER
                # However long a test of the reader lasts, it is not the page.
                if gone or is_blocked(lines) or {*prints} != {*source.once}:
                    source.once = [*prints]
                    raise Unreadable("the site answers with something else than this page")
                # It is the same for a week, so this is the page now. What it says is taken
                # as known, and what was known before stays known, in case it returns.
                known = [*(known or []), *prints]
        new_links = [link for link in links if link not in known_links]
        added = [key for key in prints if known is not None and key not in known]
        # News that has an address on the site is told at once. Other new words have to stay.
        sure = added if new_links else [key for key in added if key in source.once]
        waiting = {*added} - {*sure}
        source.once, source.shown = sorted(waiting), [*prints]
        codes = read_codes(
            "\n".join(line for key, line in prints.items() if key not in waiting), official=True
        )
        source.known = [
            *dict.fromkeys([*(known or []), *(key for key in prints if key not in waiting)])
        ][-KNOWN_LINES:]
        source.links = [*dict.fromkeys([*known_links, *links])][-KNOWN_LINES:]
        source.codes = [*dict.fromkeys([*known_codes, *codes])]
        added = [prints[key] for key in sure]
        if not added:
            return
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
        text = "\n".join(added)
        subjects = [name for name, words in SUBJECTS if re.search(words, text, re.IGNORECASE)]
        if new_codes:
            names = ", ".join(new_codes)
            title = Text(
                en=f"{watch.name}: {names} appeared for the first time",
                he=f"{watch.name}: {names} הופיע לראשונה",
            )
        else:
            suffix = f" ({', '.join(about)})" if about else ""
            what = Text(en="page updated", he="הדף עודכן")
            if subjects:
                what = Text(
                    en=f"news about {', '.join(s.en for s in subjects)}",
                    he=f"חדשות על {', '.join(s.he for s in subjects)}",
                )
            title = Text(
                en=f"{watch.name}: {what.en}{suffix}", he=f"{watch.name}: {what.he}{suffix}"
            )
        told = any(  # The pages of one edition often change together.
            i.kind in ("new_product", "official_update")
            and i.source != "dataset"
            and i.priority == 1
            and i.language == language
            for i in self.found
        )
        item = self._add(
            f"official:{watch.id}",
            kind="new_product" if new_codes else "official_update",
            title=title,
            url=new_links[0] if new_links else str(watch.url),
            source=watch.id,
            status="verified",
            priority=1 if new_codes or (subjects and not told) else 2,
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
            "fr": Text(en="French edition", he="מהדורה צרפתית"),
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
        today = self.now.astimezone(ISRAEL).date()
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
                hour = dated.hours.get(moment)
                if moment != "opens" or not hour or left:
                    continue
                key = f"{dated.id}:{moment}:{day}:now"
                if key in self.state.reminded or self.now >= hour:
                    keep.append(key)
                if key not in self.state.reminded and hour <= self.now < hour + JUST_OPENED:
                    self._say_open(dated)
        self.state.reminded = keep

    def _say_open(self, dated: "Dated") -> None:
        """At its hour, by the date that was published. Nobody looked at the shop itself."""
        self._add(
            f"event:{dated.id}:opens:now",
            kind="deadline",
            title=Text(
                en=f"{dated.title.en}: opens now, by the published date",
                he=f"{dated.title.he}: נפתח עכשיו, לפי המועד שפורסם",
            ),
            url=dated.url,
            source="dataset",
            status=dated.status,
            priority=1,
            product=dated.product,
            unit=dated.unit,
            language=dated.language,
            due=self.now.astimezone(ISRAEL).date(),
        )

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
        hour = dated.hours.get(moment)
        at = f"{hour.astimezone(ISRAEL):%H:%M}" if hour else None
        self._add(
            f"event:{dated.id}:{moment}:{left}",
            kind="deadline",
            title=Text(
                en=f"{dated.title.en}: {verb.en} {when.en}" + (f", {at} Israel time" if at else ""),
                he=f"{dated.title.he}: {verb.he} {when.he}" + (f", {at} שעון ישראל" if at else ""),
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

    # ---------- Results ----------

    def _publish(self) -> None:
        watched = {
            (w.offer.supplier, w.offer.product, w.offer.unit): w for w in self.watched if w.offer
        }
        # An offer keeps its last reading when its page is not watched any more. Without it the
        # offer would go back to what the research once wrote, and seem to open again.
        listed = {(o.supplier, o.product, o.unit) for o in self.data.offers}
        self.live.history = [
            h for h in self.live.history if (h.supplier, h.product, h.unit) in {*watched} | listed
        ]
        before = {(o.supplier, o.product, o.unit): o for o in self.live.offers}
        offers = []
        for history in self.live.history:
            key = (history.supplier, history.product, history.unit)
            watch = watched.get(key)
            source = self.state.sources[watch.id] if watch else SourceState()
            at = max(filter(None, (source.last_checked_at, source.gone_at)), default=None)
            if watch and at:
                last = history.points[-1]
                silent = "unknown" in {p.state for p in history.points[-2:]}
                said = last_stated(p.state for p in reversed(history.points[:-1]))
                offers.append(
                    CurrentOffer(
                        **history.model_dump(exclude={"points"}),
                        **last.model_dump(exclude={"at", "raw"}),
                        stated=said if silent else None,
                        checked_at=at,
                        lately=self._lately(watch, source),
                        gone_at=source.gone_at if last.state == "unknown" else None,
                    )
                )
            elif key in before:
                offers.append(before[key].model_copy(update={"lately": False}))
        self.live.offers = offers
        self.live.sources = [
            SourceHealth(
                watch=watch.id,
                name=watch.name,
                kind=watch.kind,
                url=str(watch.url),
                every_minutes=self.minutes(watch),
                measured_minutes=self._measured(source),
                offer=watch.offer if watch.connector == "product_page" else None,
                status_reliable=watch.status_reliable
                if watch.connector == "product_page"
                else None,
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

    def _lately(self, watch: Watch, source: SourceState) -> bool:
        limit = min(max(TURNS * timedelta(minutes=self.minutes(watch)), WATCHED), WATCHED_MOST)
        at = source.last_checked_at
        return at is not None and self.now - at <= limit

    def _measured(self, source: SourceState) -> int | None:
        """The usual time between two good readings, or the time since the last if it is longer."""
        if len(source.read_at) < 2 or not source.last_checked_at:
            return None
        first, *_, last = source.read_at
        usual = (last - first) / (len(source.read_at) - 1)
        return round(max(usual, self.now - source.last_checked_at).total_seconds() / 60)

    def _problems(self, watched: dict[tuple[str, str, str], Watch]) -> list[Problem]:
        problems = []
        for offer in self.data.offers:
            key = (offer.supplier, offer.product, offer.unit)
            record = "/".join(key)
            url = str(offer.url)
            current = next(
                (o for o in self.live.offers if (o.supplier, o.product, o.unit) == key), None
            )
            if current and key in watched and offer.url == watched[key].url:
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
            if source.last_status in GONE:
                since = source.last_checked_at or self.now
                problems.append(
                    Problem(kind="page_gone", record=watch.id, url=str(watch.url), since=since)
                )
        problems += self._shipping_problems()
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


def _marks_sold_out(watch: Watch) -> bool:
    return watch.offer is None and bool(watch.sold_out_words)


def _shares_a_limit(watch: Watch) -> bool:
    """Is it a page of a Shopify shop? Those share servers, so one refusal speaks for them all."""
    if watch.connector == "product_sitemap":
        return True
    return watch.kind == "retailer" and bool(SHOPIFY.search(watch.url.path or ""))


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
    hours: dict[str, datetime] = field(default_factory=dict)
    product: str | None = None
    unit: str | None = None


def _from_event(event: Event) -> Dated:
    """Where the hour is known, the day is the one in Israel, even if it is another in Japan."""
    moments = []
    if event.kind == "sale":
        moments = [("opens", event.start), *([("closes", event.end)] if event.end else [])]
    elif event.kind in ("deadline", "release"):
        moments = [(event.kind, event.start)]
    known = {"opens": event.opens_at, "closes": event.closes_at, "deadline": event.closes_at}
    hours = {moment: at for moment, at in known.items() if at}
    return Dated(
        id=event.id,
        title=Text(en=event.title, he=_hebrew().get(event.title, event.title)),
        url=str(event.source.url),
        status=event.status,
        language=event.language,
        moments=[
            (moment, hours[moment].astimezone(ISRAEL).date() if moment in hours else day)
            for moment, day in moments
        ],
        hours=hours,
    )


@cache
def _hebrew() -> dict[str, str]:
    """The site's translations of the dataset's own English."""
    return json.loads(data_file("he").read_text(encoding="utf-8"))


def _same_site(website, url) -> bool:
    return website is not None and (website.host or "").removeprefix("www.") == (
        url.host or ""
    ).removeprefix("www.")


def _fingerprint(line: str) -> str:
    return hashlib.sha256(line.encode()).hexdigest()[:12]


# ---------- Notifications ----------


REACH = ("direct", "us_forwarding")
ROUNDS = (8, 11, 14, 17, 20, 23)  # hours in Israel
MISSED = timedelta(hours=6)  # how far back the first round-up looks
SHOWN = 3  # open offers in one
NEWS = (  # what a round-up names, if it is about a credible shop or about none
    *("super_hot", "hot_deal", "shipmycards_deal", "good_price", "sealed_case", "new_preorder"),
    *("restock", "price_drop", "new_product", "official", "deadline", "new_supplier"),
    *("shipping_update", "social"),
)


def _at_credible_shops(
    files: daily.Files, units: Iterable[str], now: datetime
) -> tuple[list[Opportunity], list[Opportunity]]:
    """What can be ordered, best first, and what is sold out and watched."""
    listed = [
        o
        for o in (files.opportunities.items if files.opportunities else [])
        if o.origin == "offer" and o.unit in units and outbox.trusted(o) and o.route != "none"
        if now - o.verified_at <= outbox.OPEN_FOR
    ]
    listed.sort(
        key=lambda o: (
            comes_later(o.language),
            o.route not in REACH,
            o.route != "direct",
            premium_of(o) or 0,
        )
    )
    offers = [o for o in listed if o.state in OPEN and not refused(o, now)]
    return offers, [o for o in listed if o.state == "sold_out" and o.monitored]


def send_open_now(
    run: Pass, files: daily.Files, ratings: Mapping[str, Rating], env: dict[str, str], client
) -> int:
    """What can be ordered now, to Discord, when the owner asks for it. Returns how many offers."""
    deck = cards.Deck(run.data, ratings, run.state.rates, run.now, _hebrew())
    offers, waiting = _at_credible_shops(files, outbox.WANTED, run.now)
    embeds = discord.open_now(
        [deck.card(o) for o in offers[:BULK]],
        [deck.card(o) for o in waiting],
        alerts.read_settings(env).language,
        run.now,
    )
    alerts.post_discord(client, env, embeds)
    return len(offers[:BULK])


def _example(run: Pass, files: daily.Files, ratings: Mapping[str, Rating]) -> dict | None:
    """An open offer of a credible shop, to show the owner how news looks. First one that may reach
    them, then the one read last. The card says when that was."""
    offers = [
        o
        for o in (files.opportunities.items if files.opportunities else [])
        if o.origin == "offer" and o.unit in outbox.WANTED and o.state in OPEN and outbox.trusted(o)
    ]
    if not offers:
        return None
    best = max(offers, key=lambda o: (o.route in REACH, o.route != "none", o.verified_at))
    return cards.Deck(run.data, ratings, run.state.rates, run.now, _hebrew()).card(best)


def round_due(now: datetime, last: datetime | None) -> bool:
    """By day only: the one of 23:00 is not sent after midnight."""
    clock = now.astimezone(ISRAEL)
    hour = max((h for h in ROUNDS if h <= clock.hour), default=None)
    if hour is None:
        return False
    slot = clock.replace(hour=hour, minute=0, second=0, microsecond=0)
    return last is None or last < slot


def send_roundup(
    run: Pass, files: daily.Files, ratings: Mapping[str, Rating], env: dict[str, str], client
) -> bool:
    """To Discord every three hours by day. The bot makes its own for Telegram, from cards.json."""
    counted = run.state.round = run.state.round or Round()
    counted.read += len(run.read)
    counted.failed += sum(bool(run.state.sources[w.id].last_error) for w in run.read)
    if not env.get("DISCORD_WEBHOOK_URL", "").strip() or not round_due(run.now, counted.sent_at):
        return False
    deck = cards.Deck(run.data, ratings, run.state.rates, run.now, _hebrew())
    offers, _ = _at_credible_shops(files, outbox.WANTED, run.now)
    pirates = daily.Files.load(files.directory / "one-piece")
    blisters, awaited = _at_credible_shops(pirates, outbox.BLISTERS, run.now)
    known = {c["id"]: c for c in (pirates.cards.cards if pirates.cards else [])}
    since = counted.sent_at or run.now - MISSED
    told = discord.Roundup(
        at=run.now,
        since=since,
        read=counted.read,
        failed=counted.failed,
        news=_news_since(files, since, run.now),
        open=[deck.card(o) for o in offers[:SHOWN]],
        blisters=[known[o.id] for o in blisters if o.id in known][:SHOWN],
        blisters_waiting=len(awaited),
        first=counted.sent_at is None,
    )
    try:
        shown = discord.roundup(told, alerts.read_settings(env).language)
        alerts.post_discord(client, env, [shown])
    except alerts.AlertError as error:
        if error.settled:  # it may have arrived
            run.state.round = Round(sent_at=run.now)
        raise
    run.state.round = Round(sent_at=run.now)
    return True


def _news_since(files: daily.Files, since: datetime, now: datetime) -> list[outbox.Event]:
    """What happened at credible shops and can still be used, and news that is about no shop."""
    offers = {o.id: o for o in (files.opportunities.items if files.opportunities else [])}
    scores = {o.supplier: o.credibility or 0 for o in offers.values() if o.supplier}
    risky = {o.supplier for o in offers.values() if outbox.DANGERS & {*o.gates}}
    selling = {o.supplier for o in offers.values() if outbox.can_order(o, now)}
    found: dict[str, outbox.Event] = {}
    for event in files.outbox.events if files.outbox else []:
        if event.at <= since or event.category not in NEWS:
            continue
        if event.game == GAME.id and event.card:
            offer = offers.get(event.card["id"])
            if offer is None or not outbox.is_open(offer, now) or offer.route == "none":
                continue
            if not outbox.trusted(offer) or offer.unit not in outbox.WANTED:
                continue
        elif event.supplier:
            score = max(event.supplier.get("credibility") or 0, scores.get(event.ref, 0))
            if score < CREDIBLE_SHOP or event.ref in risky:
                continue
            if event.category == "new_supplier" and event.ref not in selling:
                continue
        elif "push" not in event.tags:
            continue
        found[event.key] = event
    # What a new shop sells says that it is new.
    sold = {e.card["supplier"]["id"] for e in found.values() if e.card}
    told = [e for e in found.values() if e.category != "new_supplier" or e.ref not in sold]
    told.sort(key=lambda e: e.at, reverse=True)
    return sorted(told, key=outbox.later)


def share_with_bot(files: daily.Files, parent: Path, now: datetime) -> None:
    """The bot reads one queue and one file of cards. Another game adds what the owner asked for."""
    main = daily.Files.load(parent)
    if not (main.outbox and main.cards and files.outbox and files.cards):
        return
    fresh = [e for e in files.outbox.events if e.at == now and "push" in e.tags]
    tag = GAME.id.replace("-", "_")

    def shared(event: outbox.Event) -> outbox.Event:
        if event.category == "health":  # It is about the system, and names the game in its title.
            return event.model_copy(update={"game": "naruto", "key": f"{event.key}:{GAME.id}"})
        return event.model_copy(update={"tags": [*event.tags, tag]})

    main.outbox.add([shared(e) for e in fresh], timedelta(hours=24), now)
    main.cards.cards = [c for c in main.cards.cards if c.get("game") != GAME.id]
    main.cards.cards += [
        c
        for c in files.cards.cards
        if c["product"]["unit"] in outbox.WANTED
        and (c["supplier"]["credibility"] or 0) >= CREDIBLE_SHOP
    ]
    run_log.write(parent / "outbox.json", main.outbox, indent=None)
    run_log.write(parent / "cards.json", main.cards, indent=None)


def send_events(
    run: Pass,
    name: str,
    send: alerts.Sender,
    queue: list[outbox.Event],
    language: str,
    offers: list[Opportunity] | None = None,  # as they are now
) -> alerts.Outcome:
    """What the queue marks for the owner, and what waits from an earlier pass and still holds."""
    waiting = {*run.state.pending.get(name, [])}
    fresh = [e for e in queue if e.at == run.now and "push" in e.tags]
    late = outbox.still_true([e for e in queue if e.id in waiting], offers, run.now)
    if gone := len(waiting - {e.id for e in (*late, *fresh)}):
        _note(run, name, "dead", gone)
    due = [*(e for e in late if e not in fresh), *fresh]
    if not due:
        return alerts.Outcome()
    return alerts.told(send, alerts.of_events(due, language), [e.id for e in due])


def notify(
    run: Pass,
    env: dict[str, str],
    client: httpx.Client,
    *,
    test: bool,
    problems: list[str],
    worker_sends: bool = False,
    cards: Mapping[str, dict] | None = None,
    queue: list[outbox.Event] | None = None,
    example: dict | None = None,  # an offer for the test message
    offers: list[Opportunity] | None = None,
) -> None:
    """Send to each channel that has its secrets, and record honestly what happened.

    With `worker_sends` the bot's own Worker sends to Telegram, from outbox.json. The other channels
    stay here. `cards` are the offers that the queue describes, by their ids. Without rules
    of the owner's own, what the queue marks with "push" is sent."""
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
        # Alerts matter more than their settings, so send everything that is not minor.
        problems.append(str(error))
        settings = alerts.Settings(rules=[alerts.Rule(priority=2)])

    rates = run.rates
    by_id = {item.id: item for item in run.live.feed}
    if worker_sends and senders.pop("telegram", None):
        channels["telegram"].last_error = None
        run.state.pending.pop("telegram", None)
    for name, send in senders.items():
        channel = channels[name]
        if test:
            channel.last_test_at = run.now
            try:
                send(alerts.test_message(settings.language, example))
                channel.last_error = None
                log.info("%s: test message sent", name)
            except alerts.AlertError as error:
                channel.last_error = str(error)
                problems.append(f"{name}: {error}")
                continue
        if queue is not None and not env.get("NOTIFY_RULES", "").strip():
            outcome = send_events(run, name, send, queue, settings.language, offers)
            _record(run, channel, outcome, problems)
            continue
        waiting = [*run.state.pending.get(name, []), *(item.id for item in run.found)]
        items = [
            by_id[i] for i in waiting if i in by_id and run.now - by_id[i].found_at < PENDING_FOR
        ]
        lost = sum(i not in {item.id for item in items} for i in waiting)
        if lost:
            _note(run, name, "dead", lost)
        outcome = alerts.deliver(name, send, items, settings, run.quotes, rates, run.now, cards)
        _record(run, channel, outcome, problems)


def _record(run: Pass, channel: Channel, outcome: alerts.Outcome, problems: list[str]) -> None:
    name = channel.channel
    run.state.pending[name] = outcome.pending
    if outcome.sent:
        _note(run, name, "sent", outcome.sent, outcome.ids)
    if outcome.error:
        _note(run, name, "failed", 1)
        channel.last_error = outcome.error
        problems.append(f"{name}: {outcome.error}")
    elif outcome.sent:
        channel.last_error, channel.last_sent_at = None, run.now
        log.info("%s: sent", name)


def _note(run: Pass, channel: str, result: str, items: int, ids: Iterable[str] = ()) -> None:
    kept = [d for d in run.state.deliveries if run.now - d.at < system.KEEP_DELIVERIES]
    note = system.Delivery(channel=channel, at=run.now, result=result, items=items, ids=[*ids])  # type: ignore[arg-type]
    kept.append(note)
    run.state.deliveries = kept


def measure_delivery(run: Pass, files: daily.Files) -> None:
    """What is known only after sending."""
    record = run.live.health
    if record is None:
        return
    found = {i.id: i.found_at for i in run.live.feed}
    failing = {c.channel for c in run.live.channels if c.last_error}
    queues = run.state.pending.items()
    pending = [(name, found[i]) for name, ids in queues for i in ids if i in found]
    record.queue = system.Queue(
        waiting=sum(name not in failing for name, _ in pending),
        retrying=sum(name in failing for name, _ in pending),
        dead=sum(d.items for d in run.state.deliveries if d.result == "dead"),
        oldest_at=min((at for _, at in pending), default=None),
    )
    errors = {c.channel: c.last_error for c in run.live.channels if c.configured}
    record.delivery = system.deliveries(run.state.deliveries, errors, run.now)
    record.usage = system.usage(files.runs, run.now)


def gather_intelligence(run: Pass, files: daily.Files, root: Path) -> None:
    """The command center's files. Last, because they also tell how this pass's messages went."""
    from ntintel import guard, intel  # they build on this module

    if not files.opportunities:
        return
    watchdog = root / guard.FILE
    bot = history = None
    if watchdog.exists():
        told = guard.remembered(watchdog)
        bot, history = told.delivery, told.history
    telegram = next((c for c in run.live.health.delivery if c.channel == "telegram"), None)
    if bot and telegram:  # The bot sends to Telegram, so only it can count the messages.
        telegram.sent_24h, telegram.failed_24h = bot.sent_24h, bot.failed_24h
    states = [run.state.sources[w.id] for w in run.watched]
    files.intel, files.profiles = intel.build(
        run.data,
        files.opportunities,
        files.changes.items,
        files.sites,
        files.runs,
        [(s.failures, s.last_status) for s in states],
        bot,
        run.live.health.delivery,
        run.now,
        files.trust,
        history,
    )


# A failed one is as bad as a severe risk. A likeness to another shop is a sign, see risks.py, and a
# young address is neither.
UNSAFE = ("phishing_lists", "https_certificate", "scam_reports")


def credibility_ratings(
    data: Dataset, now: datetime, sites: Sites | None = None, trust: Trust | None = None
) -> dict[str, Rating]:
    from ntintel.risks import serious  # it builds on this module

    records, today = {c.supplier: c for c in data.credibility}, now.astimezone(UTC).date()
    ratings = {}
    for supplier in data.suppliers:
        record = records.get(supplier.id)
        found = assess(supplier, record, today)
        risks = open_risks(supplier, record)
        severe = [str(r.url) for r in risks if r.severity >= RULES["severe_from"]]
        seen = sites.suppliers.get(supplier.id) if sites else None
        severe += [
            c.url or str(supplier.website)
            for c in (seen.checks if seen else [])
            if c.id in UNSAFE and c.result == "failed"
        ]
        watched = trust.suppliers.get(supplier.id) if trust else None
        flags = watched.flags if watched else []
        sign, harsh = serious(supplier, record, sites, now, flags)
        orders, listed = found.categories["fulfilment"], RULES["listing"]
        ratings[supplier.id] = Rating(
            found.score,
            found.band,
            identity=found.categories["identity"].value,
            severe=severe[0] if severe else None,
            researched=found.checked,
            sign=sign,
            harsh=harsh,
            unkept=orders.value is not None
            and orders.value < listed["fulfilment"]
            and orders.confidence >= listed["fulfilment_evidence"],
        )
    return ratings


RATES = "https://api.frankfurter.dev/v2/rates?base=ILS"
# What most shops ask in. A table without one of them is damaged.
MAIN_RATES = ("USD", "EUR", "GBP", "JPY", "CAD", "HKD")
RATE_JUMP = 0.1  # more than this from the last table is no market but a mistake
RATE_STAYS = timedelta(days=3)  # what a smaller currency is still worth by then is no mistake
RATES_KNOWN = timedelta(days=30)  # an older table proves nothing about a new one
RATES_LATE = timedelta(days=7)  # the service has a new table on every working day
# For a shekel, where there is no last table. The other way round is outside of it.
ROUGHLY = {
    "USD": (0.1, 1),
    "EUR": (0.1, 1),
    "GBP": (0.1, 1),
    "JPY": (10, 150),
    "CAD": (0.1, 1.2),
    "HKD": (1, 7),
}


def _rates_once(client: httpx.Client, state: State, now: datetime):
    """Exchange rates, asked for only when something needs them. A table that cannot be right is
    refused, and then the last one stays, with its own date."""
    asked = False

    def rates() -> dict[str, float]:
        nonlocal asked
        if not asked:
            asked = True
            try:
                rows = client.get(RATES).json()
                table = {row["quote"]: float(row["rate"]) for row in rows}
                # One new row says nothing of the others.
                days = [row["date"] for row in rows if row["quote"] in MAIN_RATES]
                on = min(map(date.fromisoformat, days))
            except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
                table, on = {}, None
            if why := _wrong_rates(table, on, state, now):
                log.warning("exchange rates refused: %s", why)
            else:
                table = _sound_rates(table, state, on)
                state.rates, state.rates_on, state.rates_from = table, on, "frankfurter.dev"
        return state.rates

    return rates


def _wrong_rates(
    table: dict[str, float],
    on: date | None,
    state: State,
    now: datetime,
) -> str | None:
    for name in MAIN_RATES:
        if not 0 < table.get(name, 0) < float("inf"):
            return f"{name} is missing"
    if on is None or on > now.date() + timedelta(days=1):
        return "no date"
    if state.rates_on and on < state.rates_on:
        return "older than the last ones"
    if now.date() - on > RATES_LATE:
        return "too old"
    if state.rates and (not state.rates_on or on - state.rates_on < RATES_KNOWN):
        for name in MAIN_RATES:
            last = state.rates.get(name)
            if last and abs(table[name] / last - 1) > RATE_JUMP:
                return f"{name} jumped"
    elif not all(low < table[name] < high for name, (low, high) in ROUGHLY.items()):
        return "a main currency is worth something else"
    return None


def _sound_rates(table: dict[str, float], state: State, on: date) -> dict[str, float]:
    """A mistake in one of the smaller currencies costs only that one, which keeps its last rate.
    A new level that the service still gives some days later is no mistake, and then it is taken."""
    known = not state.rates_on or on - state.rates_on < RATES_KNOWN
    sound, doubted = {}, {}
    for name in table.keys() | state.rates.keys():
        now, was = table.get(name, 0), state.rates.get(name)
        if not 0 < now < float("inf"):
            if was:
                sound[name] = was
        elif not was or not known or abs(now / was - 1) <= RATE_JUMP:
            sound[name] = now
        else:
            first = state.rates_doubted.get(name)
            same = first is not None and abs(now / first.rate - 1) <= RATE_JUMP
            if same and on - first.since >= RATE_STAYS:
                sound[name] = now
                continue
            sound[name] = was
            doubted[name] = first if same else DoubtedRate(rate=now, since=on)
            log.warning("the rate of %s went from %s to %s and waits", name, was, now)
    state.rates_doubted = doubted
    return sound


def _read_discord(
    run: Pass, client: httpx.Client, env: dict[str, str], problems: list[str]
) -> None:
    """Off until the owner has made a server and a bot of their own: SOCIAL.md says how."""
    token, channel = (
        env.get(name, "").strip() for name in ("DISCORD_READ_TOKEN", "DISCORD_READ_CHANNEL")
    )
    if not (token and channel):
        return
    try:
        posts, run.state.discord_after = social.followed_posts(
            client, token, channel, run.state.discord_after
        )
    except social.DiscordError as error:
        problems.append(str(error))
        return
    run.take_posts(posts)


def take_turn(state: State, quick: bool, now: datetime) -> str:
    """Whose turn it is to ask Shopify first. Naruto's pass comes first and decides for them all."""
    others = [g.id for g in read_games() if g.live and g.id != "naruto"]
    kind = "quick" if quick else "whole"
    number = state.turns[kind] = state.turns.get(kind, 0) + 1
    alone = not quick and not (state.quick_at and now - state.quick_at < QUICK_LASTS)
    turn, late = divmod(number, EVERY_TURN["whole_alone" if alone else kind])
    state.turn = "naruto" if late or not others else others[turn % len(others)]
    return state.turn


def turn_at(root: Path) -> str | None:
    """What Naruto's pass on this machine decided."""
    path = root / "state.json"
    return json.loads(path.read_text("utf-8")).get("turn") if path.exists() else None


def on_time(live: Live | None, state: State, now: datetime) -> datetime:
    """The clocks of two machines differ by seconds. One that is further behind would file its
    readings before those that are already there, and the older ones would count as news."""
    last = max(filter(None, (live.ran_at if live else None, state.quick_at)), default=now)
    if last - now > CLOCKS_DIFFER:
        raise SystemExit(f"This machine's clock is behind the last pass, {last:%F %T} UTC")
    return max(last, now)


def main() -> int:
    from ntintel import keep, sites  # they build on this module
    from ntintel.review import review

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # These log full addresses, and some addresses hold a token.
    for name in ("httpx", "httpcore", "urllib3", "pywebpush"):
        logging.getLogger(name).setLevel(logging.ERROR)
    directory = Path(sys.argv[1])
    data = read_dataset()
    if found := find_problems(data):
        raise SystemExit("\n".join(found))
    checks_stores = GAME.id == "naruto"
    root = directory if checks_stores else directory.parent
    run_log.settle(root)
    live, state = load(directory)
    started = on_time(live, state, datetime.now(UTC))
    settings, files, env = read_settings(), daily.Files.load(directory), dict(os.environ)
    # The stores are the same in every game, so only Naruto's pass checks their websites.
    quick = env.get("QUICK") == "true"
    if not checks_stores:
        files.sites = daily.Files.load(directory.parent).sites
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
    habits = rhythm.load(root)
    hosts = {w.url.host for w in data.watch if w.allowed and w.publish and w.url.host}
    shared = {w.url.host for w in data.watch if w.url.host and _shares_a_limit(w)}
    problems: list[str] = []
    # The games are read one after another from one address. When the shops told one of them to slow
    # down, it leaves this file, and the next stops at the first refusal.
    busy = Path(env["SHOPS_BUSY"]) if env.get("SHOPS_BUSY") else None
    if resting := bool(busy and busy.exists()):
        log.info("the shops asked for fewer requests: one more refusal is enough to stop")
    turn = take_turn(state, quick, started) if checks_stores else turn_at(root)
    mine = turn == GAME.id
    patience = (0 if resting else 1) if quick else 1 if resting else SLOW_DOWN_AFTER
    if checks_stores and not mine:
        patience = 0
        log.info("this time %s asks Shopify's shops first", turn)
    with httpx.Client(timeout=10 if quick else 20, follow_redirects=False) as client:
        run = Pass(
            data,
            live,
            state,
            Fetcher(client, hosts, etags=state.etags, shared=shared),
            started,
            _rates_once(client, state, started),
            shop_pages=SHOP_PAGES if checks_stores or not mine else TURN_PAGES,
            patience=patience,
            of_a_shop=None if checks_stores or not mine else QUICK_OF_A_SHOP,
            intervals=settings.intervals,
            quick=quick,
            radar_priority=env.get("NT_RADAR_PRIORITY", ""),
            sentinel=env.get("NT_STOCK_SENTINEL") == "true",
            habits=habits,
        )
        _read_discord(run, client, env, problems)
        run.run()
        if busy and patience and run.told_to_slow_down():
            busy.touch()
        ratings = credibility_ratings(data, run.now, files.sites, files.trust)
        me = run_log.identity(env)
        now = env.get("REPORT_NOW") == "true"
        record = review(run, files, settings, ratings, report_now=now, run_id=me["id"])
        try:
            outside = sites.Outside(client)
            if checks_stores and not quick:
                files.sites = sites.update(files.sites, data, files.trust, outside, run.now)
        except Exception:  # the pages were read already, and that must not be lost
            log.exception("the store websites were not checked")
            problems.append("The store websites were not checked in this pass.")
        if not quick:  # The record is of whole passes, and says that these come on time.
            files.runs.add(record.model_copy(update=me))
            files.runs.describe(settings, datetime.now(UTC))
        if lost := keep.pass_would_lose(root, GAME.live or "", run.live, run.state, files):
            for line in lost:
                print(f"::error::{line}. Nothing is told or saved. See ARCHITECTURE.md")
            if checks_stores:
                keep.refused(root).touch()
            return 1
        test = os.environ.get("TEST_NOTIFICATION") == "true"
        worker = settings.alerts.telegram == "worker"
        env = alerts.environment()
        notify(
            run,
            env,
            client,
            test=test,
            problems=problems,
            worker_sends=worker,
            cards={e.ref: e.card for e in files.outbox.events if e.ref and e.card},
            queue=files.outbox.events,
            example=_example(run, files, ratings) if test else None,
            offers=files.opportunities.items if files.opportunities else None,
        )
        measure_delivery(run, files)
        try:
            gather_intelligence(run, files, root)
        except Exception:  # The alerts and the readings of this pass must not be lost with it.
            log.exception("the command center was not refreshed")
            problems.append("The command center's files were not refreshed in this pass.")
        if checks_stores:
            try:
                if send_roundup(run, files, ratings, env, client):
                    log.info("discord: round-up sent")
            except alerts.AlertError as error:
                problems.append(f"discord: {error}")
        if os.environ.get("OPEN_NOW") == "true" and checks_stores:
            try:
                count = send_open_now(run, files, ratings, env, client)
                log.info("discord: %d open offers sent", count)
            except alerts.AlertError as error:
                problems.append(f"discord: {error}")
    if not checks_stores:
        files.sites = None  # it stays in the one place where the site reads it
    with run_log.Together(root):  # state.json knows what was told, and the others tell it
        store(directory, run.live, run.state)
        if habits:
            habits.learn({s.id: s.country for s in data.suppliers}, run.now)
            run_log.write(root / rhythm.FILE, habits)
        else:
            problems.append(f"{rhythm.FILE} is damaged: the shops' hours were not learned.")
        files.store()
        if not checks_stores:
            share_with_bot(files, directory.parent, run.now)
    ok = sum(s.health == "ok" for s in run.live.sources)
    log.info("%d of %d pages read, %d new", ok, len(run.live.sources), len(run.found))
    for problem in problems:
        print(f"::warning::{problem}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
