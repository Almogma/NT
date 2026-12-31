"""The public research dataset in /data: its shape and its integrity rules.

The same files feed the static site and the database, so they are validated in
one place. Run `python -m ntintel.dataset` to check them.
"""

import json
import re
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, available_timezones

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    TypeAdapter,
    model_validator,
)

from ntintel import addresses
from ntintel.games import GAME, ROOT, Game, data_file, topics

DATA_DIR = ROOT / "data"

EvidenceKind = Literal[
    "official_statement", "supplier_document", "retailer_page", "third_party_report"
]
Verification = Literal["unverified", "corroborated", "verified"]
Language = Literal["en", "ja", "fr"]


def comes_later(language: str | None) -> bool:
    """The owner's rule of 30 December 2026: English cards first, and no priority for French.
    What names no language is not held back."""
    return language not in ("en", None)


Currency = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
Country = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]


def _known_topic(topic: str) -> str:
    if topic not in topics():
        raise ValueError("games/games.json has no game with this topic")
    return topic


Topic = Annotated[str, AfterValidator(_known_topic)]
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
        """Amount in the currency's smallest unit (yen and won have no cents)."""
        return round(self.amount * (1 if self.currency in ("JPY", "KRW") else 100))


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


class Barcode(Model):
    """`unit` is what the source sells under it. Shops also print a display's code on one deck."""

    value: str = Field(pattern=r"^\d{12,13}$")
    type: Literal["upc", "ean", "jan"]
    unit: str
    status: Verification
    sources: list[Source] = Field(min_length=1)


class Alias(Model):
    """Another name the product is sold under."""

    text: str = Field(min_length=3, max_length=120)
    source: Source


class Market(Model):
    """Where this edition is sold. No countries: the source does not list them."""

    region: Literal["global", "japan", "asia"]
    countries: list[Country]
    source: Source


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
    barcodes: list[Barcode] = []
    aliases: list[Alias] = []
    sold_in: list[Market] = []


Region = Literal["global", "japan", "asia"]


class PastPrice(Model):
    price: Money
    tax_included: bool | None
    seen_at: AwareDatetime
    replaced_at: AwareDatetime
    url: HttpUrl


class MsrpRecord(Model):
    """What one of Bandai's regional sites says about a product's suggested retail price."""

    product: Slug
    unit: str
    region: Region
    # not_shown: the page has no price line at all, unlike one that says "coming soon".
    state: Literal["published", "coming_soon", "not_shown"]
    price: Money | None
    tax_included: bool | None  # None when Bandai does not say
    quote: str | None = Field(max_length=60)  # the price as printed, never more of the page
    announced_on: date | None
    seen_at: AwareDatetime | None
    source: Source
    history: list[PastPrice]


class ComparedProduct(Model):
    """Another Bandai game's product at its launch, with the price Bandai asked for it."""

    name: str
    code: str
    released_on: date
    price: Money
    tax_included: bool | None
    quote: str = Field(max_length=60)
    source: Source
    confirmed_by: list[Source]
    units: list[Unit]
    note: str | None


class Picture(Model):
    """An official picture of a set, chosen by the owner. It belongs to its rights holders."""

    file: Annotated[str, Field(pattern=r"^[a-z0-9-]+\.webp$")]  # in the game's public/sets
    source: HttpUrl
    cut_out: bool  # a package or a figure on a clear ground, not a full picture


class BothLanguages(Model):
    en: str = Field(min_length=1)
    he: str = Field(min_length=1)


class SetProfile(Model):
    """What one set is about, in our own words, for all its editions."""

    products: list[Slug] = Field(min_length=1)
    about: BothLanguages
    cards: str | None  # as printed: "126+1" are 126 cards and one DON!! card
    leaders: int | None
    leader_names: list[str]  # the new Leader cards that the page names
    counted_in: Language  # the edition that the numbers are of
    picture: Picture | None
    source: Source


class Estimate(Model):
    """A stand-in until Bandai publishes a price. It is never an official price."""

    id: Slug
    products: list[Slug] = Field(min_length=1)
    unit: str
    region: Region
    markup_percent: float = Field(ge=0)  # chosen by the owner
    based_on: ComparedProduct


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
    game: Slug | None = None  # the only game whose products it holds for; none is the whole store


class MinimumOrder(Claim):
    """The smallest order a shop takes, with the figure when the page gives one."""

    amount: Money | None = None
    boxes: int | None = Field(default=None, gt=0)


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


class IsraelRate(Model):
    """What a shop charges to send one order to Israel, read from its own page or checkout."""

    price: Money
    source: Source


class ShippingRate(Source):
    """A price a shop publishes for sending one order to a country. The first that fits holds."""

    # A dump of the dataset names the field in Python's way, and is read again.
    model_config = ConfigDict(
        extra="forbid", frozen=True, validate_by_name=True, validate_by_alias=True
    )

    to: Literal["IL", "US", "NL"]
    price: Money | None  # None when it is free
    from_: Money | None = Field(alias="from")  # the order's value it holds for, both ends included
    up_to: Money | None
    up_to_kg: float | None = Field(gt=0)


class Delivery(Model):
    """Whether a shop delivers inside one country, and the pages that say so."""

    answer: Literal["yes", "no"]
    evidence: Annotated[list[Claim], Field(min_length=1)]
    cost: Claim | None = None
    delivery_time: Claim | None = None


class EuropeDelivery(Delivery):
    """Whether a shop delivers to EU countries beyond its own, or to the Netherlands."""

    netherlands: Literal["yes", "no"] | None = None  # None when the page does not say which


class Destination(Model):
    """What a shop itself says about one narrower destination."""

    status: Literal["verified", "policy", "unsupported", "restricted", "inquiry", "login"]
    evidence: Annotated[list[Claim], Field(min_length=1)]
    cost: Claim | None = None
    delivery_time: Claim | None = None


class Origin(Claim):
    """A place that a page says goods leave from, which need not be where the business is."""

    country: Country
    city: str | None = None
    scope: str | None = None  # the goods or orders it is limited to, when the page limits it


class Premises(Claim):
    """Where a business is registered, has an office or runs a shop that buyers can walk into."""

    use: Literal["registered", "office", "store"]
    country: Country
    city: str | None = None


