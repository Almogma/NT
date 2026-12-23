"""The public research dataset in /data: its shape and its integrity rules.

The same files feed the static site and the database, so they are validated in
one place. Run `python -m ntintel.dataset` to check them.
"""

import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter

DATA_DIR = Path(__file__).parents[2] / "data"

EvidenceKind = Literal[
    "official_statement", "supplier_document", "retailer_page", "third_party_report"
]
Verification = Literal["unverified", "corroborated", "verified"]
Language = Literal["en", "ja"]
Currency = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
Country = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
Slug = Annotated[str, Field(pattern=r"^[a-z0-9-]+$")]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Source(Model):
    url: HttpUrl
    checked_at: AwareDatetime
    kind: EvidenceKind


class Money(Model):
    amount: float = Field(gt=0)
    currency: Currency

    @property
    def minor(self) -> int:
        """Amount in the currency's smallest unit (yen has no cents)."""
        return round(self.amount * (1 if self.currency == "JPY" else 100))


class Fact(Model):
    text: str
    status: Verification
    source: Source


class Unit(Model):
    """A larger package of a product, such as a box of packs."""

    kind: str
    contains: str
    quantity: int = Field(gt=0)
    status: Verification
    sources: list[Source] = Field(min_length=1)


class Product(Model):
    id: Slug
    code: str | None
    language: Language
    kind: str
    name: str
    name_ja: str | None
    release_date: date | None
    msrp: Money | None
    status: Verification
    official_url: HttpUrl | None
    contents: list[Fact]
    units: list[Unit]
    note: str | None
    sources: list[Source] = Field(min_length=1)


class Contact(Model):
    channel: Literal["email", "phone", "whatsapp", "form", "line", "wechat"]
    value: str
    source: Source


class Claim(Source):
    text: str
    text_he: str | None = None
    quote: str | None = None  # the source's own wording, in its own language


class Risk(Claim):
    rule: str
    severity: int = Field(ge=1, le=5)


class Link(Model):
    kind: Literal[
        "facebook",
        "instagram",
        "x",
        "discord",
        "telegram",
        "youtube",
        "tiktok",
        "marketplace",
        "shipping_policy",
        "refund_policy",
        "payment_policy",
        "wholesale",
        "products",
    ]
    url: HttpUrl


class Shipping(Model):
    """Whether goods can reach Israel, and on what terms."""

    status: Literal[
        "confirmed",
        "international_unconfirmed",
        "no",
        "forwarder",
        "inquiry",
        "not_investigated",
    ] = "not_investigated"
    evidence: list[Claim] = []
    carriers: list[str] = []
    cost: Claim | None = None
    delivery_time: Claim | None = None
    minimum_order: Claim | None = None
    restrictions: Claim | None = None
    insurance: Claim | None = None
    tracking: Claim | None = None


class Payment(Model):
    method: Literal[
        "paypal",
        "card",
        "bank_transfer",
        "wise",
        "apple_pay",
        "google_pay",
        "klarna",
        "cash_on_delivery",
        "crypto",
        "other",
    ]
    evidence: Claim


class Term(Claim):
    topic: Literal[
        "wholesale_account",
        "bulk_discount",
        "minimum_quantity",
        "allocation",
        "deposit",
        "preorder",
        "cancellation",
        "refund",
    ]


BandaiGame = Literal["one_piece", "dragon_ball", "digimon", "gundam", "union_arena", "other"]


class Supplier(Model):
    id: Slug
    name: str
    country: Country | None
    region: str | None
    kind: Literal["distributor", "wholesaler", "retailer", "marketplace_seller"]
    website: HttpUrl | None
    status: Literal[
        "verified_supplier", "trusted_candidate", "needs_verification", "high_risk", "blacklisted"
    ]
    naruto_listed: bool
    ships_to_israel: bool | None
    accepts_paypal: bool | None
    wholesale: bool | None
    requires_tcg_plus: bool | None
    contacts: list[Contact]
    claims: list[Claim] = Field(min_length=1)
    risks: list[Risk]
    city: str | None = None
    bandai_games: list[BandaiGame] = []
    naruto_languages: list[Language] = []
    sells_cases: bool | None = None
    links: list[Link] = []
    shipping: Shipping = Shipping()
    payments: list[Payment] = []
    terms: list[Term] = []
    discovered_at: AwareDatetime | None = None
    verified_at: AwareDatetime | None = None


