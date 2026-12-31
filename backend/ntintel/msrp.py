"""Asking prices measured against Bandai's own suggested retail price (MSRP).

The twin of frontend/src/msrp.ts. Both are tested against frontend/src/samples/premium_cases.json,
so an alert and the badge on the site cannot disagree. No network and no database here.
"""

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Literal
from urllib.parse import urljoin, urlsplit

from pydantic import AwareDatetime, BaseModel, ConfigDict
from selectolax.parser import HTMLParser, Node

from ntintel.connectors import ZERO_DECIMAL, Unreadable
from ntintel.dataset import Dataset, Money, MsrpRecord, PastPrice, Product, Region, Source

AT = 0.5  # within this many percent counts as "at MSRP"
JAPAN_TAX = 10  # Japan's standard consumption tax, which Bandai's yen prices state they include
ASIA = {"SG", "MY", "PH", "HK", "TW", "MO", "TH", "ID", "VN", "KR"}


def region_of(country: str) -> Region:
    return "japan" if country == "JP" else "asia" if country in ASIA else "global"


def _per_major(currency: str) -> int:
    return 1 if currency in ZERO_DECIMAL else 100


def _round(amount: float, currency: str) -> float:
    per = _per_major(currency)
    return int(amount * per + 0.5) / per  # halves go up, as in the browser


def _size(unit: str, product: Product) -> tuple[int, bool] | None:
    """How many of the product's smallest item a unit holds, and whether two sources say so."""
    count, confirmed, seen = 1, True, set()
    while unit != product.kind:
        step = next((u for u in product.units if u.kind == unit), None)
        if step is None or unit in seen:
            return None
        seen.add(unit)
        count *= step.quantity
        confirmed = confirmed and step.status != "unverified"
        unit = step.contains
    return count, confirmed


@dataclass(frozen=True)
class Reference:
    price: Money
    region: Region
    calculated: bool
    tax_included: bool | None
    url: str | None = None  # the page an estimate rests on


def reference(
    records: list[MsrpRecord], product: Product, unit: str, region: Region
) -> Reference | None:
    """The official price of a unit in one region. None when Bandai has published none."""
    priced = [
        (r, r.price)
        for r in records
        if r.product == product.id and r.region == region and r.price is not None
    ]
    for record, price in priced:
        if record.unit == unit:
            return Reference(price, region, False, record.tax_included)
    target = _size(unit, product)
    if target is None or not target[1]:
        return None
    for record, price in priced:
        size = _size(record.unit, product)
        if size and size[1]:
            amount = _round(price.amount * target[0] / size[0], price.currency)
            return Reference(
                Money(amount=amount, currency=price.currency), region, True, record.tax_included
            )
    return None


def official_price(
    data: Dataset, product: str, unit: str | None, country: str | None, at: datetime | None = None
) -> Reference | None:
    """The official price a listing is measured against."""
    item = next((p for p in data.products if p.id == product), None)
    if item is None or not unit:
        return None
    home: Region = "japan" if item.language == "ja" else "global"
    # A Japanese edition has one official price wherever it is sold: Japan's.
    first = home if item.language == "ja" or not country else region_of(country)
    records = data.msrp if at is None else records_at(data.msrp, at)
    order: list[Region] = [first, *(r for r in ("global", "asia", "japan") if r != first)]
    return next((f for r in order if (f := reference(records, item, unit, r))), None)


NOT_A_PRICE = ("deposit", "interest")


def premium(
    data: Dataset,
    product: str,
    unit: str | None,
    price_minor: int | None,
    currency: str | None,
    country: str | None,
    rates: Mapping[str, float],
    *,
    tax_included: bool | None = None,
    at: datetime | None = None,
    price_kind: str = "full",
) -> float | None:
    """Percent above MSRP, negative when below. None when it cannot be known.

    `rates` holds units of each currency for one shekel. A deposit or a figure on an interest list
    (`price_kind`, as in ntintel.identity) is not a price, and is never measured.
    `at` measures against the official price in force at that time instead of the current one.
    """
    if price_kind in NOT_A_PRICE:
        return None
    found = official_price(data, product, unit, country, at)
    if found is None or not price_minor or not currency:
        return None
    return _percent_over(found, price_minor, currency, rates, tax_included)