class ImportDuty(Claim):
    """Who pays the USA's import charges on goods sent there from abroad, by the shop's words."""

    paid: Literal["included", "at_checkout"]  # in the price, or added to it at checkout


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
    israel_rate: IsraelRate | None = None
    rates: list[ShippingRate] = []
    usa: Delivery | None = None
    europe: EuropeDelivery | None = None
    usa_duty: ImportDuty | None = None  # None when the shop does not say
    arizona: Destination | None = None
    shipmycards: Destination | None = None
    origins: list[Origin] = []
    delivery_time: Claim | None = None
    minimum_order: MinimumOrder | None = None
    restrictions: Claim | None = None
    insurance: Claim | None = None
    tracking: Claim | None = None
    reverify: bool = False  # set by the monitoring when its last looks failed, never in the files


PaymentMethod = Literal[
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


class Payment(Model):
    method: PaymentMethod
    evidence: Claim
    preorders: bool = True  # false when the shop says it does not take it for pre-orders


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
    premises: list[Premises] = []
    bandai_games: list[BandaiGame] = []
    naruto_languages: list[Language] = []
    sells_cases: bool | None = None
    links: list[Link] = []
    shipping: Shipping = Shipping()
    payments: list[Payment] = []
    terms: list[Term] = []
    discovered_at: AwareDatetime | None = None
    verified_at: AwareDatetime | None = None


class Listing(Model):
    """What a store says about one game other than Naruto, whose own facts are in suppliers.json."""

    supplier: Slug
    distributor: bool  # Bandai names it as a distributor of this game
    languages: list[Language]
    claims: list[Claim] = Field(min_length=1)


class ForwarderFee(Claim):
    """A published charge of a forwarder, in a form that can be calculated with."""

    kind_of_fee: Literal[
        "incoming", "outgoing", "consolidation", "membership", "insurance", "storage"
    ]
    basis: Literal[
        "parcel", "shipment", "booster_box", "booster_case", "month", "per_100_usd", "days"
    ]
    amount: Money | None  # None only for storage, where what counts is how long it is free
    plan: str | None = None  # None when every plan pays it
    warehouse: str | None = None  # None when every warehouse charges it
    free_days: int | None = Field(default=None, gt=0)
    up_to: float | None = Field(default=None, gt=0)  # the most that insurance covers, in dollars
    unclear: bool = False  # the page does not say plainly that the fee applies, or that it is fixed


class PostageStep(Model):
    up_to_kg: float = Field(gt=0)
    amount: float = Field(gt=0)  # at the step's own top
    per_100g: float = Field(ge=0)  # how much less every 100 grams below it costs


class Postage(Claim):
    """What a forwarder charges from one warehouse to the door in Israel, by weight or volume."""

    warehouse: Country
    currency: Currency
    volume_divisor: int = Field(gt=0)  # cubic centimetres that count as one kilogram
    steps: list[PostageStep] = Field(min_length=1)


class Parcel(Claim):
    """What one unit weighs, as a shop states it for that kind of product."""

    id: str
    unit: str
    language: Language | None  # None when it does not matter
    kg: float = Field(gt=0)
    cm: tuple[float, float, float] | None


class ImportRule(Claim):
    """An Israeli import threshold, tax or clearance fee."""

    id: Slug
    topic: Literal[
        "vat_exempt",
        "duty_exempt",
        "vat",
        "resale",
        "commercial",
        "clearance",
        "one_shipment",
        "quantity",
    ]
    percent: float | None = Field(ge=0)
    fee: Money | None
    over_usd: float | None = Field(ge=0)
    up_to_usd: float | None = Field(gt=0)
    measured_on: Literal["goods", "cif"]  # cif adds shipping and insurance
    carrier: str | None
    unclear: bool = False  # the source leaves room for the other reading of measured_on
    valid_from: date | None = None
    valid_to: date | None = None
    hours: int | None = Field(default=None, gt=0)  # parcels this close together are taxed as one


class Forwarder(Model):
    """A service that receives parcels abroad and sends them on."""

    id: Slug
    name: str
    website: HttpUrl
    warehouses: list[Country]
    ships_to_israel: bool | None
    evidence: list[Claim] = Field(min_length=1)
    fees: list[Claim] = []
    tariff: list[ForwarderFee] = []
    postage: list[Postage] = []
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
    title: str | None = Field(None, min_length=3, max_length=200)  # as the shop prints it
    price_kind: Literal["full", "deposit"] = "full"  # what `price` buys
    language_stated: bool = True  # false when the shop's page does not say which language it sells
    unit_stated: bool = True  # false when it does not say what the price buys, one or a display
    # The only ways to pay for this very item, where its page limits them. None: as in the shop.
    payments: list[PaymentMethod] | None = Field(None, min_length=1)


class Event(Model):
    id: Slug
    title: str
    start: date
    end: date | None
    kind: Literal["release", "sale", "deadline", "event"]
    language: Literal["en", "ja"]
    status: Verification
    note: str | None
    source: Source
    # The hours, only where the source gives them, and the time zone it gives them in.
    opens_at: AwareDatetime | None = None
    closes_at: AwareDatetime | None = None
    time_zone: str | None = None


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
    kind: Literal["official_site", "retailer", "news_site"]
    connector: Literal[
        "official_page",
        "product_page",
        "collection_page",
        "product_sitemap",  # of a Shopify shop: its newest products, whatever they are
        "stock_list",  # a category page read only for what it marks as sold out
        "shop_page",  # its menu and what it lists, where the game may appear
        "news_feed",
        "shipping_countries",
        "shipping_page",
    ]
    url: HttpUrl
    every_minutes: int = Field(ge=15)
    offer: WatchedOffer | None
    supplier: Slug | None = None  # whose shipping the page is about
    status_reliable: bool  # false where the structured data contradicts the page
    # What the page shows while it is sold out, where its data always says "in stock". On a list,
    # what stands beside a product that is sold out.
    sold_out_words: list[str] = []
    terms_url: HttpUrl
    terms_checked_at: AwareDatetime
    terms_note: str = Field(min_length=1)
    allowed: bool
    # False where the terms bar publishing what was read: such a page is left to the private copy.
    publish: bool = True

    @model_validator(mode="after")
    def _list_has_words(self) -> "Watch":
        if self.connector == "stock_list" and not self.sold_out_words:
            raise ValueError("a stock list needs the words that mark a product as sold out")
        if not all(word.strip() for word in self.sold_out_words):
            raise ValueError("an empty word would mark every product as sold out")
        return self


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
    topics: list[Topic] = Field(min_length=1)
    uses: list[
        Literal["announcements", "preorders", "restocks", "buy_sell", "wholesale", "discussion"]
    ] = Field(min_length=1)
    # What the platform permits, not what is running. Running monitors are in watch.json.
    monitoring: Literal["automatic", "authorization", "manual"]
    monitoring_source: Slug | None
    # Discord's number of the server, which names the shop of an announcement copied from there.
    server: str | None = Field(default=None, pattern=r"^\d{15,20}$")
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


ReviewTopic = Literal[
    "delivery",
    "undelivered",  # goods that never came, and not only came late
    "international",
    "packaging",
    "sealed",
    "preorder",
    "allocation",
    "refund",
    "cancellation",
    "authenticity",
    "price",
    "service",
]


class ReviewTheme(Model):
    """What reviewers say about one subject, in our words. Never a copied review or a name."""

    topic: ReviewTopic
    direction: Literal["positive", "negative"]
    reports: Literal["one", "several"]
    # True when the buyers write about card games, at least in part. False: only about other goods.
    # None: the page does not say, so it speaks for the store as a whole.
    cards: bool | None = None
    # The month it was last reported. None when the page gives no date.
    latest: Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")] | None = None
    text: str = Field(min_length=1)
    text_he: str = Field(min_length=1)


class ReviewReading(Model):
    """What a review page showed at one moment."""

    as_of: AwareDatetime
    checked_at: AwareDatetime
    rating: float = Field(ge=0)
    count: int = Field(gt=0)
    recent_count: int | None = Field(default=None, ge=0)
    one_star_percent: int | None = Field(default=None, ge=0, le=100)


class ReviewProfile(Model):
    platform: Literal[
        "trustpilot",
        "google",
        "facebook",
        "ebay",
        "productreview",
        "judge_me",
        "cardmarket",
        "trusted_shops",
        "other",
    ]
    url: HttpUrl
    rating: float = Field(ge=0)
    scale: Literal[5, 10, 100]
    count: int = Field(gt=0)
    recent_count: int | None = Field(default=None, ge=0)  # in the 12 months before as_of
    one_star_percent: int | None = Field(default=None, ge=0, le=100)
    invited: bool | None = None  # the store asks its customers for reviews
    # What the number is about. unsourced: whoever shows it does not say where it comes from.
    # None: orders at the shop itself, except on Google, which rates a place that people visit.
    basis: Literal["own_orders", "physical_store", "other_channel", "unsourced"] | None = None
    replies_percent: int | None = Field(default=None, ge=0, le=100)  # of negative reviews
    as_of: (
        AwareDatetime  # when the page looked like this. A stored copy can be older than the check.
    )
    checked_at: AwareDatetime
    themes: list[ReviewTheme] = []
    history: list[ReviewReading] = []  # earlier readings, oldest first. Never removed.
    # Something that calls for care when reading the score, such as few or invited reviews.
    caution: Bilingual | None = None


class Finding(Claim):
    """One result of a background check."""

    text_he: str = Field(min_length=1)
    topic: Literal[
        "registration",  # a public business register or tax number check
        "legal_notice",  # the store names the company behind it
        "address",
        "premises",  # somebody else confirms the physical store
        "domain",  # the address was registered on `since`
        "trading",  # in business since `since`
        "bandai_history",  # sold Bandai card games before
        "fulfilment",  # orders or pre-orders that did or did not arrive
        "community",
        "fraud_report",
    ]
    direction: Literal["supports", "against", "neutral"]
    since: date | None = None


class Searched(Model):
    """A place that was looked at and gave nothing, so a gap can be told from a check not made."""

    place: Literal[
        "trustpilot",
        "google",
        "facebook",
        "instagram",
        "reddit",
        "discord",
        "telegram",
        "ebay",
        "forums",
        "registry",
        "domain",
    ]
    result: Literal["nothing", "barred"]
    checked_at: AwareDatetime


class Credibility(Model):
    """The independent research behind one supplier's score. The rules are in credibility.py."""

    supplier: Slug
    checked_at: AwareDatetime
    reviews: list[ReviewProfile] = []
    findings: list[Finding] = []
    risks: list[Risk] = []
    searched: list[Searched] = []


class Benefit(Model):
    """Something a customer account opens that a guest does not get."""

    kind: Literal[
        "buying",
        "prices",
        "early_access",
        "invitations",
        "wholesale",
        "cases",
        "coupons",
        "points",
    ]
    free: bool | None  # None when the store does not say
    evidence: Claim


class AccountAccess(Model):
    """What a store says about customer accounts. Public facts only.

    Whether the owner has an account, and every address, name or password, is private and is
    never kept in this repository. See ACCOUNTS.md.
    """

    supplier: Slug
    to_buy: Literal["required", "optional", "unknown"]
    audience: Literal["anyone", "business"] | None
    register_url: HttpUrl | None
    sign_in: Literal["password", "email_code"] | None
    evidence: list[Claim] = Field(min_length=1)
    benefits: list[Benefit]
    paid_membership: Claim | None
    limits: list[Claim]
    # What the terms say about reading the site by a program, signed in or not.
    automation: Literal["barred", "not_stated", "unchecked"]
    automation_evidence: Claim | None


CheckoutFactName = Literal[
    "add_to_cart",
    "preorder_open",
    "max_quantity",
    "sealed_case",
    "login_required",
    "ships_to_israel",
    "ships_to_us",
    "shipping_options",
    "shipping_cost",
    "handling_fees",
    "discounts",
    "payment_options",
    "total",
    "item_price",  # of the goods alone, as a person saw it: it ends a doubt about a price
]
PRICED_FACTS = ("shipping_cost", "handling_fees", "total", "item_price")
CheckoutMethod = Literal["page", "policy", "cart", "store_reply"]


class CheckoutFact(Model):
    """One thing a buyer must know before paying, and how it was learned.

    `cart` means that a person looked at the cart or the shipping step in a browser. No program
    opens either: robots.txt bars it at every shop checked so far, and see PURCHASING.md.
    """

    fact: CheckoutFactName
    answer: Literal["yes", "no"] | None
    quantity: int | None = Field(default=None, gt=0)
    price: Money | None = None
    method: CheckoutMethod | None
    reason: Literal["barred", "sign_in", "by_hand", "unreachable", "not_shown"] | None = None
    source: Claim

    @model_validator(mode="after")
    def _consistent(self) -> "CheckoutFact":
        if (self.answer is None) != (self.reason is not None):
            raise ValueError("an unknown fact needs a reason, and a known one has none")
        if (self.answer is None) != (self.method is None):
            raise ValueError("a known fact needs the way it was learned")
        if self.quantity and self.fact != "max_quantity":
            raise ValueError("only max_quantity has a quantity")
        if self.fact == "max_quantity" and self.answer == "yes" and not self.quantity:
            raise ValueError("a limit needs its quantity")
        if self.price and self.fact not in PRICED_FACTS:
            raise ValueError("this fact has no price")
        if self.fact == "item_price" and self.answer:
            if not self.price or self.method not in ("cart", "store_reply"):
                raise ValueError("only a person can confirm the price of the goods")
        if self.answer is None and (self.quantity or self.price):
            raise ValueError("an unknown fact has no value")
        return self


class Checkout(Model):
    """What a shop shows a guest between its listing and payment. Nothing seen while signed in or
    with an address typed in belongs here: that is the owner's, and stays on the private page."""

    supplier: Slug
    product: Slug
    unit: str
    facts: list[CheckoutFact] = Field(min_length=1)


Topic = Literal[
    "listing",
    "shipping",
    "payments",
    "reviews",
    "contact",
    "product",
    "msrp",
    "event",
    "channel",
]


class Check(Model):
    """The last time research looked at something again. Success and attempt are kept apart."""

    ref: str = Field(pattern=r"^[A-Za-z0-9:/_-]{1,160}$")  # "offer:…", "post:…" or a record's id
    topic: Topic
    attempted_at: AwareDatetime
    verified_at: AwareDatetime | None  # the last time it was read and its record found right
    failures: int = Field(ge=0)  # in a row
    reason: Literal["unreachable", "barred", "unclear"] | None

    @model_validator(mode="after")
    def _consistent(self) -> "Check":
        if (self.failures > 0) != (self.reason is not None):
            raise ValueError("a failed check needs a reason, and a good one has none")
        if self.verified_at and self.verified_at > self.attempted_at:
            raise ValueError("verified after the last attempt")
        return self


class AllocationAnswer[Value](Model):
    value: Value
    source: Claim


class AllocationTerms(Model):
    """What a store says about its allocation. None: it does not say, or nobody has read it."""

    supplier: Slug
    products: list[Slug] | None  # None: everything it sells ahead of release
    basis: (
        AllocationAnswer[
            Literal[
                "distributor_confirmed",  # by the distributor or Bandai, not by the store
                "retailer_confirmed",
                "expected",
                "depends_on_distributor",
                "unconfirmed",  # the store itself says that nothing is confirmed
            ]
        ]
        | None
    )
    guaranteed: AllocationAnswer[Literal["yes", "no"]] | None
    reducible: AllocationAnswer[Literal["yes", "no"]] | None  # may it cut what you asked for?
    refund_if_cut: AllocationAnswer[Literal["full", "less_fees", "none"]] | None
    cancellation: AllocationAnswer[Literal["free", "until_cutoff", "fee", "no"]] | None
    # if_cut: returned only when the store cannot supply.
    deposit: AllocationAnswer[Literal["refundable", "if_cut", "no"]] | None

    @property
    def answers(self) -> list[AllocationAnswer]:
        found = (
            self.basis,
            self.guaranteed,
            self.reducible,
            self.refund_if_cut,
            self.cancellation,
            self.deposit,
        )
        return [answer for answer in found if answer]


class Dataset(Model):
    products: list[Product]
    msrp: list[MsrpRecord]
    estimates: list[Estimate]
    suppliers: list[Supplier]
    offers: list[Offer]
    events: list[Event]
    monitoring: list[MonitoringSource]
    watch: list[Watch]
    forwarders: list[Forwarder]
    research_backlog: list[BacklogEntry]
    channels: list[Channel]
    posts: list[Post]
    credibility: list[Credibility] = []
    allocations: list[AllocationTerms] = []
    checks: list[Check] = []
    accounts: list[AccountAccess] = []
    checkouts: list[Checkout] = []
    import_rules: list[ImportRule] = []
    parcels: list[Parcel] = []
    listings: list[Listing] = []
    sets: list[SetProfile] = []


def excluded_hosts() -> set[str]:
    """Shops the owner decided to leave out, so that nothing adds them again."""
    rows = json.loads((ROOT / "research/excluded.json").read_text("utf-8"))
    return {row["host"] for row in rows}


def read_dataset(directory: Path | None = None) -> Dataset:
    """The chosen game's data, or that of one folder."""
    data = Dataset(
        **{
            name: TypeAdapter(list[dict]).validate_python(
                json.loads(
                    (directory / f"{name}.json" if directory else data_file(name)).read_text(
                        encoding="utf-8"
                    )
                )
            )
            for name in Dataset.model_fields
        }
    )
    data = data.model_copy(update={"watch": data.watch + followed(data)})
    if GAME.id == "naruto":
        return data
    if directory is None:
        rows = json.loads((ROOT / "data/allocations.json").read_text("utf-8"))
        shared = TypeAdapter(list[AllocationTerms]).validate_python(rows)
        data = data.model_copy(update={"allocations": store_terms(shared, data)})
    return for_game(data, GAME)


def followed(data: Dataset) -> list[Watch]:
    """What a shop adds is read by itself, without an entry in watch.json: once one of its product
    pages is read, its terms were read and its pages are known to say the truth, so each other offer
    of it on the same site is read in the same way. The same rule as in frontend/src/followed.ts.

    A page that sells several things is left out, because its data may speak of any of them.
    """
    known = {str(w.url) for w in data.watch}
    pages = Counter(str(o.url) for o in data.offers)
    read = {}
    for w in data.watch:
        if w.offer and w.allowed and w.publish:
            read.setdefault((w.offer.supplier, w.url.host), []).append(w)
    added: dict[str, Watch] = {}
    for offer in data.offers:
        name = f"auto-{offer.supplier}-{offer.product}-{offer.unit}".replace("_", "-")
        like = read.get((offer.supplier, offer.url.host))
        if not like or str(offer.url) in known or pages[str(offer.url)] > 1:
            continue
        added.setdefault(
            name,
            like[0].model_copy(
                update={
                    "id": name,
                    "name": f"{like[0].name.partition(' (')[0]} ({offer.product.upper()})",
                    "url": offer.url,
                    "offer": WatchedOffer(
                        supplier=offer.supplier, product=offer.product, unit=offer.unit
                    ),
                    "status_reliable": all(w.status_reliable for w in like),
                }
            ),
        )
    return list(added.values())


NARUTO_ONLY = re.compile(r"naruto|ナルト|火影|\bnt-?\d", re.IGNORECASE)


ALLOCATION_ANSWERS = (
    "basis",
    "guaranteed",
    "reducible",
    "refund_if_cut",
    "cancellation",
    "deposit",
)
# These are about one allocation of one game, and never pass to another game.
ONE_ALLOCATION = {"basis": {"distributor_confirmed", "retailer_confirmed", "expected"}}
ONE_ALLOCATION["guaranteed"] = {"yes"}


def store_terms(shared: list[AllocationTerms], data: Dataset) -> list[AllocationTerms]:
    """The rules of the store itself, collected for Naruto, hold for every game. What was read for
    this game comes first. The same rule as storeTerms in frontend/game-data.ts."""
    rows = {row.supplier: row for row in data.allocations if row.products is None}
    for row in shared:
        if row.products is not None:
            continue
        own, rules = rows.get(row.supplier), {}
        for name in ALLOCATION_ANSWERS:
            answer = getattr(row, name)
            says = (
                answer and f"{answer.source.url} {answer.source.text} {answer.source.quote or ''}"
            )
            general = says and not NARUTO_ONLY.search(says)
            if general and answer.value in ONE_ALLOCATION.get(name, ()):
                general = False
            rules[name] = (own and getattr(own, name)) or (answer if general else None)
        if any(rules.values()):
            rows[row.supplier] = (own or row).model_copy(update=rules)
    return [*rows.values(), *(row for row in data.allocations if row.products is not None)]


def for_game(data: Dataset, game: Game) -> Dataset:
    """The stores as seen from another game. The same rules as forGame in frontend/src/data.ts."""
    languages = {p.id: p.language for p in data.products}
    listings = {x.supplier: x for x in data.listings}

    def about[C: Claim](claims: list[C]) -> list[C]:
        return [c for c in claims if not NARUTO_ONLY.search(c.text)]

    def seen(s: Supplier) -> Supplier:
        listing = listings.get(s.id)
        sold = [languages[o.product] for o in data.offers if o.supplier == s.id]
        confirmed = s.status != "verified_supplier" or (listing and listing.distributor)
        return s.model_copy(
            update={
                "naruto_listed": bool(listing or sold or game.bandai_game in s.bandai_games),
                "naruto_languages": [
                    *dict.fromkeys([*(listing.languages if listing else []), *sold])
                ],
                "status": s.status if confirmed else "trusted_candidate",
                "claims": [*(listing.claims if listing else []), *about(s.claims)],
                "risks": about(s.risks),
                "terms": about(s.terms),
            }
        )

    return data.model_copy(update={"suppliers": [seen(s) for s in data.suppliers]})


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
        "channels",
        "posts",
        "import_rules",
    ):
        ids = [record.id for record in getattr(data, name)]
        problems += [
            f"{name}: duplicate id {i}" for i in sorted({i for i in ids if ids.count(i) > 1})
        ]

    products = {p.id: p for p in data.products}
    suppliers = {s.id: s for s in data.suppliers}
    supplier_ids = suppliers.keys()

    for product in data.products:
        if product.status == "verified" and not _has_primary(product.sources):
            problems.append(f"product {product.id}: verified without an official source")
        for unit in product.units:
            if unit.status == "verified" and not _has_primary(unit.sources):
                problems.append(f"product {product.id}: {unit.kind} verified without evidence")
            if unit.status == "corroborated" and len({s.url.host for s in unit.sources}) < 2:
                problems.append(f"product {product.id}: {unit.kind} needs two independent sources")
        problems += _barcode_problems(product)
    printed = [(b.value.zfill(13), p.id) for p in data.products for b in p.barcodes]
    problems += [
        f"barcode {value}: belongs to more than one product or unit"
        for value in sorted({v for v, _ in printed})
        if sum(v == value for v, _ in printed) > 1
    ]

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
    excluded = excluded_hosts()
    for kind, rows in (("supplier", data.suppliers), ("research_backlog", data.research_backlog)):
        problems += [
            f"{kind} {row.id}: the owner left this shop out, see research/excluded.json"
            for row in rows
            if row.website and _on_host(row.website, excluded)
        ]
    problems += [
        f"forwarder {f.id}: destination stated without evidence"
        for f in data.forwarders
        if f.ships_to_israel is not None and not any(_names_israel(c) for c in f.evidence)
    ]

    for f in data.forwarders:
        for fee in f.tariff:
            if (fee.amount is None) != (fee.basis == "days") or (fee.basis == "days") != bool(
                fee.free_days
            ):
                problems.append(f"forwarder {f.id}: {fee.kind_of_fee} fee is incomplete")
        for postage in f.postage:
            if postage.warehouse not in f.warehouses:
                problems.append(f"forwarder {f.id}: postage from a warehouse it does not have")
            tops = [step.up_to_kg for step in postage.steps]
            if tops != sorted(set(tops)):
                problems.append(f"forwarder {f.id}: postage steps are not in order")
    needed = {"vat": "percent", "vat_exempt": "up_to_usd", "duty_exempt": "up_to_usd"}
    needed |= {"one_shipment": "hours"}
    for rule in data.import_rules:
        if rule.topic != "resale" and getattr(rule, needed.get(rule.topic, "over_usd")) is None:
            problems.append(f"import rule {rule.id}: has no value")
        if rule.topic == "clearance" and not (rule.fee and rule.carrier):
            problems.append(f"import rule {rule.id}: has no fee or no carrier")
        if rule.valid_from and rule.valid_to and rule.valid_to < rule.valid_from:
            problems.append(f"import rule {rule.id}: ends before it starts")
    days = {
        now.date(),
        *(r.valid_from for r in data.import_rules if r.valid_from),
        *(r.valid_to + timedelta(days=1) for r in data.import_rules if r.valid_to),
    }
    for topic in ("vat", "vat_exempt", "duty_exempt", "commercial"):
        rules = [r for r in data.import_rules if r.topic == topic]
        for day in sorted(d for d in days if rules and d >= now.date()):
            held = [
                r
                for r in rules
                if (r.valid_from or day) <= day and (r.valid_to is None or day <= r.valid_to)
            ]
            if len(held) != 1:
                problems.append(f"import rule {topic}: {len(held)} hold on {day}")

    for offer in data.offers:
        label = f"offer {offer.supplier}/{offer.product}/{offer.unit}"
        shop = suppliers.get(offer.supplier)
        if shop is None:
            problems.append(f"{label}: unknown supplier")
        elif shop.website and not addresses.known(shop, offer.url):
            problems.append(f"{label}: at another address than its shop, see research/also_at.json")
        product = products.get(offer.product)
        if product is None:
            problems.append(f"{label}: unknown product")
        elif offer.unit not in {product.kind, *(u.kind for u in product.units)}:
            problems.append(f"{label}: unknown unit")

    for event in data.events:
        if event.end and event.end < event.start:
            problems.append(f"event {event.id}: ends before it starts")
        problems += [f"event {event.id}: {problem}" for problem in _hours(event)]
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
        if watch.connector.startswith("shipping_") != (watch.supplier in supplier_ids):
            problems.append(f"watch {watch.id}: a shipping page belongs to one known supplier")
        if (watch.connector == "news_feed") != (watch.kind == "news_site"):
            problems.append(f"watch {watch.id}: a news site is read through its feed")
        if watch.url.scheme != "https":
            problems.append(f"watch {watch.id}: needs https")

    problems += _msrp_problems(data)
    problems += _estimate_problems(data)
    problems += _social_problems(data)
    problems += _credibility_problems(data, now)
    problems += _allocation_problems(data)
    problems += _check_problems(data, now)
    problems += _account_problems(data)
    problems += _checkout_problems(data)
    problems += _listing_problems(data)
    problems += _unstated_problems(data)
    problems += _set_problems(data)
    problems += [
        f"checked in the future: {s.url}"
        for s in (*data.offers, *_all_sources(data))
        if s.checked_at > now
    ]
    return problems


