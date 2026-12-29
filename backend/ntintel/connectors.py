"""Turn a page into facts. Rules only: anything a page does not state stays unknown."""

import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from html import escape, unescape
from typing import Literal
from urllib.parse import urljoin, urlsplit

from selectolax.parser import HTMLParser, Node

from ntintel.games import GAME

AVAILABILITY = {
    "preorder": "preorder",
    "presale": "preorder",
    "instock": "in_stock",
    "limitedavailability": "in_stock",
    "onlineonly": "in_stock",
    # Both take the order now and send it later. WooCommerce says so of a pre-order.
    "backorder": "preorder",
    "availablefororder": "preorder",
    "outofstock": "sold_out",
    "soldout": "sold_out",
}
OPEN = ("preorder", "in_stock")
ZERO_DECIMAL = {"JPY", "KRW"}
PRODUCT_TYPES = {"Product", "ProductGroup"}


def is_opening(before: str | None, after: str | None) -> bool:
    """Switching between two orderable states does not open orders again."""
    return after in OPEN and before not in OPEN


def is_restock(before: str | None, after: str | None) -> bool:
    """Preorders can reopen, and release day alone can change preorder to in_stock."""
    return before == "sold_out" and after == "in_stock"


def is_reopening(before: str | None, after: str | None) -> bool:
    """A pre-order that sold out can be ordered again, which is news even before the release."""
    return before == "sold_out" and after == "preorder"


class Unreadable(Exception):
    """The page no longer states what the connector reads. Reported, never guessed."""


@dataclass(frozen=True)
class Listing:
    state: str
    price_minor: int | None
    currency: str | None


CASE_FROM = 6  # times the cheapest price on the page. A case holds at least that many boxes


def read_listing(
    html: str, released: bool, shared: Literal["single", "case"] | None = None
) -> Listing:
    """Price and availability from the page's own structured data.

    Before release, shops mark pre-orders as "in stock", so that reads as a pre-order.
    Several variants give the cheapest one that can be ordered, else the cheapest. Where a page is
    `shared` by a box and a case, the price tells the two apart, because few shops name them there.
    """
    tree = HTMLParser(html)
    # A place that states the availability goes before one that names only a price.
    reads = (_prestashop_product, _json_ld, _microdata, _meta, _prestashop)
    places = [[*read(tree)] for read in reads]
    stated = [[o for o in place if o.state != "unknown"] for place in places]
    found = next(filter(None, stated), None) or next(filter(None, places), [])
    if not found:
        raise Unreadable("no price or availability in the page's structured data")
    if shared:
        prices = [o.price_minor for o in found if o.price_minor]
        limit = CASE_FROM * min(prices, default=1)
        found = [o for o in found if ((o.price_minor or 0) >= limit) == (shared == "case")]
        if not found:
            raise Unreadable(f"the page's data has no price of a {shared} on a page of both")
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
    text = str(price).strip()
    if re.fullmatch(r"\d{1,3}(,\d{3})+\.\d\d", text):  # 1,437.12
        text = text.replace(",", "")
    try:
        amount = Decimal(text)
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


def _prestashop_product(tree: HTMLParser) -> Iterator[Listing]:
    """The product as a PrestaShop page gives it to its own cart. The page's data for search
    engines may still say "in stock" when this one takes no orders."""
    details = tree.css_first("#product-details[data-product]")
    try:
        product = json.loads(details.attributes.get("data-product") or "") if details else None
    except ValueError:
        return
    if not isinstance(product, dict) or not {"available_for_order", "availability"} <= {*product}:
        return
    # A shop may have some and still take no orders: both must say yes.
    ready = str(product["available_for_order"]) == "1"
    ready = ready and product["availability"] in ("available", "last_remaining_items")
    currency = tree.css_first('meta[property="product:price:currency"]')
    listing = _listing(
        "InStock" if ready else "OutOfStock",
        product.get("price_amount"),
        currency.attributes.get("content") if currency else None,
    )
    if listing:
        yield listing