def _percent_over(
    found: Reference,
    price_minor: int,
    currency: str,
    rates: Mapping[str, float],
    tax_included: bool | None,
) -> float | None:
    amount = found.price.amount
    if tax_included is False and found.tax_included and found.region == "japan":
        amount = _round(amount / (1 + JAPAN_TAX / 100), found.price.currency)
    if found.price.currency != currency:
        table = {"ILS": 1.0, **rates}
        theirs, ours = table.get(currency), table.get(found.price.currency)
        if not theirs or not ours:
            return None
        amount *= theirs / ours
    return round((price_minor / _per_major(currency) / amount - 1) * 100, 4)


# ---------- The estimate that stands in until Bandai publishes a price ----------


def estimated_price(data: Dataset, product: str, unit: str | None) -> Reference | None:
    """Another Bandai game's launch price with the owner's markup, or None.

    Bandai publishing any price for the product ends its estimate, in every region and unit.
    """
    item = next((p for p in data.products if p.id == product), None)
    record = next((e for e in data.estimates if product in e.products), None)
    if item is None or record is None or not unit:
        return None
    if any(r.product == product and r.price for r in data.msrp):
        return None
    size = _size(unit, item)
    if size is None or not size[1]:
        return None
    base = record.based_on
    amount = base.price.amount * (100 + record.markup_percent) / 100 * size[0]
    return Reference(
        price=Money(amount=_round(amount, base.price.currency), currency=base.price.currency),
        region=record.region,
        calculated=True,
        tax_included=base.tax_included,
        url=str(base.source.url),
    )


def estimated_premium(
    data: Dataset,
    product: str,
    unit: str | None,
    price_minor: int | None,
    currency: str | None,
    rates: Mapping[str, float],
    *,
    tax_included: bool | None = None,
    price_kind: str = "full",
) -> float | None:
    """Percent above the estimate. Never word it as a distance from Bandai's price."""
    if price_kind in NOT_A_PRICE:
        return None
    found = estimated_price(data, product, unit)
    if found is None or not price_minor or not currency:
        return None
    return _percent_over(found, price_minor, currency, rates, tax_included)


def within_premium(percent: float | None, limit: float) -> bool:
    """Under the limit passes. 0 means at MSRP or below, and -0.5 strictly below it."""
    if percent is None:
        return False
    return percent < limit or (limit == 0 and percent <= AT)


# ---------- Reading Bandai's product lists ----------


@dataclass(frozen=True)
class OfficialPrice:
    product: str
    region: Region
    unit: str | None  # None when the page does not say what the price buys
    amount_minor: int
    currency: str
    tax_included: bool | None
    url: str


PRICE_LABELS = ("MSRP", "希望小売価格", "建議售價", "建議零售價")
SYMBOLS = {"$": "USD", "¥": "JPY", "￥": "JPY", "円": "JPY", "€": "EUR", "£": "GBP"}
NUMBER = r"(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)"
# Regional dollars come first, so that "HK$40" is never read as 40 US dollars.
DOLLARS = {
    "CA$": "CAD",
    "AU$": "AUD",
    "HK$": "HKD",
    "NT$": "TWD",
    "S$": "SGD",
    "A$": "AUD",
    "C$": "CAD",
    "US$": "USD",
}
BEFORE = re.compile(
    rf"((?<![A-Za-z])(?:CA|AU|HK|NT|US|S|A|C)\$|(?<![A-Za-z])[$¥￥€£])\s*{NUMBER}(?![\d,])"
)
AFTER = re.compile(rf"(?<![\d,.]){NUMBER}\s*(USD|EUR|GBP|JPY|SGD|HKD|TWD|MYR|AUD|CAD|円)")
UNITS = (
    (r"\b(?:per|1|/)\s*pack\b|/\s*pack\b|1\s*パック|パック(?:あたり|単価)|每包", "booster_pack"),
    (r"\b(?:per|1)\s*(?:box|display)\b|/\s*box\b|1\s*(?:BOX|ボックス)|每盒", "booster_box"),
    (r"\b(?:per|1)\s*(?:case|carton)\b|/\s*case\b|1\s*カートン|每箱", "booster_case"),
)
TAX_OUT = re.compile(r"\+\s*tax|excl\w*\.?\s*tax|plus tax|税別|税抜|未稅", re.IGNORECASE)
TAX_IN = re.compile(r"税込|incl\w*\.?\s*tax|tax incl|含稅", re.IGNORECASE)


