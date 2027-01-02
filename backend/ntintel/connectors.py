"""Turn a page into facts. Rules only: anything a page does not state stays unknown."""

import json
import re
from collections.abc import Collection, Iterable, Iterator
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, time
from decimal import Decimal, InvalidOperation
from html import escape, unescape
from typing import Literal, Protocol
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


NOISE = 0.01  # of a price. Less is a shop rounding, or an exchange rate behind its price


def is_opening(before: str | None, after: str | None) -> bool:
    """Switching between two orderable states does not open orders again."""
    return after in OPEN and before not in OPEN


def is_restock(before: str | None, after: str | None) -> bool:
    """Preorders can reopen, and release day alone can change preorder to in_stock."""
    return before == "sold_out" and after == "in_stock"


def is_reopening(before: str | None, after: str | None) -> bool:
    """A pre-order that sold out can be ordered again, which is news even before the release."""
    return before == "sold_out" and after == "preorder"


def last_stated(states: Iterable[str | None]) -> str | None:
    """The newest of the states, newest first, that says anything. A page that leaves its stock out
    for a while neither closed nor opened, so what comes after is compared with what came before."""
    return next((s for s in states if s and s != "unknown"), None)


class Unreadable(Exception):
    """The page no longer states what the connector reads. Reported, never guessed."""


@dataclass(frozen=True)
class Listing:
    state: str
    price_minor: int | None
    currency: str | None


@dataclass(frozen=True)
class Found:
    """One price on the page, with the words that stand beside it."""

    listing: Listing
    words: str = ""  # what tells it from the page's other prices
    name: str = ""  # the product's


OTHER = -1


class Goods(Protocol):
    """What a page is read for. See `Sought` in identity.py."""

    def fits(self, words: str, name: str, unit: bool = True) -> int:
        """How much of it a price's own words and the product's name say. 0 when they say nothing,
        and `OTHER` when they name something else."""
        ...

    def names(self, words: str) -> bool: ...

    def elsewhere(self, words: Iterable[str], before: str) -> bool:
        """Whether a page the shop sent the reader on to sells another package of the product."""
        ...


class NothingStated(Unreadable):
    """The page's data holds neither a price nor the stock."""


CASE_FROM = 6  # times the cheapest price on the page. A case holds at least that many boxes


def read_listing(
    html: str,
    released: bool,
    shared: Literal["single", "case"] | None = None,
    *,
    goods: Goods | None = None,
    known: Listing | None = None,
    asked: str | None = None,
    address: str | None = None,
    now: datetime | None = None,
) -> Listing:
    """Price and availability from the page's own structured data.

    Before release, shops mark pre-orders as "in stock", so that reads as a pre-order.
    Of several prices it takes the one whose words fit the `goods` best. Where the words do not
    settle it, the price that is already `known` does, and on a page `shared` by a box and its case
    the size of the price. If neither does, the price stays unknown. `address` is where the page
    was found, which is not where it was `asked` for when the shop sent the reader on.
    """
    tree = HTMLParser(html)
    moment = now or datetime.now(UTC)
    products = _own_products(tree, address)
    names = _page_names(tree, products)
    # A place that states the availability goes before one that names only a price.
    places = [
        [*_prestashop_product(tree)],
        [f for item in products for f in _product_offers(item, moment)],
        [*_microdata(tree)],
        [*_meta(tree)],
        [*_prestashop(tree)],
    ]
    stated = [[f for f in place if f.listing.state != "unknown"] for place in places]
    found = next(filter(None, stated), None) or next(filter(None, places), [])
    if not found:
        raise NothingStated("no price or availability in the page's structured data")
    if goods:
        said = [goods.fits("", name, len(found) == 1) for name in names] or [0]
        place, first = (product_slug(urlsplit(a or "").path) for a in (address, asked))
        lost = place != first and names and asked
        if lost and not any(map(goods.names, [*names, re.sub(r"[-_+]", " ", place)])):
            said = [OTHER]
        if lost and goods.elsewhere([*names, re.sub(r"[-_+]", " ", place)], first):
            raise Unreadable("the shop sends the reader to another package")
        if OTHER in said and max(said) < 1:
            raise Unreadable("the page shows another product")
        found = _fitting(found, goods, names[0] if names else "")
    best = _choose([f.listing for f in found], shared, known)
    if best.state == "in_stock" and not released:
        return replace(best, state="preorder")
    return best


def _fitting(found: list[Found], goods: Goods, shown: str) -> list[Found]:
    """Those that agree the most with what is sought, and none that is something else."""
    if len({f.listing for f in found}) == 1:
        # A long name of the only price is the product's, which was read already.
        if all(0 < len(f.words.split()) <= SHORT_NAME for f in found):
            if all(goods.fits(f.words, "", True) == OTHER for f in found):
                raise Unreadable(NOT_HERE)
        return found
    texts, start = [f.words.split() for f in found], 0
    if len({f.words for f in found}) > 1:  # What all of them begin with tells nothing.
        while all(len(t) > start + 1 for t in texts) and len({t[start] for t in texts}) == 1:
            start += 1
    marks = [
        goods.fits(" ".join(text[start:]), f.name or shown, True)
        for f, text in zip(found, texts, strict=True)
    ]
    best = max(marks)
    if best == OTHER:
        raise Unreadable(NOT_HERE)
    return [f for f, mark in zip(found, marks, strict=True) if mark == best]