def _prestashop(tree: HTMLParser) -> Iterator[Listing]:
    """A PrestaShop page without such data: its own cart button, off when nothing can be ordered,
    and the product as the page tells it to the shop's mail service."""
    buttons = tree.css('.product-add-to-cart [data-button-action="add-to-cart"]')
    if len(buttons) != 1:
        return
    told: dict = {}
    for script in tree.css('script[type="application/sender+json"]'):
        try:
            told = json.loads(script.text(), strict=False)
        except ValueError:
            continue
    told = told if isinstance(told, dict) else {}
    state = "OutOfStock" if "disabled" in buttons[0].attributes else "InStock"
    listing = _listing(state, told.get("special_price") or told.get("price"), told.get("currency"))
    if listing:
        yield listing


OTHER_PRODUCTS = re.compile(
    r"related|correlat|also like|potrebbe|liknande|relaterade", re.IGNORECASE
)


def says_sold_out(html: str, words: list[str]) -> bool:
    """Whether one of the words stands on a line of its own, above the list of other products."""
    wanted = {w.casefold() for w in words}
    for line in read_lines(html):
        if OTHER_PRODUCTS.search(line):
            break
        if line.casefold() in wanted:
            return True
    return False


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


PRODUCT_PATH = re.compile(r"/products/[^/]+$|/product/[^/]+/?$|/(?![a-z]{2}/)[^/]+/\d+-[^/]+$")
# As Shopify names them, and as WooCommerce does, where the first has no number.
PRODUCT_LIST = re.compile(r"/sitemap_products_(\d+)\.xml|/product-sitemap(\d*)\.xml")
LOCATION = re.compile(r"<loc>([^<]+)</loc>")
SEARCH_PATH = re.compile(r"/(search|blogs?|news)\b", re.IGNORECASE)
CODE = re.compile(r"(?<![A-Z0-9])([A-Z]{2,3})[- ]?(\d{2})(?![0-9])", re.IGNORECASE)
BRACKETED_CODE = re.compile(r"[\[【]([A-Z]{1,4})-?(\d{2})[\]】]")
OTHER_GAMES = re.compile(r"kayou|mythos|boruto-card-game")


def read_product_links(html: str, base_url: str) -> dict[str, str]:
    """Products of the game that a shop's category page links to: address by product slug."""
    links: dict[str, str] = {}
    products = 0
    for node in HTMLParser(html).css("a[href]"):
        parts = urlsplit(urljoin(base_url, (node.attributes.get("href") or "").strip()))
        if parts.scheme != "https" or parts.hostname != urlsplit(base_url).hostname:
            continue
        if not PRODUCT_PATH.search(parts.path):
            continue
        products += 1
        slug = product_slug(parts.path)
        if GAME.shop_word not in slug or OTHER_GAMES.search(slug):
            continue
        if re.search(r"card-game|tcg", slug) or read_codes(slug.replace("-", " ")):
            links.setdefault(slug, f"https://{parts.hostname}{parts.path}")
    if not products:
        raise Unreadable("the page lists no products")
    return links


def read_sold_out(html: str, base_url: str, words: list[str]) -> dict[str, bool]:
    """Whether a category page marks each of its products as sold out: by product slug.

    A product's card is the largest part of the page that links to no other product. Without the
    mark a product may still be sold out, because some shops mark only a part of them.
    """
    tree = HTMLParser(html)
    for node in tree.css("script, style, template, noscript"):
        node.decompose()
    host = urlsplit(base_url).hostname

    def slug(node: Node) -> str | None:
        parts = urlsplit(urljoin(base_url, (node.attributes.get("href") or "").strip()))
        if parts.hostname != host or not PRODUCT_PATH.search(parts.path):
            return None
        return product_slug(parts.path)

    mark = re.compile(rf"\b({'|'.join(map(re.escape, words))})\b", re.IGNORECASE)
    marked: dict[str, bool] = {}
    for link in tree.css("a[href]"):
        if not (name := slug(link)):
            continue
        card = link
        while card.parent and {slug(a) for a in card.parent.css("a[href]")} <= {name, None}:
            card = card.parent
        found = bool(mark.search(card.text(separator=" ")))
        marked[name] = marked.get(name, False) or found
    if not marked:
        raise Unreadable("the page lists no products")
    return marked


