"""Asking prices measured against Bandai's own suggested retail price (MSRP).

The twin of frontend/src/msrp.ts. Both are tested against frontend/src/samples/premium_cases.json,
so an alert and the badge on the site cannot disagree. No network and no database here.
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

from selectolax.parser import HTMLParser

from ntintel.connectors import ZERO_DECIMAL, Unreadable
from ntintel.dataset import Dataset, Money, MsrpRecord, Product, Region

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
) -> float | None:
    """Percent above MSRP, negative when below. None when it cannot be known.

    `rates` holds units of each currency for one shekel. A deposit is not a price.
    """
    item = next((p for p in data.products if p.id == product), None)
    if item is None or not unit or not price_minor or not currency:
        return None
    home: Region = "japan" if item.language == "ja" else "global"
    # A Japanese edition has one official price wherever it is sold: Japan's.
    first = home if item.language == "ja" or not country else region_of(country)
    order: list[Region] = [first, *(r for r in ("global", "asia", "japan") if r != first)]
    found = next((f for r in order if (f := reference(data.msrp, item, unit, r))), None)
    if found is None:
        return None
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
DOLLARS = {"HK$": "HKD", "NT$": "TWD", "S$": "SGD", "A$": "AUD", "C$": "CAD", "US$": "USD"}
BEFORE = re.compile(rf"(HK\$|NT\$|US\$|S\$|A\$|C\$|(?<![A-Za-z])[$¥￥€£])\s*{NUMBER}(?![\d,])")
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
    cards = [
        (card, card.attributes.get("href") or "")
        for card in tree.css("a[href*='/products/']")
        if card.css_first("dt") or card.css_first(".cardTitle")
    ]
    if not cards:
        raise Unreadable("the product list is missing")
    records = {
        urlsplit(str(r.source.url)).path: r for r in data.msrp if "/products/" in str(r.source.url)
    }
    kinds = {p.id: p for p in data.products}
    prices = []
    for card, href in cards:
        address = urljoin(url, href)
        record = records.get(urlsplit(address).path)
        if record is None:
            continue  # A product research has not added yet. The page change is reported anyway.
        product = kinds[record.product]
        for label in card.css("dt"):
            if not any(word in label.text() for word in PRICE_LABELS):
                continue
            value = label.next
            while value is not None and value.tag != "dd":
                value = value.next
            text = " ".join(value.text(separator=" ").split()) if value else ""
            price = parse_price(text)
            if price is None:
                continue
            minor, currency, tax = price
            prices.append(
                OfficialPrice(
                    product=product.id,
                    region=record.region,
                    unit=_unit(text, product),
                    amount_minor=minor,
                    currency=currency,
                    tax_included=tax,
                    url=address,
                )
            )
    return prices


def _unit(text: str, product: Product) -> str | None:
    """What the price buys. A booster price that does not say pack or box stays unknown."""
    if product.kind != "booster_pack":
        return product.kind
    named = [unit for pattern, unit in UNITS if re.search(pattern, text, re.IGNORECASE)]
    return named[0] if len(named) == 1 else None
