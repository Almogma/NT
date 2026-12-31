"""What changed in the data, told as one list of changes with a before and an after.

Each pass writes down the facts it knows as short texts. Comparing them with those of the last
pass gives the changes, whichever way a fact got here: a page read by the monitoring, a day of
research, or a calculation. No network and no database here.
"""

import hashlib
from collections.abc import Container, Iterable, Mapping
from datetime import datetime
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel.connectors import OPEN, last_stated
from ntintel.dataset import Claim, Dataset, MsrpRecord, Shipping, Supplier, Term
from ntintel.items import UNITS, Text, money
from ntintel.opportunities import HOT, RENAMED, Opportunities, Opportunity, Rating, reader

KEEP_CHANGES = 5000
BIG_DROP, SMALL_MOVE = -10, 3  # percent

Kind = Literal["supplier", "opportunity", "product", "msrp", "event", "source"]
Method = Literal["monitoring", "research", "calculation"]
Evidence = Literal["verified", "corroborated", "unverified"]
Importance = Literal["critical", "high", "medium", "low"]
TERMS: tuple[str, ...] = get_args(Term.model_fields["topic"].annotation)
POLICIES = (*TERMS, "payments", "paypal")
SHIPPING = (
    "israel",
    "usa",
    "arizona",
    "shipmycards",
    "origin",
    "carriers",
    "shipping_cost",
    "israel_rate",
    "minimum_order",
    "restrictions",
)
CALCULATED = ("credibility", "tier", "flag")
CREDIBLE, CAUTION = 75, 60  # where the bands of credibility.py begin and end


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Fact(Model):
    """One value, with the page that says so."""

    value: str | None
    he: str | None = None
    url: str | None = None
    evidence: Evidence | None = None
    program: bool = False  # this value was read by the monitoring, not by the research


class Entity(Model):
    title: Text
    url: str
    supplier: str | None = None
    product: str | None = None
    monitored: bool = False  # always read by the monitoring, whatever the fact
    facts: dict[str, Fact]


Facts = dict[str, dict[str, Entity]]  # by kind, then by id


class PriceChange(Model):
    """An asking price that a shop changed. A move of the exchange rate is not one."""

    before_minor: int
    after_minor: int
    currency: str
    percent: float
    premium_before: float | None
    premium_after: float | None


class Change(Model):
    """One field of one record, before and after. This is the public history of the data."""

    id: str
    at: AwareDatetime
    record: Kind
    ref: str
    field: str  # "added", "removed", "flag", or the name of what changed
    before: str | None
    after: str | None
    before_he: str | None = None
    after_he: str | None = None
    title: Text
    url: str
    supplier: str | None = None
    product: str | None = None
    method: Method = "research"
    evidence: Evidence | None = None
    importance: Importance = "medium"
    price: PriceChange | None = None
    because: list[str] = []  # of a change of tier: gates, or "score"
    # Of a state after one that says nothing: what was said before that.
    stated: str | None = Field(default=None, exclude_if=lambda value: value is None)
    # We judge by other rules since this pass, and nothing else that is known moved. So it is in
    # the history and is news to nobody.
    rules: bool = Field(default=False, exclude_if=lambda ours: not ours)

    @property
    def since(self) -> str | None:
        """What a new state is compared with."""
        return last_stated([self.before, self.stated]) or self.before


class Changes(Model):
    version: Literal[1] = 1
    items: list[Change] = []  # newest first
    # The months whose older rows are in archive/changes-<month>.json. See daily.py.
    archived: list[str] = Field(default=[], exclude_if=lambda months: not months)


# ---------- What is known now ----------


def label(item: Opportunity, data: Dataset) -> Text:
    product = next(p for p in data.products if p.id == item.product)
    plain = (item.unit or "").replace("_", " ")
    unit = UNITS.get(item.unit or "", Text(en=plain, he=plain))
    name = product.code or product.name
    return Text(
        en=" ".join(filter(None, (name, unit.en, f"at {item.supplier_name}"))),
        he=" ".join(filter(None, (name, unit.he, f"ב-{item.supplier_name}"))),
    )


def _fact(value: object, url: object = None, evidence: Evidence | None = None) -> Fact:
    text = None if value is None or value == "" else str(value)
    if isinstance(value, bool):
        text = "yes" if value else "no"
    return Fact(value=text, url=str(url) if url else None, evidence=evidence)


def _claimed(claim: Claim | None, hebrew: Mapping[str, str]) -> Fact:
    """What a page states. A shop's own page is good evidence of the shop's own rules."""
    if claim is None:
        return Fact(value=None)
    return Fact(
        value=claim.text,
        he=claim.text_he or hebrew.get(claim.text),
        url=str(claim.url),
        evidence="unverified" if claim.kind == "third_party_report" else "verified",
    )


