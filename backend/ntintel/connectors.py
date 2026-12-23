"""Turn a page into facts. Rules only: anything a page does not state stays unknown."""

import json
from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from selectolax.parser import HTMLParser

AVAILABILITY = {
    "preorder": "preorder",
    "presale": "preorder",
    "instock": "in_stock",
    "limitedavailability": "in_stock",
    "onlineonly": "in_stock",
    "outofstock": "sold_out",
    "soldout": "sold_out",
}
OPEN = ("preorder", "in_stock")
ZERO_DECIMAL = {"JPY", "KRW"}
PRODUCT_TYPES = {"Product", "ProductGroup"}


class Unreadable(Exception):
    """The page no longer states what the connector reads. Reported, never guessed."""


@dataclass(frozen=True)
class Listing:
    state: str
    price_minor: int | None
    currency: str | None


def read_listing(html: str, released: bool) -> Listing:
    """Price and availability from the page's own structured data.

    Before release, shops mark pre-orders as "in stock", so that reads as a pre-order.
    Several variants give the cheapest one that can be ordered, else the cheapest.
    """
    tree = HTMLParser(html)
    found = [*_json_ld(tree)] or [*_microdata(tree)] or [*_meta(tree)]
    if not found:
        raise Unreadable("no price or availability in the page's structured data")
    best = min(
        found,
        key=lambda o: (o.state not in OPEN, o.price_minor is None, o.price_minor or 0),
    )
    if best.state == "in_stock" and not released:
        return Listing("preorder", best.price_minor, best.currency)
    return best


def _listing(availability: object, price: object, currency: object) -> Listing | None:
    word = str(availability or "").rstrip("/").rsplit("/", 1)[-1]
    state = AVAILABILITY.get(word.lower().replace(" ", "").replace("_", ""), "unknown")
    code = str(currency or "").strip().upper()
    minor = _minor(price, code) if len(code) == 3 and code.isalpha() else None
    if state == "unknown" and minor is None:
        return None
    return Listing(state, minor, code if minor else None)


def _minor(price: object, currency: str) -> int | None:
    """Smallest units. Zero and unclear formats are placeholders, not prices."""
    try:
        amount = Decimal(str(price).strip())
    except InvalidOperation:
        return None
    if not amount.is_finite() or amount <= 0 or amount > 10_000_000:
        return None
    return int((amount * (1 if currency in ZERO_DECIMAL else 100)).to_integral_value())


def _as_list(value: object) -> list:
    return value if isinstance(value, list) else [] if value is None else [value]


def _json_ld(tree: HTMLParser) -> Iterator[Listing]:
    for script in tree.css('script[type="application/ld+json"]'):
        try:
            data = json.loads(script.text(), strict=False)
        except ValueError:
            continue
        # Only the page's own product: related items are nested deeper or in lists.
        for node in _as_list(data):
            graph = _as_list(node.get("@graph")) if isinstance(node, dict) else []
            for item in graph or [node]:
                yield from _product_offers(item)


def _product_offers(item: object) -> Iterator[Listing]:
    if not isinstance(item, dict) or not PRODUCT_TYPES & set(_as_list(item.get("@type"))):
        return
    for variant in _as_list(item.get("hasVariant")):
        yield from _product_offers(variant)
    for offer in _as_list(item.get("offers")):
        if not isinstance(offer, dict):
            continue
        for part in _as_list(offer.get("offers")) or [offer]:
            if not isinstance(part, dict):
                continue
            spec = next((s for s in _as_list(part.get("priceSpecification"))), None)
            spec = spec if isinstance(spec, dict) else {}
            listing = _listing(
                part.get("availability"),
                part.get("price", part.get("lowPrice", spec.get("price"))),
                part.get("priceCurrency", spec.get("priceCurrency")),
            )
            if listing:
                yield listing


def _microdata(tree: HTMLParser) -> Iterator[Listing]:
    scope = tree.css_first('[itemprop="offers"]')
    if scope is None:
        return

    def value(name: str) -> str | None:
        node = scope.css_first(f'[itemprop="{name}"]')
        if node is None:
            return None
        return node.attributes.get("content") or node.attributes.get("href") or node.text()

    listing = _listing(value("availability"), value("price"), value("priceCurrency"))
    if listing:
        yield listing


def _meta(tree: HTMLParser) -> Iterator[Listing]:
    def value(name: str) -> str | None:
        node = tree.css_first(f'meta[property="{name}"]')
        return node.attributes.get("content") if node else None

    listing = _listing(
        value("product:availability") or value("og:availability"),
        value("product:price:amount") or value("og:price:amount"),
        value("product:price:currency") or value("og:price:currency"),
    )
    if listing:
        yield listing


def read_lines(html: str) -> list[str]:
    """The page's visible text, one line per block, without menus or repeats."""
    tree = HTMLParser(html)
    tree.strip_tags(["script", "style", "noscript", "template", "svg", "header", "nav", "footer"])
    body = tree.css_first("main") or tree.body
    text = body.text(separator="\n") if body else ""
    lines = dict.fromkeys(" ".join(line.split()) for line in text.splitlines())
    found = [line for line in lines if len(line) > 3]
    if not found:
        raise Unreadable("the page has no readable text")
    return found