def _hours(event: Event) -> list[str]:
    """Hours fall on the days of their event, in the time zone they were published in."""
    if event.opens_at is None and event.closes_at is None:
        return [] if event.time_zone is None else ["a time zone without hours"]
    if event.time_zone not in available_timezones():
        return ["hours need a known time zone"]
    zone = ZoneInfo(event.time_zone)
    problems = []
    if event.opens_at and event.opens_at.astimezone(zone).date() != event.start:
        problems.append("opens on another day than it starts")
    if event.closes_at and event.closes_at.astimezone(zone).date() != (event.end or event.start):
        problems.append("closes on another day than it ends")
    return problems


def _site(url: HttpUrl) -> str:
    """The address that identifies a shop. Marketplaces host many shops, so the path counts."""
    return f"{(url.host or '').removeprefix('www.')}{(url.path or '').rstrip('/')}"


def _on_host(url: HttpUrl, hosts: set[str]) -> bool:
    """Also true for a subdomain, such as store.example.com."""
    return any(f".{url.host or ''}".endswith(f".{host}") for host in hosts)


EUROPE = re.compile(
    r"\bEurope|\bEU\b|\b(Austria|Belgium|Bulgaria|Croatia|Cyprus|Czech|Denmark|Estonia|Finland|France"
    r"|Germany|Greece|Hungary|Ireland|Italy|Latvia|Lithuania|Luxembourg|Malta|Netherlands|Poland"
    r"|Portugal|Romania|Slovakia|Slovenia|Spain|Sweden)\b"
)


