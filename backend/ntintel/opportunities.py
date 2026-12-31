"""Open offers and posts, scored and sorted: what to look at first, and what to verify first.

The score is apart from the seller's credibility, which is only one part of it. It is the least
that the offer is worth: a part that is not known earns nothing, so knowing less about an offer
never lifts it. The coverage says how much is known. No network and no database here.
"""

from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import median
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from ntintel.addresses import own
from ntintel.agent import FACTORS, ZONE, AgentSettings, Factor
from ntintel.allocation import Allocation, allocation, terms_of
from ntintel.checkout import Purchase, checkout_of
from ntintel.connectors import NOISE, OPEN, ZERO_DECIMAL, last_stated
from ntintel.credibility import is_protected, takes_paypal, ways_to_pay
from ntintel.dataset import (
    AllocationTerms,
    Dataset,
    Language,
    Money,
    Offer,
    Post,
    Supplier,
    comes_later,
)
from ntintel.grade import GRADES, Grade, grade
from ntintel.hot import (
    BIG_DROP,
    SUPER_ONLY,
    Check,
    Comparable,
    Doubt,
    Fall,
    Landed,
    Listed,
    Official,
    PerPiece,
    Previous,
    Prices,
    Reviews,
    Route,
    Said,
    Stood,
    TierChange,
    boosts,
    classify,
    comparable,
    explain,
    fell,
    holds,
    implausible,
    is_promising,
    premium_of,
    read_reviews,
    route,
    run_checks,
    tier_change,
    too_low,
)
from ntintel.identity import check_offer
from ntintel.items import money
from ntintel.msrp import estimated_premium, estimated_price, official_price, premium
from ntintel.shipping import israel_price, reaches_warehouse
from ntintel.value import measure, priced_as_one

Tier = Literal[
    "super_hot",
    "hot",
    "hot_forwarding",  # as good as hot, but only through the owner's warehouse in the US
    "interesting",
    "standard",
    "needs_verification",
    "expired",
]
TIERS: tuple[Tier, ...] = get_args(Tier)  # the best first
HOT: tuple[Tier, ...] = ("super_hot", "hot", "hot_forwarding")
RENAMED = {"good": "interesting", "watch": "standard"}  # in files from before 24 December 2026
# Where an opportunity is in its life. Nothing is deleted: a closed one stays for its history,
# and comes back to life when a reading shows that it can be ordered again.
Stage = Literal["pending", "active", "unavailable", "expired", "archived"]
Flag = Literal["restocked", "updated", "unreachable", "stale", "conflicting"]
ARCHIVE_AFTER = timedelta(days=30)
RECENT = timedelta(days=7)
MARKET_MINIMUM = 3  # other sellers' prices needed before there is a market to compare with
FALL_STANDS = timedelta(days=14)  # that a price has to be read again before age alone explains it
LEAP = 60  # percent up. The monitoring holds such a price as well, see JUMP in cloud.py
ALIKE = 1.25  # times the price. A shop that asks up to this much confirms it
CASE_BOXES = 12
EXTRA: Factor = "quantity"
POSTS = ("preorder", "interest_list", "allocation", "restock")
POST_STATE = {
    "preorder": "preorder",
    "interest_list": "interest_list",
    "allocation": "announced",
    "restock": "in_stock",
}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class FactorScore(Model):
    id: Factor
    weight: int
    earned: float | None  # points out of the weight; None when it is not known


class Claimed(Model):
    value: str
    url: str


class Conflict(Model):
    """Two sources that disagree. Both are shown, because choosing one would be a guess."""

    field: str
    values: list[Claimed]


