"""What the command center shows: intel.json, and profiles.json with every supplier's seven scores.

Everything here is worked out from what a pass already holds: the ranking, the change log, the
evidence and the dataset. No page is read for it. A number that is not known is left out, and an
event always says what it rests on. INTELLIGENCE.md explains each part.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable
from datetime import date, datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.allocation import PROVEN, terms_of
from ntintel.connectors import OPEN, is_opening, is_restock
from ntintel.credibility import assess
from ntintel.dataset import AllocationTerms, Dataset, Supplier
from ntintel.dimensions import Dimension, dimensions
from ntintel.grade import DANGER, GRADES, Grade
from ntintel.health import Channel
from ntintel.history import Change
from ntintel.items import Text
from ntintel.operations import BotDelivery, Collected, Kept, Operations, operations
from ntintel.opportunities import Opportunities, Opportunity
from ntintel.risks import Signal, signals
from ntintel.rules import rules
from ntintel.runs import EVERY_MINUTES, Runs
from ntintel.sites import Sites
from ntintel.trust import Trust

DAY = timedelta(hours=24)
SMALLEST_MOVE = 1  # percent. A shop that rounds its price did not make it cheaper.
EVENTS_FOR = timedelta(days=7)
MOST_EVENTS = 150
MOST_OF_A_KIND = 60  # so that a day of new listings does not push out the week's restocks
MOST_REVIEWS = 120
GOOD: tuple[Grade, ...] = ("critical", "exceptional", "strong")

EventKind = Literal[
    "new_listing",
    "restock",
    "preorder_opened",
    "sold_out",
    "price_drop",
    "price_rise",
    "official_price",
    "release",
    "new_supplier",
    "credibility",
    "risk",
    "shipping_policy",  # the shop's page changed
    "shipping_learned",  # research found out, or corrected what was recorded
]
NextStep = Literal[
    "check_and_order",  # by hand: nothing here ever orders
    "compare",
    "verify_first",
    "avoid",
    "follow",
    "recheck_cost",
    "review_risk",
    "wait_for_score",
    "read_official",
]
Confidence = Literal["high", "medium", "low"]
SHIPPING_FIELDS = {
    "israel",
    "usa",
    "arizona",
    "shipmycards",
    "shipping_cost",
    "israel_rate",
    "restrictions",
    "minimum_order",
}
NO_ANSWER = (None, "not_investigated")

ReviewKind = Literal["identity", "stale", "conflict", "risk", "price", "promising"]


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Event(Model):
    id: str
    kind: EventKind
    title: Text
    product: str | None = None
    unit: str | None = None
    supplier: str | None = None
    country: str | None = None
    detected_at: AwareDatetime
    verified_at: AwareDatetime | None = None  # when its page was last read
    field: str | None = None  # what changed, such as "israel" or "usa"
    before: str | None = None
    after: str | None = None
    price_minor: int | None = None
    currency: str | None = None
    percent: float | None = None
    grade: Grade | None = None
    offer: str | None = None
    confidence: Confidence
    evidence: Literal["shop_page", "official", "research", "calculated"]
    url: str
    next: NextStep


class Review(Model):
    """Something that a person has to look at, because a program should not decide it."""

    id: str  # stays the same for as long as the question does
    kind: ReviewKind
    because: list[str]
    supplier: str | None = None
    offer: str | None = None
    url: str
    at: AwareDatetime | None = None
    severity: int  # 1 to 5


class AllocationRow(Model):
    """Where one offer stands on the way from an interest list to goods, as far as it is public."""

    offer: str
    status: Literal[
        "registration_of_interest",
        "preorder",
        "deposit_reservation",
        "supplier_confirmed",
        "guaranteed",
        "released",
        "sold_out",
        "announced",
    ]
    confidence: int | None = None
    guaranteed: str | None = None
    reducible: str | None = None
    refund_if_cut: str | None = None
    cancellation: str | None = None
    deposit: str | None = None
    release: date | None = None
    url: str
    at: AwareDatetime
    proof: str | None = None  # the page behind the status, when it is another


class Deadline(Model):
    kind: Literal["order", "release", "event"]
    on: date
    title: Text
    offer: str | None = None
    event: str | None = None
    product: str | None = None
    language: str | None = None
    url: str
    confirmed: bool  # an official page says it


class Counts(Model):
    suppliers: int
    suppliers_verified: int  # that pass the strict rule of sites.py
    suppliers_credible: int | None = None  # named by Bandai, or with a credible score
    # From here to in_stock one rule: read within the day, can be ordered, and not high risk.
    suppliers_active: int  # the same number as stores_open, for older copies of the site
    stores_open: int = 0
    offers_open: int = 0
    offers_unread: int | None = None  # that were open when last read, longer ago
    preorders: int
    in_stock: int
    grades: dict[str, int]
    new_suppliers_24h: int
    restocks_24h: int
    price_drops_24h: int
    shipping_changes_24h: int
    events_24h: int
    risks_waiting: int
    reviews_waiting: int


class Intel(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    counts: Counts
    operations: Operations
    events: list[Event]  # newest first
    reviews: list[Review]  # the most serious first
    allocations: list[AllocationRow]
    deadlines: list[Deadline]


class Profile(Model):
    dimensions: list[Dimension]
    risks: list[Signal] = []


class Profiles(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    suppliers: dict[str, Profile]


def build(
    data: Dataset,
    ranked: Opportunities,
    changes: list[Change],
    sites: Sites | None,
    runs: Runs,
    sources: list[tuple[int, int | None]],  # failures in a row, and the last status, of each
    bot: BotDelivery | None,
    channels: Iterable[Channel],
    now: datetime,
    trust: Trust | None = None,
    history: Kept | None = None,
) -> tuple[Intel, Profiles]:
    return Builder(data, ranked, changes, sites, now, trust).run(
        runs, sources, bot, channels, history
    )


class Builder:
    def __init__(
        self,
        data: Dataset,
        ranked: Opportunities,
        changes: list[Change],
        sites: Sites | None,
        now: datetime,
        trust: Trust | None = None,
    ) -> None:
        self.data, self.ranked, self.changes = data, ranked, changes
        self.sites, self.now, self.trust = sites, now, trust
        self.terms: dict[str, list[AllocationTerms]] = defaultdict(list)
        for row in data.allocations:
            self.terms[row.supplier].append(row)
        self.items = {o.id: o for o in ranked.items}
        self.suppliers = {s.id: s for s in data.suppliers}
        self.records = {c.supplier: c for c in data.credibility}
        self.scores = {
            s.id: assess(s, self.records.get(s.id), now.date()).score for s in data.suppliers
        }
        self.offers: dict[str, list[Opportunity]] = defaultdict(list)
        for item in ranked.items:
            if item.supplier:
                self.offers[item.supplier].append(item)

    def run(
        self,
        runs: Runs,
        sources: list[tuple[int, int | None]],
        bot: BotDelivery | None,
        channels: Iterable[Channel],
        history: Kept | None = None,
    ) -> tuple[Intel, Profiles]:
        profiles = self._profiles()
        reviews = self._reviews(profiles)
        events = self._events()
        lately = [r for r in runs.runs if self.now - r.started_at <= DAY]
        passes = [r for r in lately if r.agent == "monitor"]
        ready = [o for o in self.ranked.items if o.state in OPEN and o.tier != "expired"]
        hours = timedelta(hours=rules().operations.read_hours)
        state = operations(
            Collected(
                sources=len(sources),
                failing=sum(failures > 0 for failures, _ in sources),
                refused=sum(failures > 0 and status == 429 for failures, status in sources),
                offers=len(ready),
                offers_read=sum(self.now - o.verified_at <= hours for o in ready),
                offers_checked=sum(bool(o.identity and o.identity.comparable) for o in ready),
                runs=len(lately),
                passes=len(passes),
                passes_due=int(DAY.total_seconds() // 60 // EVERY_MINUTES),
                runs_failed=sum(r.status == "failed" for r in lately),
                waiting_review=len(reviews),
            ),
            bot,
            next((c.last_error is not None for c in channels if c.channel == "discord"), None),
            self.now,
            history,
        )
        intel = Intel(
            generated_at=self.now,
            counts=self._counts(ready, events, reviews),
            operations=state,
            events=_newest(events),
            reviews=reviews[:MOST_REVIEWS],
            allocations=self._allocations(),
            deadlines=self._deadlines(),
        )
        return intel, Profiles(generated_at=self.now, suppliers=profiles)

    # ---------- Suppliers ----------

    def _profiles(self) -> dict[str, Profile]:
        about: dict[str, list[Change]] = defaultdict(list)
        for change in self.changes:
            if change.record == "supplier":
                about[change.ref].append(change)
        found = {}
        for supplier in self.data.suppliers:
            record, offers = self.records.get(supplier.id), self.offers[supplier.id]
            watched = self.trust.suppliers.get(supplier.id) if self.trust else None
            flags = watched.flags if watched else []
            signs = signals(
                supplier, record, offers, about[supplier.id], self.sites, self.now, flags
            )
            scores = dimensions(supplier, record, offers, signs, self.now)
            found[supplier.id] = Profile(dimensions=scores, risks=signs)
        return found

    # ---------- What a person should look at ----------

    def _reviews(self, profiles: dict[str, Profile]) -> list[Review]:
        found: list[Review] = []

        def ask(kind: ReviewKind, about: str, because: list[str], severity: int, **more) -> None:
            name = f"{kind}:{about}:{'+'.join(sorted(because))}"
            found.append(Review(id=name, kind=kind, because=because, severity=severity, **more))

        for item in self.ranked.items:
            if item.tier == "expired":
                continue
            where = {
                "supplier": item.supplier,
                "offer": item.id,
                "url": item.url,
                "at": item.verified_at,
            }
            ready = item.state in OPEN
            doubts = [w.id for w in item.identity.warnings] if item.identity else []
            if item.origin == "offer" and ready and item.identity is None:
                ask("identity", item.id, ["identity_unchecked"], 2, **where)
            elif item.identity and not item.identity.comparable and ready:
                ask("identity", item.id, doubts or ["identity_unproven"], 3, **where)
            if ready and "stale" in item.gates:
                ask("stale", item.id, ["stale"], 2, **where)
            if item.conflicts:
                ask("conflict", item.id, sorted({c.field for c in item.conflicts}), 3, **where)
            if "price_too_low" in item.gates:
                ask("price", item.id, ["price_too_low"], 4, **where)
            if item.promising:
                ask("promising", item.id, item.grade_because, 3, **where)
        for name, profile in profiles.items():
            if waiting := [s for s in profile.risks if s.review]:
                first, supplier = waiting[0], self.suppliers[name]
                ask(
                    "risk",
                    name,
                    [s.id for s in waiting],
                    first.severity,
                    supplier=name,
                    url=first.url or str(supplier.website or supplier.claims[0].url),
                    at=first.at,
                )
        return sorted(found, key=lambda r: (-r.severity, r.kind, r.id))

    # ---------- What happened ----------

    def _events(self) -> list[Event]:
        found = []
        self.known = _known_before(self.changes)
        for change in self.changes:
            if self.now - change.at > EVENTS_FOR:
                continue
            if event := self._event(change):
                found.append(event)
        return sorted(found, key=lambda e: (e.detected_at, e.id), reverse=True)

    def _event(self, change: Change) -> Event | None:
        kind = _kind(change, self.known.get(change.id))
        if kind is None:
            return None
        item = self.items.get(change.ref) if change.record == "opportunity" else None
        if change.record == "opportunity" and item is None:
            return None
        if kind in ("price_drop", "price_rise") and item and item.state not in OPEN:
            return None
        if kind == "price_drop" and item and "price_too_low" in item.gates:
            return None  # A person looks first whether it is the price of this at all.
        if kind in ("new_supplier", "credibility") and not self.offers.get(change.ref):
            return None  # It sells nothing of this game.
        supplier = self.suppliers.get(change.supplier or "")
        evidence = _evidence(change)
        return Event(
            id=change.id,
            kind=kind,
            field=change.field,
            title=change.title,
            product=change.product,
            unit=item.unit if item else None,
            supplier=change.supplier,
            country=item.country if item else supplier.country if supplier else None,
            detected_at=change.at,
            verified_at=item.verified_at if item else None,
            before=change.before,
            after=change.after,
            price_minor=item.price_minor if item else None,
            currency=item.currency if item else None,
            percent=change.price.percent if change.price else None,
            grade=item.grade if item else None,
            offer=item.id if item else None,
            confidence=_confidence(change, item, evidence),
            evidence=evidence,
            url=change.url,
            next=self._next(kind, item, supplier),
        )

    def _next(
        self, kind: EventKind, item: Opportunity | None, supplier: Supplier | None
    ) -> NextStep:
        if kind == "risk":
            return "review_risk"
        if kind in ("shipping_policy", "shipping_learned"):
            return "recheck_cost"
        if kind in ("official_price", "release"):
            return "read_official"
        if supplier and supplier.status in ("high_risk", "blacklisted"):
            return "avoid"
        if kind in ("new_supplier", "credibility"):
            known = supplier and self.scores[supplier.id] is not None
            return "follow" if known else "wait_for_score"
        if item is None or item.grade == "high_risk":
            return "avoid" if item else "follow"
        if item.tier == "expired" or item.state not in OPEN:
            return "follow"
        if item.grade in GOOD:
            return "check_and_order"
        return "verify_first" if item.grade == "insufficient_evidence" else "compare"

    # ---------- Orders ahead of release ----------

    def _allocations(self) -> list[AllocationRow]:
        released = {p.id: p.release_date for p in self.data.products}
        rows = []
        for item in self.ranked.items:
            if item.origin != "offer" or item.allocation is None or item.state == "unknown":
                continue
            day = released.get(item.product)
            if day and day <= self.now.date() and item.state != "preorder":
                continue  # Goods that are out are stock, not an allocation.
            said = self._terms(item)
            rows.append(
                AllocationRow(
                    offer=item.id,
                    status=_status(item, said),
                    confidence=item.allocation.confidence,
                    release=day,
                    url=item.url,
                    at=item.verified_at,
                    proof=item.allocation.reasons[0].url if item.allocation.reasons else None,
                    **{
                        name: answer.value
                        for name in (
                            "guaranteed",
                            "reducible",
                            "refund_if_cut",
                            "cancellation",
                            "deposit",
                        )
                        if said and (answer := getattr(said, name))
                    },
                )
            )
        return rows

    def _terms(self, item: Opportunity) -> AllocationTerms | None:
        return terms_of(self.terms[item.supplier or ""], item.supplier or "", item.product)

    # ---------- What is coming ----------

    def _deadlines(self) -> list[Deadline]:
        today, found = self.now.date(), []
        for item in self.ranked.items:
            if item.deadline and today <= item.deadline and item.tier != "expired":
                title = Text(en=item.supplier_name, he=item.supplier_name)
                found.append(
                    Deadline(
                        kind="order",
                        on=item.deadline,
                        title=title,
                        offer=item.id,
                        product=item.product,
                        language=item.language,
                        url=item.url,
                        confirmed=item.status == "verified",
                    )
                )
        for product in self.data.products:
            if product.release_date and product.release_date >= today:
                url = product.official_url or product.sources[0].url
                found.append(
                    Deadline(
                        kind="release",
                        on=product.release_date,
                        title=Text(en=product.name, he=product.name),
                        product=product.id,
                        language=product.language,
                        url=str(url),
                        confirmed=product.status == "verified",
                    )
                )
        for event in self.data.events:
            if event.start >= today and event.kind != "release":
                found.append(
                    Deadline(
                        kind="event",
                        on=event.start,
                        title=Text(en=event.title, he=event.title),
                        event=event.id,
                        language=event.language,
                        url=str(event.source.url),
                        confirmed=event.status == "verified",
                    )
                )
        return sorted(found, key=lambda d: (d.on, d.kind, str(d.url)))

    # ---------- The numbers on top ----------

    def _counts(
        self, ready: list[Opportunity], events: list[Event], reviews: list[Review]
    ) -> Counts:
        lately = Counter(e.kind for e in events if self.now - e.detected_at <= DAY)
        least = rules().grades.min_credibility
        sure = {name for name, score in self.scores.items() if (score or 0) >= least}
        verified = {s.id for s in self.data.suppliers if s.status == "verified_supplier"}
        listed = self.sites.suppliers.values() if self.sites else ()
        grades = Counter(o.grade for o in self.ranked.items if o.grade)
        hours = timedelta(hours=rules().operations.read_hours)
        safe = [o for o in ready if o.origin == "offer" and o.grade != "high_risk"]
        now = [o for o in safe if self.now - o.verified_at <= hours]
        stores = len({o.supplier for o in now})
        return Counts(
            suppliers=len(self.data.suppliers),
            suppliers_verified=sum(s.listed for s in listed),
            suppliers_credible=len(verified | sure),
            suppliers_active=stores,
            stores_open=stores,
            offers_open=len(now),
            offers_unread=len(safe) - len(now),
            preorders=sum(o.state == "preorder" for o in now),
            in_stock=sum(o.state == "in_stock" for o in now),
            grades={g: grades[g] for g in GRADES},
            new_suppliers_24h=lately["new_supplier"],
            restocks_24h=lately["restock"],
            price_drops_24h=lately["price_drop"],
            shipping_changes_24h=lately["shipping_policy"],
            events_24h=sum(lately.values()),
            risks_waiting=sum(r.kind == "risk" for r in reviews),
            reviews_waiting=len(reviews),
        )


def _newest(events: list[Event]) -> list[Event]:
    """Newest first, and not all of one kind."""
    kept, count = [], Counter[str]()
    for event in events:
        count[event.kind] += 1
        if count[event.kind] <= MOST_OF_A_KIND:
            kept.append(event)
    return kept[:MOST_EVENTS]


def _known_before(changes: Iterable[Change]) -> dict[str, str | None]:
    """For each change from an unknown state, the last state that was known. A page that did not say
    for some hours opened nothing when it said it again."""
    last: dict[str, str] = {}
    found = {}
    moves = [c for c in changes if c.record == "opportunity" and c.field in ("added", "state")]
    for change in sorted(moves, key=lambda c: c.at):
        if change.before not in (None, "unknown"):
            last[change.ref] = change.before
        if change.before == "unknown":
            found[change.id] = last.get(change.ref, "unknown")
        if change.after not in (None, "unknown"):
            last[change.ref] = change.after
    return found


def _kind(change: Change, known: str | None = None) -> EventKind | None:
    """None for what is no news: a gap that research filled is not a change of the world. `known`
    is the last state the log knows, for a change from before the log kept it."""
    if change.rules:
        return None
    before = change.stated or known or change.before
    match change.record, change.field:
        case "opportunity", "added":
            return None if change.after == "sold_out" else "new_listing"
        case "opportunity", "state":
            if change.after == "sold_out":
                return "sold_out"
            if is_opening(before, change.after) and before != "unknown":
                return "restock" if is_restock(before, change.after) else "preorder_opened"
        case "opportunity", "price" if change.price and change.price.before_minor:
            was, now = change.price.before_minor, change.price.after_minor
            if 100 * abs(now - was) < SMALLEST_MOVE * was:
                return None
            return "price_drop" if now < was else "price_rise"
        case "msrp", ("price" | "added") if change.after:
            return "official_price"
        case "product", ("added" | "release_date"):
            return "release"
        case "supplier", "added":
            return "new_supplier"
        case "supplier", "credibility" if change.before and change.after:
            low = rules().grades.min_credibility
            crossed = (int(change.before) >= low) != (int(change.after) >= low)
            if crossed or abs(int(change.after) - int(change.before)) >= 10:
                return "credibility"
        case "supplier", ("risks" | "status" | "flag"):
            return "risk"
        case "supplier", field if field in SHIPPING_FIELDS and change.method == "monitoring":
            return None if change.before is None else "shipping_policy"
        case "supplier", ("israel" | "usa") if change.after not in NO_ANSWER:
            return "shipping_learned"
    return None


def _evidence(change: Change) -> Literal["shop_page", "official", "research", "calculated"]:
    if change.method == "calculation":
        return "calculated"
    if change.record in ("msrp", "product"):
        return "official"
    return "shop_page" if change.method == "monitoring" else "research"


def _confidence(change: Change, item: Opportunity | None, evidence: str) -> Confidence:
    """How sure it is that this happened, and not how good it is."""
    if change.evidence == "verified":
        return "high"
    if item and {*DANGER, "listing_unconfirmed", "not_comparable"} & {*item.gates}:
        return "low"
    if evidence == "shop_page":  # The program read it on the shop's own page.
        return "high"
    return "medium" if change.evidence == "corroborated" or evidence != "research" else "low"


def _status(item: Opportunity, said: AllocationTerms | None):
    """A listing never says more than the shop does: interest is no order, an order no promise."""
    if item.state == "sold_out":
        return "sold_out"
    if item.state in ("interest_list", "announced"):
        return "announced" if item.state == "announced" else "registration_of_interest"
    kind = item.allocation.kind if item.allocation else "unconfirmed"
    if kind == "in_hand":
        return "released"
    # A promise of goods that nobody confirmed, or that may still be cut, is only a promise.
    cut = said is not None and said.reducible is not None and said.reducible.value == "yes"
    if said and said.guaranteed and said.guaranteed.value == "yes" and kind in PROVEN and not cut:
        return "guaranteed"
    if kind in ("distributor_confirmed", "retailer_confirmed"):
        return "supplier_confirmed"
    return "deposit_reservation" if item.price_kind == "deposit" else "preorder"