def _names_israel(claim: Claim) -> bool:
    return "israel" in claim.text.lower()


def _supplier_conflicts(supplier: Supplier) -> list[str]:
    """The short yes/no fields must say the same as the detailed records."""
    label = f"supplier {supplier.id}"
    status = supplier.shipping.status
    problems: list[str] = []
    if supplier.shipping.reverify:
        problems.append(f"{label}: reverify is for the monitoring to set")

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

    # These hold the shop's own words. The site itself works out the rest from the USA answer.
    for name, words in (("arizona", ("arizona",)), ("shipmycards", ("forward", "shipmycards"))):
        place = getattr(supplier.shipping, name)
        if place and not any(w in c.text.lower() for c in place.evidence for w in words):
            problems.append(f"{label}: the evidence for {name} never mentions it")

    if europe := supplier.shipping.europe:
        said = " ".join(c.text for c in europe.evidence)
        if not EUROPE.search(said):
            problems.append(f"{label}: the evidence for Europe never names it")
        if europe.netherlands and "netherlands" not in said.lower():
            problems.append(f"{label}: the evidence never names the Netherlands")
        if europe.answer == "no" and europe.netherlands == "yes":
            problems.append(f"{label}: a shop that delivers to the Netherlands delivers to Europe")

    paypal = any(p.method == "paypal" for p in supplier.payments)
    if paypal and supplier.accepts_paypal is not True:
        problems.append(f"{label}: accepts_paypal disagrees with its payment methods")
    return problems