NOT_HERE = "the page's data has no price of this product"
SHORT_NAME = 3  # words


def _choose(
    found: list[Listing], shared: Literal["single", "case"] | None, known: Listing | None
) -> Listing:
    """The one listing, or what is still sure about several."""
    if known and any(o.currency == known.currency for o in found if o.price_minor):
        found = [o for o in found if o.currency in (known.currency, None)]
    if known and known.price_minor and len({o.price_minor for o in found}) > 1:
        same = [o for o in found if o.price_minor == known.price_minor]
        found, shared = same or found, None if same else shared
    if shared:
        found = _of_size(found, shared)
    if len({(o.price_minor, o.currency) for o in found if o.price_minor}) > 1:
        closed = all(o.state == "sold_out" for o in found)
        return Listing("sold_out" if closed else "unknown", None, None)
    return min(found, key=lambda o: (o.state not in OPEN, o.price_minor is None))


def _of_size(found: list[Listing], shared: Literal["single", "case"]) -> list[Listing]:
    """A box and its case are told apart by their prices, because few shops name them there."""
    prices = sorted({o.price_minor for o in found if o.price_minor})
    limit = CASE_FROM * (prices[0] if prices else 1)
    large = [p for p in prices if p >= limit]
    while large and large[-1] >= CASE_FROM * large[0]:  # Single packs are there as well.
        found = [o for o in found if (o.price_minor or 0) >= limit]
        limit = CASE_FROM * large[0]
        large = [p for p in large if p >= limit]
    chosen = [o for o in found if ((o.price_minor or 0) >= limit) == (shared == "case")]
    if not chosen:
        raise Unreadable(f"the page's data has no price of a {shared} on a page of both")
    return chosen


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
    if isinstance(price, str) and re.fullmatch(r"\d{1,3}\.\d{3}", text):
        return (
            None  # 1.234 is a thousand and more in some countries, and little more than one here.
        )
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


def _own_products(tree: HTMLParser, address: str | None) -> list[dict]:
    """The page's own product as its data gives it, sometimes more than once. Others that the page
    shows are nested deeper, or stand beside it under another address or name."""
    items = []
    for script in tree.css('script[type="application/ld+json"]'):
        try:
            data = json.loads(script.text(), strict=False)
        except ValueError:
            continue
        for node in _as_list(data):
            graph = _as_list(node.get("@graph")) if isinstance(node, dict) else []
            items += [
                item
                for item in graph or [node]
                if isinstance(item, dict) and PRODUCT_TYPES & set(_as_list(item.get("@type")))
            ]
    if len(items) < 2:
        return items
    page = product_slug(urlsplit(address or "").path)
    here = [item for item in items if page and page in _slugs(item)]
    titles = [_flat(t) for t in _headings(tree)]
    here = here or [i for i in items if any(_alike(_flat(i.get("name")), t) for t in titles)]
    name = _flat((here or items)[0].get("name"))
    return [i for i in items if i in here or _alike(_flat(i.get("name")), name)]


def _slugs(item: dict) -> set[str]:
    offers = [o for o in _as_list(item.get("offers")) if isinstance(o, dict)]
    places = [item.get("url"), item.get("@id"), *(o.get("url") for o in offers)]
    return {product_slug(urlsplit(p).path) for p in places if isinstance(p, str)} - {""}


def _flat(name: object) -> str:
    return " ".join(re.findall(r"\w+", unescape(str(name or "")).casefold()))


def _alike(one: str, other: str) -> bool:
    return not one or not other or f" {one} " in f" {other} " or f" {other} " in f" {one} "


def _headings(tree: HTMLParser) -> list[str]:
    title = tree.css_first('meta[property="og:title"]')
    said = [node.text(separator=" ") for node in tree.css("h1")[:1]]
    said.append((title.attributes.get("content") if title else None) or "")
    return [" ".join(text.split()) for text in said if text.strip()]


def _page_names(tree: HTMLParser, products: list[dict]) -> list[str]:
    """What the page calls its product, in its data first."""
    named = [" ".join(unescape(str(p["name"])).split()) for p in products[:1] if p.get("name")]
    return [*dict.fromkeys([*named, *_headings(tree)])]


def _product_offers(item: object, now: datetime, name: str = "") -> Iterator[Found]:
    if not isinstance(item, dict) or not PRODUCT_TYPES & set(_as_list(item.get("@type"))):
        return
    own = " ".join(unescape(str(item.get("name") or "")).split())
    for variant in _as_list(item.get("hasVariant")):
        yield from _product_offers(variant, now, name or own)
    for offer in _as_list(item.get("offers")):
        if not isinstance(offer, dict):
            continue
        for part in _as_list(offer.get("offers")) or [offer]:
            if not isinstance(part, dict) or part.get("validForMemberTier"):
                continue
            words = " ".join(unescape(str(part.get("name") or "")).split())
            if name and not words:
                words = own or str(item.get("sku") or "")
            words = _without(words or str(part.get("sku") or ""), name or own)
            state = "SoldOut" if _ended(part, now) else part.get("availability")
            for price, currency in _prices(part):
                if listing := _listing(state, price, currency):
                    yield Found(listing, words, name or own)


