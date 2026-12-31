"""What the market looks like today, and what rose or fell since earlier readings.

Prices are what sellers ask, never what buyers paid. A trend compares the same listings with
themselves, in their own currency, so neither an exchange rate nor a new store looks like a rise.
Where nobody read a price early enough, there is no trend, and the file says from when there can be.
No network here.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from statistics import median
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.agent import ZONE
from ntintel.connectors import NOISE, OPEN
from ntintel.dataset import Dataset, Language
from ntintel.evidence import Method, Reading, Record
from ntintel.hot import comparable, premium_of
from ntintel.msrp import estimated_price, official_price
from ntintel.opportunities import Opportunities, Opportunity, shekels

CURRENCY = "USD"
WINDOWS = {
    "day": timedelta(days=1),
    "week": timedelta(days=7),
    "month": timedelta(days=30),
    "quarter": timedelta(days=90),
}
ENOUGH = 3  # shops, before the changes of their listings are called a trend
KEEP = WINDOWS["month"]
CLOSED = ("announced", "interest_list", "sold_out")
UPCOMING = ("announced", "interest_list")
BULK = ("booster_box", "booster_case")
Rates = Mapping[str, float]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Trend(Model):
    status: Literal["ready", "collecting", "too_few"]
    compared: int  # listings read both before the window and inside it
    up: int = 0
    down: int = 0
    same: int = 0
    percent: float | None = None  # the median change of those listings
    ready_on: date | None = None  # Israel's date, while the history is still too short


class Trends(Model):
    day: Trend
    week: Trend
    month: Trend
    quarter: Trend


class Summary(Model):
    offers: int
    open: int
    upcoming: int
    sold_out: int
    unknown: int
    low_over: float | None  # percent over the reference, of what can be ordered now
    median_over: float | None
    measured: int = 0  # offers that those two are worked out from, of all that are open
    trends: Trends


class PriceRange(Model):
    """In the smallest unit of the file's currency, at today's rates."""

    count: int
    low: int
    median: int
    high: int


class PriceReference(Model):
    minor: int
    currency: str
    kind: Literal["official", "estimate"]


class Activity(Model):
    """How lively one package's market is, in the last 30 days or since we began to look."""

    sellers: int  # shops that sell it now
    countries: int
    spread: float | None  # percent: from the lowest price to the highest, over the median
    opened: int  # times that orders opened, a restock included
    sold_out: int
    open_hours: float | None  # the median time a listing stayed open, of those that closed


class Group(Summary):
    product: str
    unit: str
    language: Language
    prices: PriceRange | None
    reference: PriceReference | None
    activity: Activity


class About(Model):
    offer: str  # the id in opportunities.json
    supplier: str
    product: str
    unit: str


class Move(About):
    currency: str
    before_minor: int
    after_minor: int
    percent: float
    before_at: AwareDatetime  # when the earlier price was last seen
    at: AwareDatetime
    url: str


class Opening(About):
    before: str
    after: str
    at: AwareDatetime
    url: str


class Deal(Model):
    offer: str
    unit: str
    percent: float
    reference: Literal["official", "estimate"]


class Point(Model):
    at: AwareDatetime
    state: str | None
    price_minor: int | None
    currency: str | None
    method: Method


class Series(About):
    checked_at: AwareDatetime
    points: list[Point]  # oldest first, one where the price or the state changed