INDEPENDENT = {"official_statement", "third_party_report"}
NAMELESS_VAT = ("/vies/rest-api/ms/DE/", "/vies/rest-api/ms/ES/")  # these hide the holder's name


def _credibility_problems(data: Dataset, now: datetime) -> list[str]:
    """Independent evidence must really be independent, and dated."""
    problems: list[str] = []
    suppliers = {s.id: s for s in data.suppliers}
    ids = [c.supplier for c in data.credibility]
    problems += [
        f"credibility {i}: listed twice" for i in sorted({i for i in ids if ids.count(i) > 1})
    ]
    for record in data.credibility:
        label = f"credibility {record.supplier}"
        supplier = suppliers.get(record.supplier)
        if supplier is None:
            problems.append(f"{label}: unknown supplier")
            continue
        own = _host(supplier.website)
        if not (record.reviews or record.findings or record.risks or record.searched):
            problems.append(f"{label}: holds no research")
        pages = [str(r.url) for r in record.reviews]
        if len(pages) != len(set(pages)):
            problems.append(f"{label}: a review page is listed twice")
        for review in record.reviews:
            if review.rating > review.scale:
                problems.append(f"{label}: rating above its scale")
            if review.checked_at > now:
                problems.append(f"{label}: checked in the future")
            moments = [*(r.as_of for r in review.history), review.as_of]
            if moments != sorted(set(moments)):
                problems.append(f"{label}: earlier review readings are out of order")
            if any(r.rating > review.scale for r in review.history):
                problems.append(f"{label}: an earlier rating is above its scale")
            if review.as_of > review.checked_at:
                problems.append(f"{label}: a review page is newer than its check")
            if own and _host(review.url) == own:
                problems.append(f"{label}: reviews on the store's own site are not independent")
        for item in [*record.findings, *record.risks]:
            if item.kind in INDEPENDENT and own and _host(item.url) == own:
                problems.append(f"{label}: the store's own page is called independent")
        for finding in record.findings:
            if finding.topic in {"domain", "trading"} and finding.since is None:
                problems.append(f"{label}: {finding.topic} needs a date")
            if finding.topic == "registration" and finding.kind not in INDEPENDENT:
                problems.append(f"{label}: a registration needs the register as its source")
            if finding.direction == "supports" and any(p in str(finding.url) for p in NAMELESS_VAT):
                problems.append(f"{label}: this VAT register names no holder, so it is neutral")
            if finding.since and finding.since > now.date():
                problems.append(f"{label}: {finding.topic} starts in the future")
        for risk in record.risks:
            if risk.severity >= 4 and risk.kind not in INDEPENDENT:
                problems.append(f"{label}: a severe risk needs an independent source")
            if not risk.text_he:
                problems.append(f"{label}: a risk has no Hebrew text")
    return problems