def product_slug(path: str) -> str:
    return path.rstrip("/").rsplit("/", 1)[-1].removesuffix(".html").lower()


def read_newest_products(index: str, base_url: str) -> str:
    """The newest of the product lists that a shop's sitemap names.

    Shopify numbers products as they are made and lists them in that order, so what a shop adds
    is on the last list, before it is in any category of the shop.
    """
    host, lists = urlsplit(base_url).hostname, {}
    for address in _locations(index):
        parts = urlsplit(address)
        if parts.hostname == host and (n := PRODUCT_LIST.fullmatch(parts.path)):
            lists[int(n[1] or n[2] or 1)] = address
    if not lists:
        raise Unreadable("the sitemap names no list of products")
    return lists[max(lists)]


def read_sitemap_products(sitemap: str, base_url: str) -> dict[str, str]:
    """Products of the game on one list of a shop's sitemap: address by product slug."""
    links = "".join(f'<a href="{escape(address)}"></a>' for address in _locations(sitemap))
    return read_product_links(links, base_url)


def _locations(sitemap: str) -> list[str]:
    return [unescape(found.strip()) for found in LOCATION.findall(sitemap)]


def read_game_links(html: str, base_url: str) -> dict[str, str]:
    """Everything on a shop's page, its menu included, that leads to the game: words by address.

    A shop that starts to sell a game names it in its menu, so one page tells of the whole shop.
    """
    host = urlsplit(base_url).hostname
    found: dict[str, str] = {}
    links = HTMLParser(html).css("a[href]")
    for node in links:
        address = urljoin(base_url, (node.attributes.get("href") or "").strip()).split("#")[0]
        parts = urlsplit(address)
        if parts.scheme not in ("http", "https") or parts.hostname != host:
            continue
        if SEARCH_PATH.search(parts.path):
            continue
        words = " ".join(node.text(separator=" ").split())
        path = parts.path.removesuffix(".html").strip("/")
        said = f"{path} {words}".lower().replace("-", " ")
        if GAME.shop_word not in said or OTHER_GAMES.search(said.replace(" ", "-")):
            continue
        if re.search(r"\b(cards?|tcg|ccg|boosters?|decks?)\b", said) or read_codes(said):
            address = parts._replace(scheme="https").geturl()
            named = GAME.shop_word in words.lower()
            words = words if named else re.sub(r"[-/]+", " ", path)
            found[address] = max(found.get(address, ""), words[:120], key=len)
    if not links:
        raise Unreadable("the page has no links")
    return found


def read_codes(text: str, official: bool = False) -> list[str]:
    """Product codes such as NT-01, in order of appearance.

    Bandai puts codes in brackets, so on its own pages a bracketed code counts even
    when its prefix is new.
    """
    found = (
        f"{prefix.upper()}-{number}"
        for prefix, number in CODE.findall(text)
        if prefix.upper() in GAME.codes
    )
    bracketed = (f"{prefix}-{number}" for prefix, number in BRACKETED_CODE.findall(text))
    return list(dict.fromkeys([*found, *(bracketed if official else ())]))


def read_site_links(html: str, base_url: str) -> list[str]:
    """Articles and products an official page links to, on its own site."""
    host = urlsplit(base_url).hostname
    links = (
        urljoin(base_url, (node.attributes.get("href") or "").strip()).split("#")[0]
        for node in HTMLParser(html).css("a[href]")
    )
    return list(
        dict.fromkeys(
            link
            for link in links
            if urlsplit(link).scheme == "https"
            and urlsplit(link).hostname == host
            and "?" not in link
            and re.search(r"/(news|products)/.+\.php$", link)
            and not link.endswith("/article-list.php")
        )
    )