class Forwarder(Model):
    """A service that receives parcels abroad and sends them on."""

    id: Slug
    name: str
    website: HttpUrl
    warehouses: list[Country]
    ships_to_israel: bool | None
    evidence: list[Claim] = Field(min_length=1)
    fees: list[Claim] = []
    restrictions: list[Claim] = []
    verified_at: AwareDatetime


class BacklogEntry(Model):
    """A store that still needs research before it may join the suppliers."""

    id: Slug
    name: str
    country: Country | None
    website: HttpUrl | None
    reason: str
    reason_he: str
    next_step: str
    next_step_he: str
    found_at: AwareDatetime


class Offer(Model):
    supplier: Slug
    product: Slug
    unit: str
    price: Money | None
    state: Literal["announced", "interest_list", "preorder", "in_stock", "sold_out", "unknown"]
    quantity: int | None = Field(ge=0)
    max_per_customer: int | None = Field(gt=0)
    note: str | None
    url: HttpUrl
    checked_at: AwareDatetime
    status: Verification


class Event(Model):
    id: Slug
    title: str
    start: date
    end: date | None
    kind: Literal["release", "sale", "deadline", "event"]
    language: Language
    status: Verification
    note: str | None
    source: Source


class MonitoringSource(Model):
    id: Slug
    name: str
    kind: str
    method: str
    feasibility: Literal["ready", "permission", "paid", "manual"]
    limits: str
    ai_allowed: Literal["yes", "no", "per_source", "unchecked"]
    terms_url: HttpUrl | None
    phase: int = Field(ge=1, le=6)
    needs_from_you: str | None
    state: Literal["not_connected", "connected"]


class WatchedOffer(Model):
    supplier: Slug
    product: Slug
    unit: str


class Watch(Model):
    """One page the worker reads, or one it may not read, with the reason."""

    id: Slug
    name: str
    kind: Literal["official_site", "retailer"]
    connector: Literal["official_page", "product_page"]
    url: HttpUrl
    every_minutes: int = Field(ge=15)
    offer: WatchedOffer | None
    status_reliable: bool  # false where the structured data contradicts the page
    terms_url: HttpUrl
    terms_checked_at: AwareDatetime
    terms_note: str = Field(min_length=1)
    allowed: bool


class Dataset(Model):
    products: list[Product]
    suppliers: list[Supplier]
    offers: list[Offer]
    events: list[Event]
    monitoring: list[MonitoringSource]
    watch: list[Watch]
    forwarders: list[Forwarder]
    research_backlog: list[BacklogEntry]


def read_dataset(directory: Path = DATA_DIR) -> Dataset:
    return Dataset(
        **{
            name: TypeAdapter(list[dict]).validate_python(
                json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
            )
            for name in Dataset.model_fields
        }
    )