def _allocation_problems(data: Dataset) -> list[str]:
    hosts = {s.id: _host(s.website) if s.website else None for s in data.suppliers}
    products = {p.id for p in data.products}
    problems: list[str] = []
    seen: set[tuple[str, str | None]] = set()
    for row in data.allocations:
        label = f"allocation {row.supplier}"
        if row.supplier not in hosts:
            problems.append(f"{label}: unknown supplier")
        for product in row.products or [None]:
            if product is not None and product not in products:
                problems.append(f"{label}: unknown product {product}")
            if (row.supplier, product) in seen:
                problems.append(f"{label}: listed twice")
            seen.add((row.supplier, product))
        if not row.answers:
            problems.append(f"{label}: holds no answer")
        if any(not answer.source.text_he for answer in row.answers):
            problems.append(f"{label}: an answer has no Hebrew text")
        if row.basis and row.basis.value == "distributor_confirmed":
            source = row.basis.source
            if source.kind not in INDEPENDENT or _host(source.url) == hosts.get(row.supplier):
                problems.append(f"{label}: only the distributor or Bandai can confirm that")
        if row.basis and row.basis.value.endswith("_confirmed"):
            if not (row.basis.source.quote and row.products):
                problems.append(f"{label}: a confirmed allocation needs a quote and its products")
        if row.guaranteed and row.guaranteed.value == "yes" and row.basis:
            if row.basis.value in ("unconfirmed", "depends_on_distributor"):
                problems.append(f"{label}: guaranteed, yet nothing is confirmed")
    return problems