class Opportunity(Model):
    id: str
    origin: Literal["offer", "post"]
    url: str
    also_at: list[str] = []
    supplier: str | None
    supplier_name: str
    country: str | None
    product: str
    language: Language
    language_stated: bool = True  # false when the shop's page does not name it
    unit: str | None
    state: str
    # Where the page says nothing of the stock, or did not until now: what was said before.
    stated: str | None = Field(default=None, exclude_if=lambda value: value is None)
    price_minor: int | None
    currency: str | None
    price_kind: Literal["full", "deposit"] = "full"  # what the price buys
    quantity: int | None
    max_per_customer: int | None = None
    deposit_minor: int | None
    deposit_currency: str | None
    premium: float | None
    market_gap: float | None  # percent from the median asking price of other sellers
    credibility: int | None
    ships_to_israel: str
    paypal: bool | None
    # Whether a buyer can get money back through a way to pay for this. None: not known.
    protected: bool | None = None
    deadline: date | None
    status: Literal["unverified", "corroborated", "verified"]
    discovered_at: AwareDatetime
    verified_at: AwareDatetime  # when its source was last read
    closed_at: AwareDatetime | None = None
    reopened_at: AwareDatetime | None = None
    changed_at: AwareDatetime | None = None  # the last change that matters
    # Its page is read by the scheduled job, and was read well lately.
    monitored: bool = False
    # Whose reading the state and the price are. None in files from before it was kept.
    read_by: Literal["monitoring", "research"] | None = Field(
        default=None, exclude_if=lambda who: who is None
    )
    # Since when the shop answers that the page is gone.
    gone_at: AwareDatetime | None = Field(default=None, exclude_if=lambda at: at is None)
    # Not on the shop's own website, so its score says nothing of this page. See addresses.py.
    elsewhere: bool = Field(default=False, exclude_if=lambda value: not value)
    reviews: Reviews | None = None
    route: Route = "unknown"
    to_warehouse: bool = False  # it reaches the owner's warehouse in the USA
    purchase: Purchase | None = None  # how far buying it was seen to work. None for a post
    # How sure it is that the goods will come. Apart from the seller's credibility.
    allocation: Allocation | None = None
    identity: Listed | None = None  # None where the shop's title was not recorded
    prices: Prices = Prices()
    score: int  # the least it is worth: what is not known earns nothing
    coverage: int
    rank: int | None = None  # its place among all of them, 1 is the first
    tier: Tier
    tier_changed: TierChange | None = None
    # How far a buyer can rely on it, and what decided that. None once it is over. See grade.py.
    grade: Grade | None = None
    grade_because: list[str] = []
    promising: bool = False  # it needs verification, and looks worth the work
    stage: Stage = "pending"
    flags: list[Flag] = []
    conflicts: list[Conflict] = []
    factors: list[FactorScore]
    checks: list[Check] = []
    gates: list[str]  # what stands between it and being hot
    reasons: list[Said] = []
    limits: list[Said] = []

    @model_validator(mode="before")
    @classmethod
    def _older_file(cls, raw: object) -> object:
        if isinstance(raw, dict) and raw.get("tier") in RENAMED:
            raw = raw | {"tier": RENAMED[raw["tier"]]}
        if isinstance(raw, dict) and "checks" not in raw:
            raw = raw | {"factors": []}  # They had other names and weights.
        return raw


def reader(item: Opportunity) -> Literal["monitoring", "research"]:
    """Whose reading its state and price are."""
    return item.read_by or ("monitoring" if item.monitored else "research")


class Blocker(Model):
    gate: str
    count: int