def parse_price(text: str) -> tuple[int, str, bool | None] | None:
    """Smallest units, currency, and whether tax is included. None when no price is printed.

    Text with two different prices raises, because choosing one would be a guess.
    """
    found = {(DOLLARS.get(sign) or SYMBOLS[sign], number) for sign, number in BEFORE.findall(text)}
    found |= {(SYMBOLS.get(code, code), number) for number, code in AFTER.findall(text)}
    prices = {(code, round(float(n.replace(",", "")) * _per_major(code))) for code, n in found}
    if not prices:
        if re.search(r"\d", text):
            raise Unreadable("an official price is printed in a form that is not known")
        return None
    if len(prices) > 1:
        raise Unreadable("an official price line holds more than one price")
    [(currency, minor)] = prices
    if minor == 0:
        return None
    tax = False if TAX_OUT.search(text) else True if TAX_IN.search(text) else None
    return minor, currency, tax


def read_official_prices(html: str, url: str, data: Dataset) -> list[OfficialPrice]:
    """Every price on one of Bandai's product lists. Empty while they all say "coming soon"."""
    tree = HTMLParser(html)
    links = [
        (card, urljoin(url, card.attributes.get("href") or "")) for card in tree.css("a[href]")
    ]
    cards = [
        (card, address)
        for card, address in links
        if "/products/" in urlsplit(address).path
        and (card.css_first("dt, .cardTitle") or _printed_price(card.text(separator=" ")))
    ]
    if not cards:
        raise Unreadable("the product list is missing")
    records = {_page(r.source.url): r for r in data.msrp if "/products/" in str(r.source.url)}
    kinds = {p.id: p for p in data.products}
    prices = []
    for card, address in cards:
        record = records.get(_page(address))
        if record is None:
            continue  # A product research has not added yet. The page change is reported anyway.
        product = kinds[record.product]
        for text in _price_lines(card):
            price = parse_price(text)
            if price is None:
                continue
            minor, currency, tax = price
            unit = _unit(text, product)
            known = record.price and (record.price.minor, record.price.currency)
            if known and known[1] != currency:
                raise Unreadable(f"the official price of {product.id} is in another currency")
            if unit is None and known == (minor, currency):
                unit = record.unit  # The product's own page says what this price buys.
            prices.append(
                OfficialPrice(
                    product=product.id,
                    region=record.region,
                    unit=unit,
                    amount_minor=minor,
                    currency=currency,
                    tax_included=tax,
                    url=address,
                )
            )
    return prices


def _page(url: object) -> tuple[str | None, str]:
    """The host counts: two editions can have the same path on two of Bandai's sites."""
    parts = urlsplit(str(url))
    return parts.hostname, parts.path


def of_another_edition(records: list[MsrpRecord], product: str, url: str) -> bool:
    """Whether Bandai's page is known to be of another product than the one it was read for."""
    owners = {r.product for r in records if _page(r.source.url) == _page(url)}
    return bool(owners) and product not in owners