def _check_problems(data: Dataset, now: datetime) -> list[str]:
    known: dict[str, set[str]] = {
        "listing": {f"offer:{o.supplier}/{o.product}/{o.unit}" for o in data.offers}
        | {f"post:{p.id}" for p in data.posts},
        "product": {p.id for p in data.products},
        "msrp": {f"{r.product}/{r.region}/{r.unit}" for r in data.msrp},
        "event": {e.id for e in data.events},
        "channel": {c.id for c in data.channels},
    }
    suppliers = {s.id for s in data.suppliers}
    problems = [
        f"check {c.topic} {c.ref}: no such record"
        for c in data.checks
        if c.ref not in known.get(c.topic, suppliers)
    ]
    keys = [(c.topic, c.ref) for c in data.checks]
    problems += [
        f"check {t} {r}: listed twice" for t, r in sorted(set(keys)) if keys.count((t, r)) > 1
    ]
    problems += [
        f"check {c.topic} {c.ref}: in the future" for c in data.checks if c.attempted_at > now
    ]
    return problems


def _account_problems(data: Dataset) -> list[str]:
    problems: list[str] = []
    suppliers = {s.id for s in data.suppliers}
    ids = [a.supplier for a in data.accounts]
    problems += [f"account {i}: listed twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    barred = {w.offer.supplier for w in data.watch if w.offer and not w.allowed}
    for record in data.accounts:
        label = f"account {record.supplier}"
        if record.supplier not in suppliers:
            problems.append(f"{label}: unknown supplier")
        if (record.automation == "unchecked") != (record.automation_evidence is None):
            problems.append(f"{label}: its stance on automated reading needs a source")
        if record.supplier in barred and record.automation == "not_stated":
            problems.append(f"{label}: watch.json says its terms bar automated reading")
        if any(b.free is False for b in record.benefits) and not record.paid_membership:
            problems.append(f"{label}: a paid benefit needs the price of the membership")
        if any(not c.text_he for c in _account_claims(record)):
            problems.append(f"{label}: a claim has no Hebrew text")
    return problems


def _checkout_problems(data: Dataset) -> list[str]:
    problems: list[str] = []
    offers = {(o.supplier, o.product, o.unit) for o in data.offers}
    keys = [(c.supplier, c.product, c.unit) for c in data.checkouts]
    problems += [
        f"checkout {'/'.join(k)}: listed twice"
        for k in sorted({k for k in keys if keys.count(k) > 1})
    ]
    for record, key in zip(data.checkouts, keys, strict=True):
        label = f"checkout {'/'.join(key)}"
        if key not in offers:
            problems.append(f"{label}: no such offer")
        names = [f.fact for f in record.facts]
        if len(names) != len(set(names)):
            problems.append(f"{label}: a fact is listed twice")
        for fact in record.facts:
            if not fact.source.text_he:
                problems.append(f"{label}: {fact.fact} has no Hebrew text")
            if fact.fact in ("ships_to_israel", "total") and fact.answer:
                if not _names_israel(fact.source):
                    problems.append(f"{label}: {fact.fact} never mentions Israel")
    return problems


NO_LANGUAGE = re.compile(
    r"names? no (language|edition)|(does|do) not (state|name|say which)( the)? (language|edition)",
    re.IGNORECASE,
)
NO_UNIT = re.compile(r"does not say whether that is a single item", re.IGNORECASE)


def _unstated_problems(data: Dataset) -> list[str]:
    """A note that the page leaves something open is for people. The flag is for the program."""
    problems = []
    for offer in data.offers:
        name = f"offer {offer.supplier}/{offer.product}/{offer.unit}"
        if offer.language_stated and NO_LANGUAGE.search(offer.note or ""):
            problems.append(f"{name}: its note says that no language is stated: language_stated")
        if offer.unit_stated and NO_UNIT.search(offer.note or ""):
            problems.append(f"{name}: its note says that the unit is unknown: unit_stated")
    return problems


def _listing_problems(data: Dataset) -> list[str]:
    problems: list[str] = []
    suppliers = {s.id for s in data.suppliers}
    ids = [x.supplier for x in data.listings]
    problems += [f"listing {i}: listed twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    for record in data.listings:
        if record.supplier not in suppliers:
            problems.append(f"listing {record.supplier}: unknown supplier")
        if record.distributor and not _has_primary(record.claims):
            problems.append(f"listing {record.supplier}: only Bandai can name a distributor")
        if any(not c.text_he for c in record.claims):
            problems.append(f"listing {record.supplier}: a claim has no Hebrew text")
    return problems


def _account_claims(record: AccountAccess) -> list[Claim]:
    single = [record.paid_membership, record.automation_evidence]
    return [
        *record.evidence,
        *(b.evidence for b in record.benefits),
        *record.limits,
        *(c for c in single if c),
    ]


def _set_problems(data: Dataset) -> list[str]:
    known = {p.id for p in data.products}
    named = [p for s in data.sets for p in s.products]
    official = GAME.official_sites
    problems = [
        f"sets: {p} is described twice" for p in sorted({p for p in named if named.count(p) > 1})
    ]
    problems += [f"sets: unknown product {p}" for p in sorted(set(named) - known)]
    for one in data.sets:
        if one.source.url.host not in official:
            problems.append(f"set {one.products[0]}: described without an official source")
        if one.picture and one.picture.source.host not in official:
            problems.append(f"set {one.products[0]}: its picture is not from an official site")
    return problems


def _host(url: HttpUrl | None) -> str:
    return (url.host or "").removeprefix("www.") if url else ""


def _msrp_problems(data: Dataset) -> list[str]:
    """An official price must come from Bandai's own site, and be filed once."""
    problems: list[str] = []
    products = {p.id: p for p in data.products}
    seen: set[tuple[str, str, str]] = set()
    home: dict[str, list[Money]] = {}
    for record in data.msrp:
        label = f"msrp {record.product}/{record.region}/{record.unit}"
        product = products.get(record.product)
        if product is None:
            problems.append(f"{label}: unknown product")
            continue
        if record.unit not in {product.kind, *(u.kind for u in product.units)}:
            problems.append(f"{label}: unknown unit")
        if (record.region == "japan") != (product.language == "ja"):
            problems.append(f"{label}: the region does not sell this language")
        key = (record.product, record.region, record.unit)
        if key in seen:
            problems.append(f"{label}: listed twice")
        seen.add(key)
        official = record.source.url.host in GAME.official_sites
        if record.source.kind != "official_statement" or not official:
            problems.append(f"{label}: needs Bandai's own page as its source")
        if (record.state == "published") != (record.price is not None):
            problems.append(f"{label}: state and price disagree")
        if (record.price is None) != (record.seen_at is None):
            problems.append(f"{label}: a price needs the time it was first seen")
        ends = [h.replaced_at for h in record.history]
        starts = [h.seen_at for h in record.history]
        if record.seen_at:
            starts.append(record.seen_at)
        if starts != sorted(starts) or any(a > b for a, b in zip(ends, starts[1:], strict=False)):
            problems.append(f"{label}: its history is out of order")
        if record.price and record.region != "asia":
            home.setdefault(record.product, []).append(record.price)
    for product in data.products:
        prices = home.get(product.id, [])
        if (product.msrp is None and prices) or (product.msrp and product.msrp not in prices):
            problems.append(f"product {product.id}: msrp disagrees with msrp.json")
    return problems


COMPARED_SITES = {"en.onepiece-cardgame.com", "www.onepiece-cardgame.com", "sec.carddass.com"}


def valid_barcode(value: str) -> bool:
    """Whether the last digit fits the others, as in every UPC, EAN and JAN."""
    if not re.fullmatch(r"\d{12,13}", value):
        return False
    digits = [int(c) for c in value.zfill(13)]
    return sum(d * (3 if i % 2 else 1) for i, d in enumerate(digits)) % 10 == 0


def _barcode_problems(product: Product) -> list[str]:
    problems = []
    units = {product.kind, *(u.kind for u in product.units)}
    for code in product.barcodes:
        label = f"product {product.id}: barcode {code.value}"
        if not valid_barcode(code.value):
            problems.append(f"{label} has a wrong check digit")
        if code.unit not in units:
            problems.append(f"{label} names an unknown unit")
        if code.status == "verified" and not _has_primary(code.sources):
            problems.append(f"{label} verified without evidence")
        if code.status == "corroborated" and len({s.url.host for s in code.sources}) < 2:
            problems.append(f"{label} needs two independent sources")
    return problems


def _estimate_problems(data: Dataset) -> list[str]:
    """An estimate rests on a launch price from Bandai's own pages, one for each product."""
    problems: list[str] = []
    products = {p.id: p for p in data.products}
    named = [p for e in data.estimates for p in e.products]
    problems += [
        f"estimates: {p} has two" for p in sorted({p for p in named if named.count(p) > 1})
    ]
    for estimate in data.estimates:
        label = f"estimate {estimate.id}"
        source = estimate.based_on.source
        if source.kind != "official_statement" or source.url.host not in COMPARED_SITES:
            problems.append(f"{label}: needs Bandai's own page as its source")
        for name in estimate.products:
            product = products.get(name)
            if product is None:
                problems.append(f"{label}: unknown product {name}")
            elif estimate.unit != product.kind:
                problems.append(f"{label}: the unit must be the smallest item of {name}")
            elif (estimate.region == "japan") != (product.language == "ja"):
                problems.append(f"{label}: the region does not sell the language of {name}")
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
        *(r.source for r in data.msrp),
        *(e.based_on.source for e in data.estimates),
        *(s for e in data.estimates for s in e.based_on.confirmed_by),
        *(s for e in data.estimates for u in e.based_on.units for s in u.sources),
    ]
    for p in data.products:
        found += [
            *p.sources,
            *(f.source for f in p.contents),
            *(s for u in p.units for s in u.sources),
            *(s for b in p.barcodes for s in b.sources),
            *(a.source for a in p.aliases),
            *(m.source for m in p.sold_in),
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
            shipping.usa_duty,
        ]
        found += [
            *s.claims,
            *s.risks,
            *(c.source for c in s.contacts),
            *shipping.evidence,
            *(
                c
                for place in (
                    shipping.usa,
                    shipping.europe,
                    shipping.arizona,
                    shipping.shipmycards,
                )
                if place
                for c in (*place.evidence, place.cost, place.delivery_time)
                if c
            ),
            *shipping.origins,
            *s.premises,
            *(d for d in details if d),
            *([shipping.israel_rate.source] if shipping.israel_rate else []),
            *shipping.rates,
            *(p.evidence for p in s.payments),
            *s.terms,
        ]
    for f in data.forwarders:
        found += [*f.evidence, *f.fees, *f.tariff, *f.postage, *f.restrictions]
    for c in data.credibility:
        found += [*c.findings, *c.risks]
    found += [answer.source for row in data.allocations for answer in row.answers]
    for a in data.accounts:
        found += _account_claims(a)
    found += [f.source for c in data.checkouts for f in c.facts]
    found += [e.source for e in data.events]
    found += [*data.import_rules, *data.parcels]
    found += [c for x in data.listings for c in x.claims]
    found += [s.source for s in data.sets]
    return found


def main() -> int:
    problems = find_problems(read_dataset())
    for problem in problems:
        print(problem)
    print("dataset has problems" if problems else "dataset is sound")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