class Opportunities(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    counts: dict[Tier, int] = {}
    blockers: list[Blocker] = []  # what keeps open offers from being hot, the most common first
    items: list[Opportunity]  # by `rank`


@dataclass(frozen=True)
class Rating:
    score: int | None  # None when there is too little evidence to rate the supplier
    label: str
    identity: float | None = None  # how well it is known who runs the shop, 0 to 1
    severe: str | None = None  # the page about an open risk that rules the shop out
    researched: bool = False  # somebody looked into its background
    sign: str | None = None  # the page about a serious sign that nobody has cleared up
    harsh: str | None = None  # the page about something serious that is known for certain
    unkept: bool = False  # most of what buyers say of their orders is bad


@dataclass(frozen=True)
class Attempt:
    """The last look at an opportunity's page outside the dataset's own dates."""

    verified_at: datetime | None  # when it was last read and found right
    failures: int  # in a row since then


@dataclass(frozen=True)
class Current:
    """What monitoring last read, newer than the dataset."""

    state: str
    price_minor: int | None
    currency: str | None
    checked_at: datetime
    stated: str | None = None
    too_low: int | None = None  # percent, see `priced_as_one` in value.py
    lately: bool = True  # and is still read on time
    gone_at: datetime | None = None


def total(factors: list[FactorScore], weights: Mapping[str, int]) -> tuple[int, int]:
    """Score and coverage, both 0 to 100. The twin of `total` in frontend/src/agent.ts.

    How many there are can be known only of goods that exist, so it is worth points on top and is
    not missed where it is unknown. The other parts alone can fill the scale.
    """
    known = earned = everything = extra = 0.0
    for factor in factors:
        weight = weights[factor.id]
        everything += weight
        extra += weight if factor.id == EXTRA else 0
        if factor.earned is not None and factor.weight:
            known += weight
            earned += weight * factor.earned / factor.weight
    scale = everything - extra or everything
    score = min(100, int(100 * earned / scale + 0.5)) if scale else 0
    return score, int(100 * known / everything + 0.5) if everything else 0


def between(value: float, best: float, worst: float) -> float:
    """1 at `best` or better, 0 at `worst` or worse, a straight line in between."""
    return min(1.0, max(0.0, (worst - value) / (worst - best)))


def shekels(minor: int | None, currency: str | None, rates: Mapping[str, float]) -> float | None:
    if not minor or not currency:
        return None
    rate = {"ILS": 1.0, **rates}.get(currency)
    return minor / (1 if currency in ZERO_DECIMAL else 100) / rate if rate else None


def _minor(money: Money | None) -> tuple[int | None, str | None]:
    return (money.minor, money.currency) if money else (None, None)


def _post_id(post: Post, product: str) -> str:
    return f"post:{post.id}" if len(post.products) == 1 else f"post:{post.id}/{product}"


def _proof(item: Opportunity) -> tuple[int, bool]:
    """What was seen to work up to the shipping step or the cart, and then what the store is
    likely to get."""
    tried = {"shipping": -2, "checkout": -1}.get(item.purchase.stage, 0) if item.purchase else 0
    sure = item.allocation is not None and item.allocation.level in ("high", "medium")
    return tried, not sure


class Ranking:
    def __init__(
        self,
        data: Dataset,
        settings: AgentSettings,
        now: datetime,
        *,
        current: Mapping[tuple[str, str, str], Current] | None = None,
        ratings: Mapping[str, Rating] | None = None,
        rates: Mapping[str, float] | None = None,
        before: Opportunities | None = None,
        attempts: Mapping[str, Attempt] | None = None,
    ) -> None:
        self.data, self.settings, self.now = data, settings, now
        self.current, self.ratings, self.rates = current or {}, ratings or {}, rates or {}
        self.attempts = attempts or {}
        self.before = {o.id: o for o in before.items} if before else {}
        self.today = now.astimezone(ZONE).date()
        self.products = {p.id: p for p in data.products}
        self.suppliers = {s.id: s for s in data.suppliers}
        self.channels = {c.id: c for c in data.channels}
        self.records = {c.supplier: c for c in data.credibility}
        self.reviews = {c.supplier: read_reviews(c, self.today) for c in data.credibility}
        self.terms: dict[str, list[AllocationTerms]] = {}
        for row in data.allocations:
            self.terms.setdefault(row.supplier, []).append(row)
        self.offers = {(o.supplier, o.product, o.unit): o for o in data.offers}
        self.checkouts = {(c.supplier, c.product, c.unit): c for c in data.checkouts}
        self.duplicates = 0

    def rank(self) -> Opportunities:
        found = [self._from_offer(o) for o in self.data.offers]
        found = self._join(found, [o for p in self.data.posts for o in self._from_post(p)])
        self._other_packages(found)
        # A price that is hardly the price of this package says nothing about the market either.
        likely = [o for o in found if comparable(o) and not too_low(self._above(o))]
        asked = self._piece_prices(likely, self._credible(likely))
        for item in found:
            self._follow_price(item, asked)
        priced = [o for o in likely if not fell(o)]
        market = [
            (o.product, o.unit, o.supplier or o.id, price)
            for o in priced
            if (price := shekels(o.price_minor, o.currency, self.rates))
        ]
        credible = self._credible(priced)
        self.pieces = self._piece_prices(priced, credible)
        for item in found:
            self._score(item, market, credible)
        found.sort(key=self._place)
        for place, item in enumerate(found, 1):
            item.rank = place
        blocked = Counter(g for o in found if o.tier not in (*HOT, "expired") for g in o.gates)
        for gate in SUPER_ONLY:  # They do not keep an offer from being hot.
            del blocked[gate]
        return Opportunities(
            generated_at=self.now,
            counts={tier: sum(o.tier == tier for o in found) for tier in TIERS},
            blockers=[Blocker(gate=g, count=n) for g, n in blocked.most_common()],
            items=found,
        )

    def _credible(self, found: list[Opportunity]) -> set[str]:
        least = self.settings.thresholds.min_credibility
        return {
            o.supplier or o.id for o in found if (o.credibility or 0) >= least and o.state in OPEN
        }

    def _place(self, item: Opportunity) -> tuple:
        """The one order that every page and message uses, the best first. Nothing in it is better
        for being unknown. Of what is not proven, a price near the reference comes first, because
        it is worth the work of checking."""
        above, piece = premium_of(item), item.prices.per_piece
        near = above is not None and above <= self.settings.thresholds.max_premium
        sure = item.grade not in ("insufficient_evidence", "high_risk")
        return (
            item.tier == "expired",
            GRADES.index(item.grade) if item.grade else 0,
            comes_later(item.language),
            item.state not in OPEN,
            TIERS.index(item.tier) if sure else 0,
            _proof(item) if sure else not near or "price_too_low" in item.gates,
            -len(boosts(item, self.suppliers.get(item.supplier or ""))) if item.tier in HOT else 0,
            -item.score,
            # Beside the other shops, where nothing better is known.
            piece.gap if piece and piece.gap is not None else float("inf"),
            -item.coverage,
            item.id,
        )

    def _above(self, item: Opportunity) -> float | None:
        """Percent above the official price, or above the owner's reference where there is none."""
        about = (item.price_minor, item.currency)
        found = premium(self.data, item.product, item.unit, *about, item.country, self.rates)
        if found is None and not official_price(self.data, item.product, item.unit, item.country):
            found = estimated_premium(self.data, item.product, item.unit, *about, self.rates)
        return found

    def _blank(self, **fields) -> Opportunity:
        """The facts, before anything is worked out from them."""
        earlier = self.before.get(fields["id"])
        if earlier:
            fields["discovered_at"] = earlier.discovered_at
            fields["reopened_at"] = earlier.reopened_at
        if fields["state"] == "unknown":
            was = [earlier.state, earlier.stated] if earlier else []
            fields["stated"] = last_stated([fields.get("stated"), *was])
        looked = self.attempts.get(fields["id"])
        if looked and looked.verified_at:
            fields["verified_at"] = max(fields["verified_at"], looked.verified_at)
        return Opportunity(
            **fields,
            premium=None,
            market_gap=None,
            score=0,
            coverage=0,
            tier="standard",
            factors=[],
            gates=[],
        )

    def _seller(self, supplier: Supplier | None, state: str, offer: Offer | None = None) -> dict:
        rating = self.ratings.get(supplier.id) if supplier else None
        record = self.records.get(supplier.id) if supplier else None
        return {
            "supplier": supplier.id if supplier else None,
            "credibility": rating.score if rating else None,
            "ships_to_israel": supplier.shipping.status if supplier else "not_investigated",
            "to_warehouse": supplier is not None and reaches_warehouse(supplier),
            "paypal": takes_paypal(supplier, record, offer, state) if supplier else None,
            "protected": is_protected(ways_to_pay(supplier, record, offer, state))
            if supplier
            else None,
            "reviews": self.reviews.get(supplier.id) if supplier else None,
        }

    def _identity(self, offer: Offer, percent: float | None = None) -> Listed | None:
        found = check_offer(self.data, offer, percent)
        return found and Listed(
            confidence=found.confidence,
            comparable=found.comparable,
            warnings=[Doubt(id=w.id, value=w.value) for w in found.warnings],
        )

    def _from_offer(self, offer: Offer) -> Opportunity:
        supplier, product = self.suppliers[offer.supplier], self.products[offer.product]
        key = (offer.supplier, offer.product, offer.unit)
        price, currency = _minor(offer.price)
        state, checked = offer.state, offer.checked_at
        now, stated, identity = self.current.get(key), None, self._identity(offer)
        newer = now is not None and now.checked_at > checked
        if newer:
            stated = now.stated
            if now.too_low:  # The page's price is not of this package.
                low = Doubt(id="price_low", value=str(now.too_low))
                said = identity.warnings if identity else []
                identity = Listed(confidence="possible", comparable=False, warnings=[*said, low])
            state, price, currency, checked = (
                now.state,
                now.price_minor,
                now.currency,
                now.checked_at,
            )
        return self._blank(
            id=f"offer:{'/'.join(key)}",
            origin="offer",
            url=str(offer.url),
            supplier_name=supplier.name,
            country=supplier.country,
            product=offer.product,
            language=product.language,
            language_stated=offer.language_stated,
            unit=offer.unit,
            state=state,
            stated=stated,
            price_minor=price,
            currency=currency,
            price_kind=offer.price_kind,
            identity=identity,
            quantity=None if newer else offer.quantity,
            max_per_customer=offer.max_per_customer,
            monitored=now is not None and now.lately,
            read_by="monitoring" if newer else "research",
            gone_at=now.gone_at if newer else None,
            elsewhere=not own(supplier, offer.url),
            deposit_minor=None,
            deposit_currency=None,
            deadline=None,
            status=offer.status,
            discovered_at=offer.checked_at,
            verified_at=checked,
            **self._seller(supplier, state, offer),
        )

    def _from_post(self, post: Post) -> list[Opportunity]:
        """One for each product, because each is compared with its own prices."""
        if post.kind not in POSTS:
            return []
        channel = self.channels[post.channel]
        supplier = self.suppliers.get(channel.supplier or "")
        price, currency = _minor(post.price)
        deposit, deposit_currency = _minor(post.deposit)
        return [
            self._blank(
                id=_post_id(post, product),
                origin="post",
                url=str(post.url),
                also_at=[str(u) for u in post.also_at],
                supplier_name=supplier.name if supplier else channel.name,
                country=supplier.country if supplier else channel.country,
                product=product,
                language=self.products[product].language,
                unit=post.unit,
                state=POST_STATE[post.kind],
                price_minor=price,
                currency=currency,
                quantity=post.quantity,
                deposit_minor=deposit,
                deposit_currency=deposit_currency,
                deadline=post.deadline,
                status=post.status,
                discovered_at=post.discovered_at,
                verified_at=post.checked_at,
                **self._seller(supplier, POST_STATE[post.kind]),
            )
            for product in post.products
        ]

    def _join(self, offers: list[Opportunity], posts: list[Opportunity]) -> list[Opportunity]:
        """A shop's post about something in its own shop is the same opportunity, told twice."""
        known = {(o.supplier, o.product, o.unit): o for o in offers}
        kept = [*offers]
        for post in posts:
            offer = known.get((post.supplier, post.product, post.unit)) if post.supplier else None
            if offer is None:
                kept.append(post)
                continue
            self.duplicates += 1
            offer.also_at = [*dict.fromkeys([*offer.also_at, post.url, *post.also_at])]
            offer.conflicts += _conflicts(offer, post)
            offer.deadline = offer.deadline or post.deadline
            if offer.deposit_minor is None:
                offer.deposit_minor = post.deposit_minor
                offer.deposit_currency = post.deposit_currency
        return kept

    # ---------- Scoring ----------

    def _piece_prices(
        self, found: list[Opportunity], credible: set[str]
    ) -> dict[tuple[str, str], dict[str, float]]:
        """The lowest price of one piece at each credible shop, of what was read lately."""
        lately = timedelta(days=self.settings.thresholds.stale_days)
        # What only one source says is in a package does not tell what others ask for a piece.
        prices: dict[tuple[str, str], dict[str, float]] = {}
        for item in found:
            seller = item.supplier or item.id
            size = measure(self.products[item.product], item.unit)
            amount = shekels(item.price_minor, item.currency, self.rates)
            fresh = self.now - item.verified_at <= lately
            if not (size and size.confirmed and amount and fresh and seller in credible):
                continue
            if item.state not in OPEN:
                continue
            sellers = prices.setdefault((item.product, size.piece), {})
            each = amount / size.count
            sellers[seller] = min(each, sellers.get(seller, each))
        return prices

    def _per_piece(self, item: Opportunity, price: float) -> PerPiece | None:
        size = measure(self.products[item.product], item.unit)
        if size is None:
            return None
        sellers = self.pieces.get((item.product, size.piece), {})
        others = [p for seller, p in sellers.items() if seller != (item.supplier or item.id)]
        each = price / size.count
        middle = median(others) if others else None
        gap = None
        if middle and len(others) >= MARKET_MINIMUM:
            gap = round((each / middle - 1) * 100, 1)
        if gap is not None and gap < 0 and not size.confirmed and not too_low(gap):
            gap = None  # It may only make the offer look worse.
        return PerPiece(
            piece=size.piece,
            count=size.count,
            ils=round(each, 2),
            sellers=len(others),
            lowest_ils=round(min(others), 2) if others else None,
            median_ils=round(middle, 2) if middle else None,
            gap=gap,
        )

    def _score(self, item: Opportunity, market: list[tuple], credible: set[str]) -> None:
        others: dict[str, float] = {}
        for product, unit, seller, amount in market:
            if (product, unit) == (item.product, item.unit) and seller != (
                item.supplier or item.id
            ):
                others[seller] = min(amount, others.get(seller, amount))
        self._compare(item, others, credible)
        above = premium_of(item)
        if item.identity and above is not None:  # A price far too low is a doubt of its own.
            offer = self.offers[item.supplier, item.product, item.unit]
            item.identity = self._identity(offer, None if item.prices.checked_at else above)
        if item.supplier:
            item.allocation = allocation(
                item.state,
                self.products[item.product].release_date,
                terms_of(self.terms.get(item.supplier, []), item.supplier, item.product),
                self.suppliers.get(item.supplier),
                self.records.get(item.supplier),
                self.today,
            )
        parts, weights = self._parts(item), self.settings.weights
        item.factors = [
            FactorScore(
                id=name,
                weight=weights[name],
                earned=None if parts[name] is None else round(weights[name] * parts[name], 2),
            )
            for name in FACTORS
        ]
        item.score, item.coverage = total(item.factors, weights)
        supplier, limits = self.suppliers.get(item.supplier or ""), self.settings.thresholds
        item.route = route(item)
        if item.origin == "offer":
            item.purchase = checkout_of(
                supplier,
                self.checkouts.get((item.supplier, item.product, item.unit)),
                state=item.state,
                seen_at=item.verified_at,
                limit=item.max_per_customer,
                now=self.now,
            )
        rating = self.ratings.get(item.supplier or "")
        item.checks, item.gates = run_checks(item, supplier, rating, limits, self.now)
        if item.elsewhere and "listing_unconfirmed" not in item.gates:
            item.gates.append("listing_unconfirmed")  # The shop itself does not show it.
        closed = item.deadline is not None and item.deadline < self.today
        item.tier = (
            "expired" if closed or item.state == "sold_out" else classify(item, limits)  # type: ignore[assignment]
        )
        item.promising = is_promising(item, limits)
        item.grade, item.grade_because = grade(item, self.now)
        earlier = self.before.get(item.id)
        if earlier:
            changed = tier_change(earlier.tier, earlier.gates, item, self.now)
            item.tier_changed = changed or earlier.tier_changed
        if item.tier == "expired":
            was = earlier.closed_at if earlier else None
            item.closed_at = was or (self.now if earlier else item.verified_at)
        elif earlier and earlier.tier == "expired":
            item.reopened_at = self.now
        item.stage, item.flags = self._stage(item), self._flags(item)
        item.reasons, item.limits = explain(item, supplier, limits, self.now)

    def _compare(self, item: Opportunity, others: dict[str, float], credible: set[str]) -> None:
        """The price beside Bandai's, beside other sellers', and beside what it was before."""
        was = item.prices
        prices = item.prices = Prices(stood=was.stood, fall=was.fall, checked_at=was.checked_at)
        if not comparable(item):
            self._remember(item)
            return
        found = official_price(self.data, item.product, item.unit, item.country)
        if found:
            prices.msrp = Official(
                minor=found.price.minor,
                currency=found.price.currency,
                kind="calculated" if found.calculated else "official",
                url=self._official_page(item.product, found.region),
            )
        price = shekels(item.price_minor, item.currency, self.rates)
        above = premium(
            self.data,
            item.product,
            item.unit,
            item.price_minor,
            item.currency,
            item.country,
            self.rates,
        )
        if above is not None:
            item.premium, prices.multiplier = round(above, 1), round(1 + above / 100, 2)
        self._estimate(item)
        if price and len(others) >= MARKET_MINIMUM:
            item.market_gap = round((price / median(others.values()) - 1) * 100, 1)
        good = [amount for seller, amount in others.items() if seller in credible]
        if price and good:
            prices.comparable = Comparable(
                count=len(good),
                lowest_ils=round(min(good), 2),
                median_ils=round(median(good), 2),
                gap=round((price / median(good) - 1) * 100, 1),
            )
        if price:
            prices.per_piece = self._per_piece(item, price)
            supplier = self.suppliers.get(item.supplier or "")
            freight = (
                israel_price(supplier, price, lambda m: shekels(*_minor(m), self.rates))
                if supplier
                else None
            )
            prices.landed = Landed(
                goods_ils=round(price, 2),
                shipping_ils=None if freight is None else round(freight, 2),
                unknown=[*([] if freight is not None else ["shipping"]), "payment_fee", "taxes"],
            )
        self._remember(item)

    def _estimate(self, item: Opportunity) -> None:
        """Measure against the owner's reference, for as long as Bandai has published no price."""
        if item.prices.msrp:
            return
        found = estimated_price(self.data, item.product, item.unit)
        if found is None:
            return
        item.prices.estimate = Official(
            minor=found.price.minor,
            currency=found.price.currency,
            kind="estimate",
            url=found.url,
        )
        above = estimated_premium(
            self.data, item.product, item.unit, item.price_minor, item.currency, self.rates
        )
        item.prices.estimate_premium = None if above is None else round(above, 1)

    def _remember(self, item: Opportunity) -> None:
        """What this listing cost before. Another currency is another price, not a change."""
        earlier, prices = self.before.get(item.id), item.prices
        prices.lowest_minor = item.price_minor
        if earlier is None or not item.price_minor or earlier.currency != item.currency:
            return
        if reader(earlier) != reader(item):
            return  # The program may be shown another price than a person was.
        prices.previous = earlier.prices.previous
        if earlier.price_minor and earlier.price_minor != item.price_minor:
            percent = round((item.price_minor / earlier.price_minor - 1) * 100, 1)
            prices.previous = Previous(minor=earlier.price_minor, at=self.now, percent=percent)
        seen = [earlier.prices.lowest_minor, earlier.price_minor, item.price_minor]
        prices.lowest_minor = min(filter(None, seen))

    def _other_packages(self, found: list[Opportunity]) -> None:
        """The price that research wrote down for a case may be that of one of its pieces. What the
        monitoring reads was held against them already."""
        shops: dict[tuple, dict[str, float]] = {}
        for item in found:
            if item.origin == "offer" and item.price_minor and comparable(item):
                group = shops.setdefault((item.supplier, item.product, item.currency), {})
                group[item.unit or ""] = item.price_minor
        for item in found:
            asked = shops.get((item.supplier, item.product, item.currency), {})
            low = (
                priced_as_one(self.products[item.product], item.unit or "", item.price_minor, asked)
                if item.origin == "offer"
                else None
            )
            if low:
                said = item.identity.warnings if item.identity else []
                item.identity = Listed(
                    confidence="possible",
                    comparable=False,
                    warnings=[*said, Doubt(id="price_low", value=str(low))],
                )
                item.price_minor = item.currency = None

    def _follow_price(self, item: Opportunity, asked: dict) -> None:
        """Whether the price fell far below the last one that was plausible itself. A fall in steps
        counts as one, because a lower price takes the place of the other only after some time."""
        earlier = self.before.get(item.id)
        had = earlier.prices if earlier else Prices()
        prices = item.prices = Prices(stood=had.stood or self._stood(item, earlier), fall=had.fall)
        # What a page leaves open, such as the language, does not matter beside its own past.
        if not item.price_minor or not item.currency or item.price_kind == "deposit":
            return
        now = Stood(minor=item.price_minor, currency=item.currency, at=item.verified_at)
        prices.checked_at = self._seen_by_person(item, now)
        if prices.stood is None:
            prices.stood = now
            return
        percent = self._between(prices.stood, now)
        if percent is None or not too_low(percent):
            kept = prices.fall if prices.fall and prices.fall.cleared_at else None
            if kept and self.now - kept.cleared_at > FALL_STANDS:
                kept = None
            prices.fall = kept
            old = now.at - prices.stood.at >= FALL_STANDS
            # A leap up may be a mistake as well, so it proves nothing about what comes after it.
            if percent is None or old or 0 <= percent <= LEAP:
                prices.stood = now
            return
        fall = had.fall if had.fall and had.fall.cleared is None else None
        if fall:  # A price that goes on falling has not stood yet.
            on = self._between(Stood(minor=fall.minor, currency=fall.currency, at=fall.since), now)
            fall = fall if on is not None and on > BIG_DROP else None
        fall = fall or Fall(
            percent=round(percent, 1),
            before=prices.stood,
            minor=now.minor,
            currency=now.currency,
            since=now.at,
        )
        cleared = (
            "person"
            if prices.checked_at
            else "shops"
            if self._others_ask_it(item, asked)
            else "time"
            if now.at - fall.since >= FALL_STANDS
            else None
        )
        prices.fall = fall
        if cleared:
            prices.fall = fall.model_copy(update={"cleared": cleared, "cleared_at": self.now})
            prices.stood = now

    def _stood(self, item: Opportunity, earlier: Opportunity | None) -> Stood | None:
        """For an offer that nobody followed yet: what is known of its earlier prices."""
        if earlier and earlier.price_minor and earlier.currency and earlier.price_kind != "deposit":
            last = earlier.prices.previous
            if last and too_low(last.percent) and self.now - last.at < FALL_STANDS:
                return Stood(minor=last.minor, currency=earlier.currency, at=last.at)
            if not implausible(earlier):
                return Stood(
                    minor=earlier.price_minor, currency=earlier.currency, at=earlier.verified_at
                )
        if item.origin == "offer" and item.read_by == "monitoring":
            offer = self.offers[item.supplier, item.product, item.unit]
            if offer.price and offer.price_kind == "full":
                minor, currency = _minor(offer.price)
                return Stood(minor=minor, currency=currency, at=offer.checked_at)
        return None

    def _between(self, before: Stood, now: Stood) -> float | None:
        """Percent. None where nobody knows the rate between two currencies."""
        if before.currency == now.currency:
            return (now.minor / before.minor - 1) * 100
        was, is_ = (shekels(p.minor, p.currency, self.rates) for p in (before, now))
        return (is_ / was - 1) * 100 if was and is_ else None

    def _seen_by_person(self, item: Opportunity, price: Stood) -> datetime | None:
        """Only a person can file such a fact: see `_carts_claimed` in research.py."""
        if item.origin != "offer":
            return None
        record = self.checkouts.get((item.supplier, item.product, item.unit))
        for fact in record.facts if record else []:
            if fact.fact == "item_price" and fact.price and fact.method in ("cart", "store_reply"):
                seen = Stood(
                    minor=fact.price.minor,
                    currency=fact.price.currency,
                    at=fact.source.checked_at,
                )
                if seen.currency == price.currency and abs(price.minor / seen.minor - 1) < NOISE:
                    return seen.at
        return None

    def _others_ask_it(self, item: Opportunity, asked: dict) -> bool:
        size = measure(self.products[item.product], item.unit)
        price = shekels(item.price_minor, item.currency, self.rates)
        if not size or not size.confirmed or not price:
            return False
        others = asked.get((item.product, size.piece), {})
        near = [
            each
            for seller, each in others.items()
            if seller != (item.supplier or item.id) and each <= price / size.count * ALIKE
        ]
        return len(near) >= MARKET_MINIMUM

    def _official_page(self, product: str, region: str) -> str | None:
        records = [r for r in self.data.msrp if (r.product, r.region) == (product, region)]
        return next((str(r.source.url) for r in records if r.price), None)

    def _parts(self, item: Opportunity) -> dict[Factor, float | None]:
        """How good each part is, from 0 to 1. None when it is not known, which earns nothing."""
        landed, seen, above = item.prices.landed, item.reviews, premium_of(item)
        worth = None if above is None else between(above, -15, 50)
        if worth is None and item.prices.per_piece and item.prices.per_piece.gap is not None:
            worth = 0.0  # Known beside other shops only, which does not show that it is good.
        if implausible(item):  # It may be the price of something else.
            worth = None
        shipping: float | None = {
            "confirmed": 0.7,  # the rest is for a known and reasonable cost
            "international_unconfirmed": 0.3,
            "inquiry": 0.3,
            "forwarder": 0.3,
            "no": 0.0,
        }.get(item.ships_to_israel)
        if shipping == 0.7 and landed and landed.shipping_ils is not None:
            shipping += 0.3 * between(landed.shipping_ils / landed.goods_ils, 0.05, 0.4)
        elif item.to_warehouse:  # That much is known, whatever is not known about Israel.
            shipping = max(shipping or 0, 0.4)
        ready = {"in_stock": 1.0, "preorder": 0.9, "interest_list": 0.2, "announced": 0.2}
        available = ready.get(item.state)
        if available and item.origin == "post":
            available *= 0.6
        boxes = CASE_BOXES if item.unit == "booster_case" else 1
        # A number that is only advertised does not say how many will come.
        many = min(1.0, item.quantity * boxes / 24) if item.quantity and holds(item) else None
        if item.unit == "booster_case":
            many = 1.0
        return {
            "price": worth,
            "credibility": None if item.credibility is None else item.credibility / 100,
            "shipping": shipping,
            # Few reviews say little, however good they are.
            "reviews": None
            if seen is None
            else between(seen.rating, 4.8, 3.0) * (0.4 + 0.6 * min(1.0, seen.count / 100)),
            "availability": available,
            "payment": {True: 1.0 if item.paypal else 0.3, False: 0.0, None: None}[item.protected],
            "quantity": many,
        }

    def _stage(self, item: Opportunity) -> Stage:
        if item.tier == "expired":
            if item.closed_at and self.now - item.closed_at > ARCHIVE_AFTER:
                return "archived"
            return "unavailable" if item.state == "sold_out" else "expired"
        if item.gone_at:
            return "unavailable"
        lately = timedelta(hours=self.settings.thresholds.max_age_hours)
        unread = item.state in OPEN and self.now - item.verified_at > lately
        return "pending" if unread or item.tier == "needs_verification" else "active"

    def _flags(self, item: Opportunity) -> list[Flag]:
        looked = self.attempts.get(item.id)
        found: list[Flag] = []
        # What sold out and is only announced again cannot be ordered yet.
        recent = item.reopened_at and self.now - item.reopened_at <= RECENT
        if recent and item.tier != "expired" and item.state in OPEN:
            found.append("restocked")
        # A page that does not answer says nothing about the stock.
        if looked and looked.failures:
            found.append("unreachable")
        if "stale" in item.gates:
            found.append("stale")
        if item.conflicts:
            found.append("conflicting")
        return found


def _conflicts(offer: Opportunity, post: Opportunity) -> list[Conflict]:
    """Where a shop's post and its own listing disagree, unless the post is plainly older news."""
    if post.verified_at < offer.verified_at - RECENT:
        return []
    pairs = {
        "price": [money(o.price_minor, o.currency) for o in (offer, post)],
        "deposit": [money(o.deposit_minor, o.deposit_currency) for o in (offer, post)],
        "deadline": [o.deadline and o.deadline.isoformat() for o in (offer, post)],
    }
    return [
        Conflict(
            field=name, values=[Claimed(value=a, url=offer.url), Claimed(value=b, url=post.url)]
        )
        for name, (a, b) in pairs.items()
        if a and b and a != b
    ]