def _places(supplier: Supplier, hebrew: Mapping[str, str]) -> dict[str, Fact]:
    """The other destinations, in the words of frontend/src/destinations.ts."""
    shipping = supplier.shipping
    found = {}
    usa = shipping.usa
    status = None
    if usa:
        yes = "verified" if any(map(_checkout, usa.evidence)) else "policy"
        status = yes if usa.answer == "yes" else "unsupported"
    places = {
        "usa": (status, usa),
        "arizona": (shipping.arizona and shipping.arizona.status, shipping.arizona),
        "shipmycards": (shipping.shipmycards and shipping.shipmycards.status, shipping.shipmycards),
    }
    for name, (value, place) in places.items():
        proof = _claimed(place.evidence[-1] if place else None, hebrew)
        found[name] = _fact(value, proof.url, proof.evidence)
    proof = _claimed(shipping.origins[-1] if shipping.origins else None, hebrew)
    found["origin"] = _fact(origins(shipping), proof.url, proof.evidence)
    return found


def origins(shipping: Shipping) -> str:
    """Where goods leave from, such as "JP (Osaka), US"."""
    places = {f"{o.country} ({o.city})" if o.city else o.country for o in shipping.origins}
    return ", ".join(sorted(places))


def _checkout(claim: Claim) -> bool:
    """A Shopify shop publishes the countries that its checkout accepts."""
    return str(claim.url).endswith("/meta.json")


def _supplier(
    supplier: Supplier, rating: Rating | None, hebrew: Mapping[str, str], read: set[str]
) -> Entity:
    shipping = supplier.shipping
    proof = _claimed(shipping.evidence[-1] if shipping.evidence else None, hebrew)
    paid = _claimed(supplier.payments[-1].evidence if supplier.payments else None, hebrew)
    rate = shipping.israel_rate
    facts = {
        "status": _fact(supplier.status),
        "credibility": _fact(rating.score if rating else None),
        "website": _fact(supplier.website, supplier.website),
        "contact": _fact(", ".join(sorted(f"{c.channel}: {c.value}" for c in supplier.contacts))),
        "risks": _fact(", ".join(sorted({r.rule for r in supplier.risks}))),
        "israel": _fact(shipping.status, proof.url, proof.evidence),
        **_places(supplier, hebrew),
        "carriers": _fact(", ".join(sorted(shipping.carriers)), proof.url, proof.evidence),
        "shipping_cost": _claimed(shipping.cost, hebrew),
        "minimum_order": _claimed(shipping.minimum_order, hebrew),
        "restrictions": _claimed(shipping.restrictions, hebrew),
        "israel_rate": _fact(money(rate.price.minor, rate.price.currency), rate.source.url)
        if rate
        else Fact(value=None),
        "paypal": _fact(supplier.accepts_paypal, paid.url, paid.evidence),
        "payments": _fact(
            ", ".join(sorted({p.method for p in supplier.payments})), paid.url, paid.evidence
        ),
    }
    for topic in TERMS:
        said = [t for t in supplier.terms if t.topic == topic]
        facts[topic] = _claimed(said[-1] if said else None, hebrew)
    for fact in facts.values():
        fact.program = fact.url in read
    return Entity(
        title=Text(en=supplier.name, he=supplier.name),
        url=str(supplier.website or supplier.claims[0].url),
        supplier=supplier.id,
        facts=facts,
    )


def _opportunity(item: Opportunity, data: Dataset) -> Entity:
    def fact(value: object) -> Fact:
        return _fact(value, item.url, item.status)

    def read(value: object) -> Fact:
        return fact(value).model_copy(update={"program": reader(item) == "monitoring"})

    return Entity(
        title=label(item, data),
        url=item.url,
        supplier=item.supplier,
        product=item.product,
        facts={
            "state": read(item.state),
            "price": read(money(item.price_minor, item.currency)),
            "quantity": fact(item.quantity),
            "max_per_customer": fact(item.max_per_customer),
            "deposit": fact(money(item.deposit_minor, item.deposit_currency)),
            "deadline": fact(item.deadline),
            "tier": Fact(value=item.tier),
            "stage": Fact(value=item.stage),
        },
    )


def official(record: MsrpRecord, data: Dataset) -> Entity:
    product = next(p for p in data.products if p.id == record.product)
    plain = record.unit.replace("_", " ")
    unit = UNITS.get(record.unit, Text(en=plain, he=plain))
    name = product.code or product.name
    url = record.source.url
    price = money(record.price.minor, record.price.currency) if record.price else None
    return Entity(
        title=Text(
            en=f"Official price of {name} {unit.en} ({record.region})",
            he=f"המחיר הרשמי של {name} {unit.he} ({record.region})",
        ),
        url=str(url),
        product=record.product,
        monitored=True,
        facts={
            "price": _fact(price, url, "verified"),
            "tax": _fact(record.tax_included, url, "verified"),
        },
    )