class Market(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    currency: str = CURRENCY
    rates_on: date | None = None  # the day of the exchange rates, and who gave them
    rates_from: str | None = None
    since: AwareDatetime | None  # the first price that the monitoring read
    all: Summary
    units: dict[str, Summary]
    groups: list[Group]
    moves: list[Move]  # newest first
    openings: list[Opening]
    deals: list[Deal]  # the lowest against its reference first
    series: list[Series]


@dataclass
class Listing:
    item: Opportunity
    prices: list[Reading] = field(default_factory=list)  # newest first
    states: list[Reading] = field(default_factory=list)

    @property
    def about(self) -> dict[str, str]:
        item = self.item
        return {
            "offer": item.id,
            "supplier": item.supplier or "",
            "product": item.product,
            "unit": item.unit or "",
        }

    @property
    def like(self) -> list[Reading]:
        """The prices that can be compared with the newest one: read the same way, on the same
        page, in the same currency. Some shops show another price in another country, so what a
        person saw and what the program saw are two series."""
        if not self.prices or not self.prices[0].amount:
            return []
        last, found = self.prices[0], []
        for reading in self.prices:
            if (reading.method, reading.url) != (last.method, last.url) or not reading.amount:
                break
            if reading.amount.currency != last.amount.currency:  # type: ignore[union-attr]
                break
            found.append(reading)
        return found


def build(
    ranked: Opportunities,
    records: Mapping[tuple[str, str], Record],
    data: Dataset,
    rates: Rates,
    now: datetime,
) -> Market:
    listings = [_listing(i, records) for i in ranked.items if i.origin == "offer" and i.supplier]
    groups: dict[tuple[str, str], list[Listing]] = {}
    for listing in listings:
        groups.setdefault((listing.item.product, listing.item.unit or ""), []).append(listing)
    # A reader may note a price from an old post, which is not when we began to look.
    prices = [r for x in listings for r in x.prices if r.amount and r.method == "monitoring"]
    return Market(
        generated_at=now,
        since=min((r.first_at for r in prices), default=None),
        all=_summary(listings, now),
        units={u: _summary([x for x in listings if x.item.unit == u], now) for u in BULK},
        groups=[
            Group(
                **_summary(members, now).model_dump(),
                product=product,
                unit=unit,
                language=members[0].item.language,
                prices=_range(members, rates),
                reference=_reference(data, product, unit),
                activity=_activity(members, rates, now),
            )
            for (product, unit), members in sorted(groups.items())
        ],
        moves=_newest(m for x in listings if _sound(x.item) for m in _moves(x, now)),
        openings=_newest(opening for x in listings for opening in _openings(x, now)),
        deals=_deals(listings),
        series=[_series(x) for x in listings if any(r.amount for r in x.prices)],
    )


def _listing(item: Opportunity, records: Mapping[tuple[str, str], Record]) -> Listing:
    record = records.get(("opportunity", item.id))
    facts = record.facts if record else {}
    return Listing(item, facts.get("price", []), facts.get("state", []))


def _newest(found: Iterable) -> list:
    return sorted(found, key=lambda each: (each.at, each.offer), reverse=True)


def _is_open(item: Opportunity) -> bool:
    return item.state in OPEN and item.stage in ("pending", "active")


def _sound(item: Opportunity) -> bool:
    """A price of this package, and one that nobody has to look at first."""
    return comparable(item) and "price_too_low" not in item.gates


def _over(listings: list[Listing]) -> list[float]:
    found = (premium_of(x.item) for x in listings if _is_open(x.item) and _sound(x.item))
    return sorted(percent for percent in found if percent is not None)


def _summary(listings: list[Listing], now: datetime) -> Summary:
    states = [x.item.state for x in listings]
    can_order = sum(_is_open(x.item) for x in listings)
    upcoming, sold_out = sum(s in UPCOMING for s in states), states.count("sold_out")
    over = _over(listings)
    return Summary(
        offers=len(listings),
        open=can_order,
        upcoming=upcoming,
        sold_out=sold_out,
        # Also a listing that was open and may not be any more: its page was not read for long.
        unknown=len(listings) - can_order - upcoming - sold_out,
        low_over=over[0] if over else None,
        median_over=round(median(over), 1) if over else None,
        measured=len(over),
        trends=Trends(**{name: _trend(listings, size, now) for name, size in WINDOWS.items()}),
    )


def _trend(listings: list[Listing], window: timedelta, now: datetime) -> Trend:
    """Of what can be ordered now and could be then. A listing that sold out keeps its last price,
    and would make any market look calm."""
    then, changes, starts = now - window, [], {}
    shops: set[str | None] = set()
    for listing in listings:
        readings, item = listing.like, listing.item
        if not readings or not _sound(item) or not _is_open(item):
            continue
        if now - readings[0].last_at > WINDOWS["day"]:
            continue
        began = readings[-1].first_at
        starts[item.supplier] = min(began, starts.get(item.supplier, began))
        earlier = next((r for r in readings if r.first_at <= then), None)
        # A price nobody read again inside the window is not a price that stayed the same.
        was = next((r.value for r in listing.states if r.first_at <= then), None)
        if earlier and earlier.amount and readings[0].amount and was in OPEN:
            change = readings[0].amount.minor / earlier.amount.minor - 1
            changes.append(0 if abs(change) < NOISE else change * 100)
            shops.add(item.supplier)
    if len(shops) < ENOUGH:
        soon = sorted(starts.values())[ENOUGH - 1] + window if len(starts) >= ENOUGH else None
        if soon and soon > now:
            day = soon.astimezone(ZONE).date()
            return Trend(status="collecting", compared=len(changes), ready_on=day)
        return Trend(status="too_few", compared=len(changes))
    return Trend(
        status="ready",
        compared=len(changes),
        up=sum(c > 0 for c in changes),
        down=sum(c < 0 for c in changes),
        same=changes.count(0),
        percent=round(median(changes), 1),
    )


def _range(listings: list[Listing], rates: Rates) -> PriceRange | None:
    dollars = rates.get(CURRENCY)
    found = [
        shekels(x.item.price_minor, x.item.currency, rates)
        for x in listings
        if _is_open(x.item) and _sound(x.item)
    ]
    minor = [round(price * dollars * 100) for price in found if price and dollars]
    if not minor:
        return None
    return PriceRange(
        count=len(minor), low=min(minor), median=round(median(minor)), high=max(minor)
    )


def _reference(data: Dataset, product: str, unit: str) -> PriceReference | None:
    found, kind = official_price(data, product, unit, None), "official"
    if found is None:
        found, kind = estimated_price(data, product, unit), "estimate"
    if found is None:
        return None
    return PriceReference(minor=found.price.minor, currency=found.price.currency, kind=kind)


def _moves(listing: Listing, now: datetime) -> Iterable[Move]:
    """Small steps are left out until together they are more than noise."""
    before: Reading | None = None
    for after in reversed(listing.like):
        assert after.amount
        if before is None or not before.amount:
            before = after
            continue
        if abs(after.amount.minor / before.amount.minor - 1) < NOISE:
            continue
        before, earlier = after, before
        if now - after.first_at > KEEP:
            continue
        assert earlier.amount
        yield Move(
            **listing.about,
            currency=after.amount.currency,
            before_minor=earlier.amount.minor,
            after_minor=after.amount.minor,
            percent=round((after.amount.minor / earlier.amount.minor - 1) * 100, 1),
            before_at=earlier.last_at,
            at=after.first_at,
            url=after.url or listing.item.url,
        )


def _openings(listing: Listing, now: datetime) -> Iterable[Opening]:
    """Orders that opened or closed. "Unknown" in between says nothing."""
    known = [r for r in listing.states if r.value in (*OPEN, *CLOSED)]
    for after, before in zip(known, known[1:], strict=False):
        if (after.value in OPEN) != (before.value in OPEN) and now - after.first_at <= KEEP:
            yield Opening(
                **listing.about,
                before=before.value or "",
                after=after.value or "",
                at=after.first_at,
                url=after.url or listing.item.url,
            )


def _activity(listings: list[Listing], rates: Rates, now: datetime) -> Activity:
    selling = [x.item for x in listings if _is_open(x.item)]
    turned = [opening for x in listings for opening in _openings(x, now)]
    stayed = []
    for listing in listings:
        known = [r for r in listing.states if r.value in (*OPEN, *CLOSED)]
        for after, before in zip(known, known[1:], strict=False):
            if after.value == "sold_out" and before.value in OPEN and now - after.first_at <= KEEP:
                stayed.append((after.first_at - before.first_at).total_seconds() / 3600)
    prices = _range(listings, rates)
    return Activity(
        sellers=len({i.supplier for i in selling}),
        countries=len({i.country for i in selling if i.country}),
        spread=round((prices.high - prices.low) / prices.median * 100, 1)
        if prices and prices.count > 1
        else None,
        opened=sum(o.after in OPEN for o in turned),
        sold_out=sum(o.after == "sold_out" for o in turned),
        open_hours=round(median(stayed), 1) if stayed else None,
    )


def _deals(listings: list[Listing]) -> list[Deal]:
    found = []
    for item in (x.item for x in listings if x.item.unit in BULK):
        percent = premium_of(item)
        if _is_open(item) and _sound(item) and percent is not None:
            kind = "official" if item.prices.msrp else "estimate"
            found.append(Deal(offer=item.id, unit=item.unit, percent=percent, reference=kind))
    return sorted(found, key=lambda deal: (deal.percent, deal.offer))


def _series(listing: Listing) -> Series:
    points: list[Point] = []
    for at in sorted({r.first_at for r in (*listing.prices, *listing.states)}):
        price = next((r for r in listing.prices if r.first_at <= at), None)
        state = next((r for r in listing.states if r.first_at <= at), None)
        latest = max((r for r in (price, state) if r), key=lambda r: r.first_at)
        amount = price.amount if price else None
        point = Point(
            at=at,
            state=state.value if state else None,
            price_minor=amount.minor if amount else None,
            currency=amount.currency if amount else None,
            method=latest.method,
        )
        if not points or point.model_copy(update={"at": points[-1].at}) != points[-1]:
            points.append(point)
    return Series(**listing.about, checked_at=listing.item.verified_at, points=points)