def _printed_price(text: str) -> str | None:
    """What stands after the words for an official price."""
    ends = [text.find(word) + len(word) for word in PRICE_LABELS if word in text]
    return " ".join(text[min(ends) :].split()) if ends else None


def _price_lines(card: Node) -> list[str]:
    """Naruto's site lists each price as a term. One Piece's prints it as the card's last line."""
    lines, terms = [], card.css("dt")
    for label in terms:
        if not any(word in label.text() for word in PRICE_LABELS):
            continue
        value = label.next
        while value is not None and value.tag != "dd":
            value = value.next
        lines.append(" ".join(value.text(separator=" ").split()) if value else "")
    if not terms and (line := _printed_price(card.text(separator=" "))):
        lines.append(line)
    return lines


def _unit(text: str, product: Product) -> str | None:
    """What the price buys. A booster price that does not say pack or box stays unknown."""
    if product.kind != "booster_pack":
        return product.kind
    named = [unit for pattern, unit in UNITS if re.search(pattern, text, re.IGNORECASE)]
    return named[0] if len(named) == 1 else None


# ---------- Following a price over time ----------


class PastReading(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_minor: int
    currency: str
    tax_included: bool | None
    url: str
    first_seen_at: AwareDatetime
    replaced_at: AwareDatetime


class OfficialReading(BaseModel):
    """A price read on one of Bandai's product lists, with those it replaced, oldest first."""

    model_config = ConfigDict(extra="forbid")

    product: str
    region: Region
    unit: str | None  # None when the page does not say what the price buys
    amount_minor: int
    currency: str
    tax_included: bool | None
    url: str
    first_seen_at: AwareDatetime
    checked_at: AwareDatetime
    history: list[PastReading] = []


@dataclass(frozen=True)
class OfficialChange:
    # price: published for the first time (no `before`) or changed, whatever happened to the tax.
    # tax: the same amount, but the page now says something else about tax.
    field: Literal["price", "tax"]
    before: PastReading | None
    after: OfficialReading

    @property
    def ref(self) -> str:
        return f"{self.after.product}/{self.after.region}/{self.after.unit}"

    @property
    def at(self) -> datetime:
        return self.after.first_seen_at

    @property
    def url(self) -> str:
        return self.after.url


def _began(record: MsrpRecord) -> datetime | None:
    """When the current price took effect, as far as anyone knows."""
    if record.announced_on:
        return datetime.combine(record.announced_on, time(), UTC)
    return record.seen_at


def note_reading(
    readings: list[OfficialReading], price: OfficialPrice, records: list[MsrpRecord], at: datetime
) -> tuple[list[OfficialReading], OfficialChange | None]:
    """Take in a price just read. A page without a price is no reading, so it erases nothing."""

    def same(r: OfficialReading | MsrpRecord) -> bool:
        return (r.product, r.region, r.unit) == (price.product, price.region, price.unit)

    now = (price.amount_minor, price.currency, price.tax_included)
    old = next((r for r in readings if same(r)), None)
    if old is None:
        record = next((r for r in records if same(r) and r.price), None)
        began = _began(record) if record else None
        if record and record.price and began:
            old = OfficialReading(
                product=record.product,
                region=record.region,
                unit=record.unit,
                amount_minor=record.price.minor,
                currency=record.price.currency,
                tax_included=record.tax_included,
                url=str(record.source.url),
                first_seen_at=began,
                checked_at=record.source.checked_at,
            )
    if old and (old.amount_minor, old.currency, old.tax_included) == now:
        fresh = old.model_copy(update={"checked_at": at, "url": price.url})
        return [*(r for r in readings if not same(r)), fresh], None

    previous = old and PastReading(
        amount_minor=old.amount_minor,
        currency=old.currency,
        tax_included=old.tax_included,
        url=old.url,
        first_seen_at=old.first_seen_at,
        replaced_at=at,
    )
    fresh = OfficialReading(
        **vars(price),
        first_seen_at=at,
        checked_at=at,
        history=[*old.history, previous] if old and previous else [],
    )
    same_amount = previous and (previous.amount_minor, previous.currency) == now[:2]
    change = OfficialChange("tax" if same_amount else "price", previous or None, fresh)
    return [*(r for r in readings if not same(r)), fresh], change


def merge_readings(
    records: list[MsrpRecord], readings: Iterable[OfficialReading]
) -> list[MsrpRecord]:
    """The researched prices with the newer ones monitoring read. Replaced prices are kept."""
    merged = list(records)
    for reading in readings:
        if reading.unit is None:
            continue  # Nobody knows what it buys, so nothing is measured against it.
        place = [
            i
            for i, r in enumerate(merged)
            if (r.product, r.region) == (reading.product, reading.region)
            and (r.unit == reading.unit or r.price is None)
        ]
        if not place:
            continue
        index = next((i for i in place if merged[i].unit == reading.unit), place[0])
        if merged[index].source.checked_at >= reading.checked_at:
            continue
        for step in (*reading.history, reading):
            merged[index] = _replace(merged[index], step, reading)
    return merged


def _replace(
    record: MsrpRecord, step: PastReading | OfficialReading, reading: OfficialReading
) -> MsrpRecord:
    per = _per_major(step.currency)
    price = Money(amount=step.amount_minor / per, currency=step.currency)
    source = Source(url=step.url, checked_at=reading.checked_at, kind="official_statement")
    if (record.price, record.tax_included) == (price, step.tax_included):
        return record.model_copy(update={"source": source})
    began, start = _began(record), step.first_seen_at
    if record.price and began and start <= began:
        if step is not reading:
            return record  # Research already knows a newer price.
        # The latest look at the page disagrees with research, so it wins from then on.
        start = reading.checked_at
    history = list(record.history)
    if record.price and began:
        history.append(
            PastPrice(
                price=record.price,
                tax_included=record.tax_included,
                seen_at=began,
                replaced_at=start,
                url=record.source.url,
            )
        )
    return record.model_copy(
        update={
            "unit": reading.unit,
            "state": "published",
            "price": price,
            "tax_included": step.tax_included,
            "quote": None,
            "announced_on": None,
            "seen_at": start,
            "source": source,
            "history": history,
        }
    )


def records_at(records: list[MsrpRecord], at: datetime) -> list[MsrpRecord]:
    """The records as they stood at a moment: the price then in force, or none."""

    def then(record: MsrpRecord) -> MsrpRecord:
        old = next((h for h in record.history if h.seen_at <= at < h.replaced_at), None)
        if old:
            return record.model_copy(update={"price": old.price, "tax_included": old.tax_included})
        began = _began(record)
        return record if began and began <= at else record.model_copy(update={"price": None})

    return [then(r) for r in records]


@dataclass(frozen=True)
class AskingPrice:
    supplier: str
    product: str
    unit: str
    price_minor: int | None
    currency: str | None
    country: str | None


@dataclass(frozen=True)
class Recalculated:
    listing: AskingPrice
    before: float | None  # None when there was no official price to measure against
    after: float | None


def recalculate(
    data: Dataset,
    change: OfficialChange,
    listings: Iterable[AskingPrice],
    rates: Mapping[str, float],
) -> list[Recalculated]:
    """The premium of every listing the change touches, before and after it.

    `data` must already hold the merged records. Asking prices and exchange rates are the same
    on both sides, so the whole difference comes from the official price.
    """
    moments = (change.at - timedelta(microseconds=1), change.at)
    found = []
    for listing in listings:
        if listing.product != change.after.product:
            continue
        before, after = (
            premium(
                data,
                listing.product,
                listing.unit,
                listing.price_minor,
                listing.currency,
                listing.country,
                rates,
                at=moment,
            )
            for moment in moments
        )
        if before != after:
            found.append(Recalculated(listing, before, after))
    return found