def gather(
    data: Dataset,
    ranked: Opportunities,
    ratings: Mapping[str, Rating],
    sources: Mapping[str, str],
    hebrew: Mapping[str, str],
) -> Facts:
    """`sources` holds the health of each monitored page. `data` has the newest official prices."""
    read = {str(w.url) for w in data.watch if w.allowed and w.connector == "shipping_countries"}
    products = {}
    for product in data.products:
        url = product.official_url or product.sources[0].url
        name = " ".join(filter(None, (product.code, product.name)))
        packing = ", ".join(sorted(f"{u.kind}={u.quantity} {u.contains}" for u in product.units))
        products[product.id] = Entity(
            title=Text(en=name, he=name),
            url=str(url),
            product=product.id,
            facts={
                "code": _fact(product.code, url, product.status),
                "name": _fact(product.name, url, product.status),
                "release_date": _fact(product.release_date, url, product.status),
                "packaging": _fact(packing),
            },
        )
    return {
        "supplier": {s.id: _supplier(s, ratings.get(s.id), hebrew, read) for s in data.suppliers},
        "opportunity": {o.id: _opportunity(o, data) for o in ranked.items},
        "product": products,
        "msrp": {f"{r.product}/{r.region}/{r.unit}": official(r, data) for r in data.msrp},
        "event": {
            e.id: Entity(
                title=Text(en=e.title, he=hebrew.get(e.title, e.title)),
                url=str(e.source.url),
                facts={
                    "start": _fact(e.start, e.source.url, e.status),
                    "end": _fact(e.end, e.source.url, e.status),
                },
            )
            for e in data.events
        },
        "source": {
            w.id: Entity(
                title=Text(en=w.name, he=w.name),
                url=str(w.url),
                monitored=True,
                facts={"health": _fact(sources[w.id])},
            )
            for w in data.watch
            if w.id in sources
        },
    }


# ---------- What changed ----------


def digest(kind: str, what: str, at: datetime) -> str:
    return hashlib.sha256(f"{kind}|{what}|{at.isoformat()}".encode()).hexdigest()[:16]


def compare(
    before: Facts,
    now: Facts,
    at: datetime,
    earlier: Mapping[str, Opportunity],
    current: Mapping[str, Opportunity],
) -> list[Change]:
    """`earlier` and `current` are the opportunities themselves, for what a price change needs."""
    found: list[Change] = []

    def add(kind, ref: str, entity: Entity, name: str, old: Fact, new: Fact) -> None:
        method: Method = "monitoring" if entity.monitored or new.program else "research"
        if name in CALCULATED:
            method = "calculation"
        # The page behind the value, or the record's own page when the value has none.
        change = Change(
            id=digest(kind, f"{ref}|{name}", at),
            at=at,
            record=kind,
            ref=ref,
            field=name,
            before=old.value,
            after=new.value,
            before_he=old.he,
            after_he=new.he,
            title=entity.title,
            url=new.url or entity.url,
            supplier=entity.supplier,
            product=entity.product,
            method=method,
            evidence=new.evidence,
        )
        was, item = earlier.get(ref), current.get(ref)
        # A shop may show a person and the program two prices, by the visitor's country.
        alike = not was or not item or reader(was) == reader(item)
        if kind == "opportunity" and name == "price" and alike:
            change.price = _price_change(was, item)
        if name == "state" and was and change.before == "unknown":
            change.stated = last_stated([item.stated if item else None, was.stated])
        moved = current[ref].tier_changed if name == "tier" and ref in current else None
        if moved and moved.at == at:
            change.because = moved.because
        change.importance = importance(change, item) if alike or name != "price" else "low"
        found.append(change)

    for kind, entities in now.items():
        if kind not in before:
            continue  # Followed since this version only, so everything would look new.
        had = before[kind]
        for ref, entity in entities.items():
            if ref not in had:
                if kind != "source":
                    state = entity.facts.get("state") or entity.facts.get("status")
                    add(kind, ref, entity, "added", Fact(value=None), state or Fact(value=None))
                continue
            for name, new in entity.facts.items():
                old = had[ref].facts.get(name)
                if name == "tier" and old and old.value in RENAMED:
                    old = Fact(value=RENAMED[old.value])  # A new name is not a change.
                # Stage says the same as state and deadline; it is only worth a line at the end.
                if name == "stage" and new.value != "archived":
                    continue
                # The monitoring reads no quantity. So it is hidden, and did not change, while the
                # monitoring's reading is the newest, and the last one known is remembered.
                if name == "quantity" and new.value is None and old and _hides(current.get(ref)):
                    entity.facts[name] = old
                    continue
                if old is not None and old.value != new.value:
                    add(kind, ref, entity, name, old, new)
        for ref in sorted(had.keys() - entities.keys()):  # Records are meant to stay.
            if kind != "source":
                add(kind, ref, had[ref], "removed", Fact(value=None), Fact(value=None))
    return found


