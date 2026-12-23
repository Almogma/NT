"""Open offers and posts, scored and sorted: what to look at first, and what to verify first.

The score is apart from the seller's credibility, which is only one part of it. A part that is
not known is left out and lowers the coverage; it is never counted as zero or guessed. No network
and no database here.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import median
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.agent import FACTORS, ZONE, AgentSettings, Factor
from ntintel.connectors import OPEN, ZERO_DECIMAL
from ntintel.dataset import Dataset, Money, Offer, Post, Supplier
from ntintel.items import money
from ntintel.msrp import premium

Tier = Literal["hot", "good", "watch", "needs_verification", "expired"]
# Where an opportunity is in its life. Nothing is deleted: a closed one stays for its history,
# and comes back to life when a reading shows that it can be ordered again.
Stage = Literal["pending", "active", "unavailable", "expired", "archived"]
Flag = Literal["restocked", "updated", "unreachable", "stale", "conflicting"]
ARCHIVE_AFTER = timedelta(days=30)
RECENT = timedelta(days=7)
# Any of these sends an opportunity to "needs verification", whatever its price.
VerifyGate = Literal[
    "supplier_unknown",  # a seller without a supplier record, such as one on a marketplace
    "supplier_unrated",
    "supplier_low",
    "supplier_high_risk",
    "stale",
    "state_unknown",
]
# These only keep it from being hot.
CapGate = Literal[
    "no_price",
    "price_unmeasured",  # neither an official price nor enough other sellers to compare with
    "not_orderable",
    "low_coverage",
]
VERIFY_GATES: set[str] = set(get_args(VerifyGate))

MARKET_MINIMUM = 3  # other sellers' prices needed before there is a market to compare with
CASE_BOXES = 12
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
    language: Literal["en", "ja"]
    unit: str | None
    state: str
    price_minor: int | None
    currency: str | None
    quantity: int | None
    max_per_customer: int | None = None
    deposit_minor: int | None
    deposit_currency: str | None
    premium: float | None
    market_gap: float | None  # percent from the median asking price of other sellers
    credibility: int | None
    ships_to_israel: str
    paypal: bool | None
    deadline: date | None
    status: Literal["unverified", "corroborated", "verified"]
    discovered_at: AwareDatetime
    verified_at: AwareDatetime  # when its source was last read
    closed_at: AwareDatetime | None = None
    reopened_at: AwareDatetime | None = None
    changed_at: AwareDatetime | None = None  # the last change that matters
    monitored: bool = False  # its page is read by the scheduled job
    score: int
    coverage: int
    tier: Tier
    stage: Stage = "pending"
    flags: list[Flag] = []
    conflicts: list[Conflict] = []
    factors: list[FactorScore]
    gates: list[str]


class Opportunities(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    items: list[Opportunity]


@dataclass(frozen=True)
class Rating:
    score: int | None  # None when there is too little evidence to rate the supplier
    label: str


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


def total(factors: list[FactorScore], weights: Mapping[str, int]) -> tuple[int, int]:
    """Score and coverage, both 0 to 100. The twin of `total` in frontend/src/agent.ts."""
    known = earned = everything = 0.0
    for factor in factors:
        weight = weights[factor.id]
        everything += weight
        if factor.earned is not None and factor.weight:
            known += weight
            earned += weight * factor.earned / factor.weight
    score = int(100 * earned / known + 0.5) if known else 0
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
        self.reachable = {
            country for f in data.forwarders if f.ships_to_israel for country in f.warehouses
        }
        self.duplicates = 0

    def rank(self) -> Opportunities:
        found = [self._from_offer(o) for o in self.data.offers]
        found = self._join(found, [o for p in self.data.posts for o in self._from_post(p)])
        market = [
            (o.product, o.unit, o.supplier or o.id, price)
            for o in found
            if (price := shekels(o.price_minor, o.currency, self.rates))
        ]
        for item in found:
            self._score(item, market)
        order: dict[str, int] = {
            "hot": 0,
            "good": 1,
            "watch": 2,
            "needs_verification": 3,
            "expired": 4,
        }
        found.sort(key=lambda o: (order[o.tier], -o.score, -o.coverage, o.id))
        return Opportunities(generated_at=self.now, items=found)

    def _blank(self, **fields) -> Opportunity:
        """The facts, before anything is worked out from them."""
        earlier = self.before.get(fields["id"])
        if earlier:
            fields["discovered_at"] = earlier.discovered_at
            fields["reopened_at"] = earlier.reopened_at
        looked = self.attempts.get(fields["id"])
        if looked and looked.verified_at:
            fields["verified_at"] = max(fields["verified_at"], looked.verified_at)
        return Opportunity(
            **fields,
            premium=None,
            market_gap=None,
            score=0,
            coverage=0,
            tier="watch",
            factors=[],
            gates=[],
        )

    def _seller(self, supplier: Supplier | None) -> dict:
        rating = self.ratings.get(supplier.id) if supplier else None
        return {
            "supplier": supplier.id if supplier else None,
            "credibility": rating.score if rating else None,
            "ships_to_israel": supplier.shipping.status if supplier else "not_investigated",
            "paypal": supplier.accepts_paypal if supplier else None,
        }

    def _from_offer(self, offer: Offer) -> Opportunity:
        supplier, product = self.suppliers[offer.supplier], self.products[offer.product]
        key = (offer.supplier, offer.product, offer.unit)
        price, currency = _minor(offer.price)
        state, checked = offer.state, offer.checked_at
        now = self.current.get(key)
        if now and now.checked_at > checked:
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
            unit=offer.unit,
            state=state,
            price_minor=price,
            currency=currency,
            quantity=offer.quantity if not now or now.checked_at <= offer.checked_at else None,
            max_per_customer=offer.max_per_customer,
            monitored=now is not None,
            deposit_minor=None,
            deposit_currency=None,
            deadline=None,
            status=offer.status,
            discovered_at=offer.checked_at,
            verified_at=checked,
            **self._seller(supplier),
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
                **self._seller(supplier),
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

    def _score(self, item: Opportunity, market: list[tuple]) -> None:
        price = shekels(item.price_minor, item.currency, self.rates)
        others: dict[str, float] = {}
        for product, unit, seller, amount in market:
            if (product, unit) == (item.product, item.unit) and seller != (
                item.supplier or item.id
            ):
                others[seller] = min(amount, others.get(seller, amount))
        middle = median(others.values()) if len(others) >= MARKET_MINIMUM else None
        if price and middle:
            item.market_gap = round((price / middle - 1) * 100, 1)
        above = premium(
            self.data,
            item.product,
            item.unit,
            item.price_minor,
            item.currency,
            item.country,
            self.rates,
        )
        item.premium = None if above is None else round(above, 1)

        parts = self._parts(item, price, middle)
        weights = self.settings.weights
        item.factors = [
            FactorScore(
                id=name,
                weight=weights[name],
                earned=None if parts[name] is None else round(weights[name] * parts[name], 2),
            )
            for name in FACTORS
        ]
        item.score, item.coverage = total(item.factors, weights)
        item.gates = self._gates(item)
        item.tier = self._tier(item)
        earlier = self.before.get(item.id)
        if item.tier == "expired":
            was = earlier.closed_at if earlier else None
            item.closed_at = was or (self.now if earlier else item.verified_at)
        elif earlier and earlier.tier == "expired":
            item.reopened_at = self.now
        item.stage, item.flags = self._stage(item), self._flags(item)

    def _parts(
        self, item: Opportunity, price: float | None, middle: float | None
    ) -> dict[Factor, float | None]:
        """How good each part is, from 0 to 1. None when it is not known."""
        supplier = self.suppliers.get(item.supplier or "")
        shipping = item.ships_to_israel
        rate = supplier.shipping.israel_rate if supplier else None
        freight = shekels(*_minor(rate.price), self.rates) if rate else None
        left = (item.deadline - self.today).days if item.deadline else None
        evidence = {"unverified": 0.4, "corroborated": 0.75, "verified": 1.0}[item.status]
        if (item.supplier, item.product, item.unit) in self.current:
            evidence = min(1.0, evidence + 0.2)  # the shop's page is read again every few hours
        return {
            "premium": None if item.premium is None else between(item.premium, 0, 60),
            "market": None if item.market_gap is None else between(item.market_gap, -20, 20),
            "credibility": None if item.credibility is None else item.credibility / 100,
            "evidence": evidence,
            "sealed_case": None if item.unit is None else float(item.unit == "booster_case"),
            "quantity": None
            if item.quantity is None
            else min(1.0, item.quantity * (CASE_BOXES if item.unit == "booster_case" else 1) / 48),
            "allocation": 1.0
            if item.state == "in_stock"
            else 0.0
            if item.state in ("announced", "interest_list")
            else None,
            "israel": {
                "confirmed": 1.0,
                "forwarder": 0.6,
                "inquiry": 0.4,
                "international_unconfirmed": 0.4,
                "no": 0.0,
            }.get(shipping),
            "international": {"confirmed": 1.0, "international_unconfirmed": 1.0}.get(shipping),
            # Of no interest where the shop sends to Israel itself.
            "forwarder": None
            if item.country is None or shipping == "confirmed"
            else float(item.country in self.reachable),
            "paypal": None if item.paypal is None else float(item.paypal),
            "deadline": None if left is None else between(left, 3, 30),
            "landed": between((price + freight) / middle, 1.0, 1.5)
            if price and freight is not None and middle
            else None,
        }

    def _gates(self, item: Opportunity) -> list[str]:
        limits = self.settings.thresholds
        supplier = self.suppliers.get(item.supplier or "")
        gates: list[str] = []
        if supplier is None:
            gates.append("supplier_unknown")
        elif supplier.status in ("high_risk", "blacklisted"):
            gates.append("supplier_high_risk")
        elif item.credibility is None:
            gates.append("supplier_unrated")
        elif item.credibility < limits.min_credibility:
            gates.append("supplier_low")
        if self.now - item.verified_at > timedelta(days=limits.stale_days):
            gates.append("stale")
        if item.state == "unknown":
            gates.append("state_unknown")
        if item.price_minor is None:
            gates.append("no_price")
        elif item.premium is None and item.market_gap is None:
            gates.append("price_unmeasured")
        if item.state not in OPEN:
            gates.append("not_orderable")
        if item.coverage < limits.min_coverage:
            gates.append("low_coverage")
        return gates

    def _stage(self, item: Opportunity) -> Stage:
        if item.tier == "expired":
            if item.closed_at and self.now - item.closed_at > ARCHIVE_AFTER:
                return "archived"
            return "unavailable" if item.state == "sold_out" else "expired"
        return "pending" if item.tier == "needs_verification" else "active"

    def _flags(self, item: Opportunity) -> list[Flag]:
        looked = self.attempts.get(item.id)
        found: list[Flag] = []
        if item.reopened_at and self.now - item.reopened_at <= RECENT and item.tier != "expired":
            found.append("restocked")
        # A page that does not answer says nothing about the stock.
        if looked and looked.failures:
            found.append("unreachable")
        if "stale" in item.gates:
            found.append("stale")
        if item.conflicts:
            found.append("conflicting")
        return found

    def _tier(self, item: Opportunity) -> Tier:
        if item.state == "sold_out" or (item.deadline and item.deadline < self.today):
            return "expired"
        if VERIFY_GATES & set(item.gates):
            return "needs_verification"
        limits = self.settings.thresholds
        if item.score >= limits.hot and not item.gates:
            return "hot"
        return "good" if item.score >= limits.good else "watch"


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


def reasons(item: Opportunity) -> list[Factor]:
    """What speaks for an opportunity, the heaviest first. The twin is in agent.ts."""
    strong = [f for f in item.factors if f.earned and f.earned >= 0.7 * f.weight]
    return [f.id for f in sorted(strong, key=lambda f: -(f.earned or 0))]