def find_problems(data: Dataset, now: datetime | None = None) -> list[str]:
    """Rules that span records. An empty list means the dataset is sound."""
    now = now or datetime.now(UTC)
    problems: list[str] = []

    for name in (
        "products",
        "suppliers",
        "events",
        "monitoring",
        "watch",
        "forwarders",
        "research_backlog",
    ):
        ids = [record.id for record in getattr(data, name)]
        problems += [
            f"{name}: duplicate id {i}" for i in sorted({i for i in ids if ids.count(i) > 1})
        ]

    products = {p.id: p for p in data.products}
    supplier_ids = {s.id for s in data.suppliers}

    for product in data.products:
        if product.status == "verified" and not _has_primary(product.sources):
            problems.append(f"product {product.id}: verified without an official source")
        for unit in product.units:
            if unit.status == "verified" and not _has_primary(unit.sources):
                problems.append(f"product {product.id}: {unit.kind} verified without evidence")
            if unit.status == "corroborated" and len({s.url.host for s in unit.sources}) < 2:
                problems.append(f"product {product.id}: {unit.kind} needs two independent sources")

    for supplier in data.suppliers:
        if supplier.status == "verified_supplier" and not _has_primary(supplier.claims):
            problems.append(f"supplier {supplier.id}: verified without an official source")
        if supplier.status == "high_risk" and not supplier.risks:
            problems.append(f"supplier {supplier.id}: high risk without a stated reason")
        problems += _supplier_conflicts(supplier)

    websites = [_site(s.website) for s in data.suppliers if s.website]
    problems += [
        f"suppliers: {site} appears twice"
        for site in sorted({w for w in websites if websites.count(w) > 1})
    ]
    problems += [
        f"research_backlog {entry.id}: already a supplier"
        for entry in data.research_backlog
        if entry.id in supplier_ids or (entry.website and _site(entry.website) in websites)
    ]
    problems += [
        f"forwarder {f.id}: destination stated without evidence"
        for f in data.forwarders
        if f.ships_to_israel is not None and not any(_names_israel(c) for c in f.evidence)
    ]

    for offer in data.offers:
        label = f"offer {offer.supplier}/{offer.product}/{offer.unit}"
        if offer.supplier not in supplier_ids:
            problems.append(f"{label}: unknown supplier")
        product = products.get(offer.product)
        if product is None:
            problems.append(f"{label}: unknown product")
        elif offer.unit not in {product.kind, *(u.kind for u in product.units)}:
            problems.append(f"{label}: unknown unit")

    for event in data.events:
        if event.end and event.end < event.start:
            problems.append(f"event {event.id}: ends before it starts")
        if event.status == "verified" and event.source.kind != "official_statement":
            problems.append(f"event {event.id}: verified without an official source")

    listed = {(o.supplier, o.product, o.unit, o.url) for o in data.offers}
    for watch in data.watch:
        if (watch.connector == "product_page") != (watch.offer is not None):
            problems.append(f"watch {watch.id}: only product pages name an offer")
        if watch.offer:
            offer = watch.offer
            if (offer.supplier, offer.product, offer.unit, watch.url) not in listed:
                problems.append(f"watch {watch.id}: no such offer at this address")
        if watch.url.scheme != "https":
            problems.append(f"watch {watch.id}: needs https")

    problems += [
        f"checked in the future: {s.url}" for s in _all_sources(data) if s.checked_at > now
    ]
    return problems


def _site(url: HttpUrl) -> str:
    """The address that identifies a shop. Marketplaces host many shops, so the path counts."""
    return f"{(url.host or '').removeprefix('www.')}{(url.path or '').rstrip('/')}"


def _names_israel(claim: Claim) -> bool:
    return "israel" in claim.text.lower()


def _supplier_conflicts(supplier: Supplier) -> list[str]:
    """The short yes/no fields must say the same as the detailed records."""
    label = f"supplier {supplier.id}"
    status = supplier.shipping.status
    problems: list[str] = []

    if status == "not_investigated":
        if supplier.shipping.evidence:
            problems.append(f"{label}: has shipping evidence but is marked not investigated")
    else:
        if not supplier.shipping.evidence:
            problems.append(f"{label}: shipping status without evidence")
        expected = {"confirmed": True, "no": False}.get(status)
        if status != "forwarder" and supplier.ships_to_israel is not expected:
            problems.append(f"{label}: ships_to_israel disagrees with its shipping status")
        if expected is not None and not any(map(_names_israel, supplier.shipping.evidence)):
            problems.append(f"{label}: the evidence never mentions Israel")

    paypal = any(p.method == "paypal" for p in supplier.payments)
    if paypal and supplier.accepts_paypal is not True:
        problems.append(f"{label}: accepts_paypal disagrees with its payment methods")
    return problems


def _has_primary(sources: list[Source] | list[Claim]) -> bool:
    return any(s.kind == "official_statement" for s in sources)


def _all_sources(data: Dataset) -> list[Source]:
    found: list[Source] = []
    for p in data.products:
        found += [
            *p.sources,
            *(f.source for f in p.contents),
            *(s for u in p.units for s in u.sources),
        ]
    for s in data.suppliers:
        shipping = s.shipping
        details = [
            shipping.cost,
            shipping.delivery_time,
            shipping.minimum_order,
            shipping.restrictions,
            shipping.insurance,
            shipping.tracking,
        ]
        found += [
            *s.claims,
            *s.risks,
            *(c.source for c in s.contacts),
            *shipping.evidence,
            *(d for d in details if d),
            *(p.evidence for p in s.payments),
            *s.terms,
        ]
    for f in data.forwarders:
        found += [*f.evidence, *f.fees, *f.restrictions]
    found += [e.source for e in data.events]
    return found


def main() -> int:
    problems = find_problems(read_dataset())
    for problem in problems:
        print(problem)
    print("dataset has problems" if problems else "dataset is sound")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