def _hides(item: Opportunity | None) -> bool:
    return item is not None and reader(item) == "monitoring"


def _price_change(before: Opportunity | None, now: Opportunity | None) -> PriceChange | None:
    if not before or not now or not before.price_minor or not now.price_minor:
        return None
    if before.currency != now.currency or not now.currency:
        return None  # Two currencies are two prices, not a rise or a fall.
    return PriceChange(
        before_minor=before.price_minor,
        after_minor=now.price_minor,
        currency=now.currency,
        percent=round((now.price_minor / before.price_minor - 1) * 100, 1),
        premium_before=before.premium,
        premium_after=now.premium,
    )


def importance(change: Change, item: Opportunity | None) -> Importance:
    """What a change means to anyone. The site raises it for what its user follows."""
    learned = change.before is None  # a gap that was filled is not a change of the world
    case = item is not None and item.unit == "booster_case"
    match change.record, change.field:
        case "opportunity", "added":
            return "high" if change.after in OPEN else "medium"
        case "opportunity", "state":
            if change.before == "unknown" and change.since == change.after:
                return "low"  # The page left it out for a while.
            if change.after in OPEN:
                return "critical" if case else "high"
            return "medium"
        case "opportunity", "price":
            if change.price is None:
                return "low" if learned else "medium"
            if change.price.percent <= BIG_DROP:
                return "critical" if case else "high"
            return "medium" if abs(change.price.percent) >= SMALL_MOVE else "low"
        case "opportunity", "deadline":
            return "high"
        case "opportunity", "deposit":
            return "medium" if learned else "high"
        case "opportunity", "tier":
            if change.after == "super_hot":
                return "critical"
            return "high" if {change.before, change.after} & set(HOT) else "low"
        case "opportunity", ("quantity" | "max_per_customer"):
            return "medium"
        case "supplier", "added":
            return "medium"
        case "supplier", "credibility":
            return _credibility(change)
        case "supplier", "flag":  # Something in the reviews that a person should look at.
            return "medium" if change.after == "complaints" else "high"
        case "supplier", "status":
            return "critical" if change.after in ("high_risk", "blacklisted") else "medium"
        case "supplier", "israel":
            if "confirmed" in (change.before, change.after):
                return "high"
            return "medium"
        case "supplier", ("usa" | "arizona"):
            return "low" if learned else "high"
        case "supplier", "shipmycards":
            return "high" if change.after in ("verified", "policy") or not learned else "medium"
        case "supplier", ("refund" | "cancellation" | "deposit" | "payments" | "paypal"):
            return "low" if learned else "high"
        case "supplier", "risks":
            return "medium"
        case "supplier", name if name in TERMS or name in SHIPPING:
            return "low" if learned else "medium"
        case "product", "added":
            return "high"
        case "product", "release_date":
            return "high"
        case "msrp", "price":
            return "high"
        case "event", ("start" | "end"):
            return "high"
        case "event", "added":
            return "medium"
        case _:
            return "low"


def _credibility(change: Change) -> Importance:
    now = int(change.after) if change.after else None
    before = int(change.before) if change.before else None
    if now is not None and now < CAUTION and (before is None or before >= CAUTION):
        return "critical" if before is not None else "medium"
    if now is not None and now >= CREDIBLE and (before is None or before < CREDIBLE):
        return "high"
    return "medium"


def by_our_rules(changes: Iterable[Change], rewritten: Container[str]) -> set[str]:
    """In a pass that judges by other rules than the last: mark the judgements that only the rules
    can have moved. `rewritten` are the suppliers whose own records changed meanwhile. Returns the
    offers about which something else changed."""
    changes = [*changes]
    moved = {c.ref for c in changes if c.record == "opportunity" and c.field not in CALCULATED}
    for change in changes:
        if change.field not in CALCULATED or change.supplier in rewritten or change.ref in moved:
            continue
        change.rules, change.importance = True, "low"
    return moved


def opportunities(ranked: Opportunities | None) -> dict[str, Opportunity]:
    return {o.id: o for o in ranked.items} if ranked else {}


def last_changes(changes: Iterable[Change]) -> dict[tuple[str, str], datetime]:
    """When each record last changed in a way that matters. Newest first is expected."""
    found: dict[tuple[str, str], datetime] = {}
    for change in changes:
        if change.importance != "low":
            found.setdefault((change.record, change.ref), change.at)
    return found