def _without(words: str, name: str) -> str:
    """The words that a variant adds to the name of its product."""
    if name and name.casefold() in words.casefold():
        at = words.casefold().index(name.casefold())
        words = f"{words[:at]} {words[at + len(name) :]}"
    return words.strip(" -–|/:,()")


# Not what this buyer pays: what it cost before, elsewhere, or for members.
NOT_ASKED = re.compile(r"(List|Strikethrough|MSRP|SRP|Regular|Invoice|MinimumAdvertised)", re.I)


def _prices(part: dict) -> Iterable[tuple[object, object]]:
    currency = part.get("priceCurrency")
    if "price" in part:
        return [(part["price"], currency)]
    if "lowPrice" in part:  # Of a range nobody knows which end is the one that is sought.
        ends = dict.fromkeys(str(e) for e in (part["lowPrice"], part.get("highPrice")) if e)
        return [(end, currency) for end in ends]
    specs = (
        s
        for s in _as_list(part.get("priceSpecification"))
        if isinstance(s, dict)
        and not s.get("validForMemberTier")
        and not NOT_ASKED.match(str(s.get("priceType") or "").rsplit("/", 1)[-1])
    )
    spec = next(specs, {})
    return [(spec.get("price"), currency or spec.get("priceCurrency"))]


def _ended(offer: dict, now: datetime) -> bool:
    said = str(offer.get("availabilityEnds") or "").strip()
    try:
        if len(said) == 10:
            end = datetime.combine(date.fromisoformat(said), time.max, UTC)
        else:
            end = datetime.fromisoformat(said)
    except ValueError:
        return False
    return (end if end.tzinfo else end.replace(tzinfo=UTC)) < now


def _microdata(tree: HTMLParser) -> Iterator[Found]:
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
        yield Found(listing)


def _meta(tree: HTMLParser) -> Iterator[Found]:
    def value(name: str) -> str | None:
        node = tree.css_first(f'meta[property="{name}"]')
        return node.attributes.get("content") if node else None

    listing = _listing(
        value("product:availability") or value("og:availability"),
        value("product:price:amount") or value("og:price:amount"),
        value("product:price:currency") or value("og:price:currency"),
    )
    if listing:
        yield Found(listing)


def _prestashop_product(tree: HTMLParser) -> Iterator[Found]:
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
        yield Found(listing)


def _prestashop(tree: HTMLParser) -> Iterator[Found]:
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
        yield Found(listing)


# The title of a list of other products, and not a sentence that has the word in it.
OTHER_PRODUCTS = re.compile(
    r"^(related|correlat|liknande|relaterade)|also like|potrebbe"
    r"|(products?|items?|prodotti|articoli|produkter) (related|correlat|liknande|relaterade)",
    re.IGNORECASE,
)
TITLE = 60  # letters. What is longer is text
AFTER_WORD = r"\s*($|[-–—|!.,(/•])"  # "Sold out - notify me", but not "Sold out items"


def cart_is_closed(html: str) -> bool:
    """Whether the product's own cart button is switched off and says "Sold out". A hidden mark for
    a sold out product is on many pages of Shopify's shops, also on those that sell."""
    buttons = HTMLParser(html).css('form[action*="/cart/add"] button')
    told = [b for b in buttons if b.attributes.get("name") == "add"]
    return bool(told) and all(
        "disabled" in b.attributes and _flat(b.text(separator=" ")).startswith("sold out")
        for b in told
    )


def says_sold_out(html: str, words: list[str]) -> bool:
    """Whether a button or a label begins with one of the words, above the list of others."""
    wanted = re.compile(rf"({'|'.join(map(re.escape, words))}){AFTER_WORD}", re.IGNORECASE)
    for line in read_lines(html):
        if len(line) > TITLE:
            continue
        if OTHER_PRODUCTS.search(line) and not line.endswith("."):
            return False
        if wanted.match(line):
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


SAME_PAGE = 0.3  # the least that has to be left of what a page said before
BLOCKED = re.compile(
    r"captcha|maintenance|just a moment|are (you )?(a )?human|access denied|unusual traffic"
    r"|メンテナンス|維護",
    re.IGNORECASE,
)
SHORT_PAGE = 12  # lines


def is_blocked(lines: Collection[str]) -> bool:
    """A test that the reader is a person, or a note that the site is closed for a while."""
    return len(lines) < SHORT_PAGE and any(BLOCKED.search(line) for line in lines)


def is_other_page(lines: Collection[str], before: Collection[str]) -> bool:
    """Whether a site answered with something else than its page: closed for repair, or a test
    that the reader is a person. Both come with the status of a good answer."""
    if before:
        return len({*lines} & {*before}) < SAME_PAGE * len({*before})
    return is_blocked(lines)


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
