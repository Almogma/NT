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

EvidenceKind = Literal["official_statement", "supplier_document", "retailer_page"]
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
    channel: Literal["email", "phone", "whatsapp"]
    value: str
    source: Source


class Claim(Source):
    text: str


class Risk(Claim):
    rule: str
    severity: int = Field(ge=1, le=5)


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


class Bilingual(Model):
    en: str = Field(min_length=1)
    he: str = Field(min_length=1)


class Audience(Model):
    count: int = Field(gt=0)
    as_of: date


class ChannelEvidence(Model):
    text: str = Field(min_length=1)
    text_he: str = Field(min_length=1)
    url: HttpUrl
    checked_at: AwareDatetime


SocialLanguage = Annotated[str, Field(pattern=r"^[a-z]{2}$")]


class Channel(Model):
    """A public page, account, group or feed where offers and news appear."""

    id: Slug
    platform: Literal[
        "facebook_group",
        "facebook_page",
        "instagram",
        "discord",
        "telegram",
        "whatsapp",
        "reddit",
        "x",
        "youtube",
        "rss",
        "newsletter",
        "forum",
        "marketplace",
        "website",
    ]
    name: str = Field(min_length=1)
    url: HttpUrl
    country: Country | None
    languages: list[SocialLanguage] = Field(min_length=1)
    owner: Literal["official", "distributor", "retailer", "community", "creator", "marketplace"]
    supplier: Slug | None
    topics: list[Literal["naruto", "one_piece", "bandai_tcg", "tcg"]] = Field(min_length=1)
    uses: list[
        Literal["announcements", "preorders", "restocks", "buy_sell", "wholesale", "discussion"]
    ] = Field(min_length=1)
    # What the platform permits, not what is running. Running monitors are in watch.json.
    monitoring: Literal["automatic", "authorization", "manual"]
    monitoring_source: Slug | None
    access: Literal["public", "join", "unknown"]
    audience: Audience | None
    # confirmed: the owner's own site links to it. backlog: not yet worth relying on.
    status: Literal["confirmed", "found", "backlog"]
    note: Bilingual | None
    discovered_at: AwareDatetime
    evidence: list[ChannelEvidence] = Field(min_length=1)


class Post(Model):
    """One real post. `also_at` holds the same news posted elsewhere."""

    id: Slug
    channel: Slug
    url: HttpUrl
    also_at: list[HttpUrl]
    published_on: date | None
    discovered_at: AwareDatetime
    checked_at: AwareDatetime
    language: SocialLanguage
    original: str = Field(min_length=1, max_length=300)  # a short quote, never the full post
    summary: Bilingual
    products: list[Slug]
    kind: Literal[
        "announcement", "preorder", "interest_list", "allocation", "restock", "event", "warning"
    ]
    price: Money | None
    unit: str | None
    quantity: int | None = Field(ge=0)
    deposit: Money | None
    deadline: date | None
    status: Verification


class Dataset(Model):
    products: list[Product]
    suppliers: list[Supplier]
    offers: list[Offer]
    events: list[Event]
    monitoring: list[MonitoringSource]
    watch: list[Watch]
    channels: list[Channel]
    posts: list[Post]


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

    for name in ("products", "suppliers", "events", "monitoring", "watch", "channels", "posts"):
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

    problems += _social_problems(data)
    problems += [
        f"checked in the future: {s.url}" for s in _all_sources(data) if s.checked_at > now
    ]
    return problems


def _social_problems(data: Dataset) -> list[str]:
    problems: list[str] = []
    suppliers = {s.id for s in data.suppliers}
    products = {p.id for p in data.products}
    units = {p.kind for p in data.products} | {u.kind for p in data.products for u in p.units}
    methods = {m.id for m in data.monitoring}
    channels = {c.id: c for c in data.channels}

    urls = [str(c.url).rstrip("/").lower() for c in data.channels]
    problems += [
        f"channels: listed twice: {u}" for u in sorted({u for u in urls if urls.count(u) > 1})
    ]
    for channel in data.channels:
        label = f"channel {channel.id}"
        if channel.supplier and channel.supplier not in suppliers:
            problems.append(f"{label}: unknown supplier")
        if channel.monitoring_source and channel.monitoring_source not in methods:
            problems.append(f"{label}: unknown monitoring source")

    seen: dict[tuple[str, str | None], str] = {}
    for post in data.posts:
        label = f"post {post.id}"
        channel = channels.get(post.channel)
        if channel is None:
            problems.append(f"{label}: unknown channel")
        elif post.status == "verified" and (channel.owner, channel.status) != (
            "official",
            "confirmed",
        ):
            problems.append(f"{label}: verified without an official source")
        if unknown := set(post.products) - products:
            problems.append(f"{label}: unknown product {', '.join(sorted(unknown))}")
        if post.unit and post.unit not in units:
            problems.append(f"{label}: unknown unit")
        if (post.price or post.deposit) and not post.unit:
            problems.append(f"{label}: a price needs a unit")
        if post.published_on and post.published_on > post.discovered_at.date():
            problems.append(f"{label}: published after it was found")
        # One listing may price a box and a case, so the unit is part of the key.
        for url in (post.url, *post.also_at):
            first = seen.setdefault((str(url), post.unit), post.id)
            if first != post.id:
                problems.append(f"{label}: same post as {first}")
    return problems


def _has_primary(sources: list[Source] | list[Claim]) -> bool:
    return any(s.kind == "official_statement" for s in sources)


def _all_sources(data: Dataset) -> list[Source | ChannelEvidence | Post]:
    found: list[Source | ChannelEvidence | Post] = [
        *(e for c in data.channels for e in c.evidence),
        *data.posts,
    ]
    for p in data.products:
        found += [
            *p.sources,
            *(f.source for f in p.contents),
            *(s for u in p.units for s in u.sources),
        ]
    for s in data.suppliers:
        found += [*s.claims, *s.risks, *(c.source for c in s.contacts)]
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
