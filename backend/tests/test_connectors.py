import json
from html import escape

import pytest

from ntintel.connectors import (
    Listing,
    Unreadable,
    read_codes,
    read_game_links,
    read_lines,
    read_listing,
    read_newest_products,
    read_product_links,
    read_sitemap_products,
    says_sold_out,
)


def page(*blocks: object, extra: str = "") -> str:
    scripts = "".join(
        f'<script type="application/ld+json">{json.dumps(block)}</script>' for block in blocks
    )
    return f"<html><head>{scripts}</head><body>{extra}</body></html>"


def product(**offer: object) -> dict:
    return {"@type": "Product", "name": "Box", "offers": {"@type": "Offer", **offer}}


def test_a_box_and_its_case_on_one_page_are_told_apart_by_price():
    def variant(price, state):
        return {"@type": "Offer", "price": price, "priceCurrency": "SGD", "availability": state}

    both = {"@type": "Product", "offers": [variant(180, "OutOfStock"), variant(2160, "InStock")]}
    html = page(both)
    assert read_listing(html, released=False, shared="case") == Listing("preorder", 216000, "SGD")
    assert read_listing(html, released=False, shared="single") == Listing("sold_out", 18000, "SGD")
    alone = page({"@type": "Product", "offers": [variant(180, "InStock")]})
    assert read_listing(alone, released=False, shared="single").price_minor == 18000
    with pytest.raises(Unreadable):
        read_listing(alone, released=False, shared="case")


@pytest.mark.parametrize("word", ["available for order", "https://schema.org/BackOrder"])
def test_an_order_that_is_sent_later_is_a_pre_order(word):
    html = f"""<meta property="product:availability" content="{word}">
    <meta property="og:price:amount" content="140.00">
    <meta property="og:price:currency" content="EUR">"""
    assert read_listing(html, released=False) == Listing("preorder", 14000, "EUR")


def test_reads_price_and_availability():
    html = page(
        product(price="140.00", priceCurrency="EUR", availability="http://schema.org/PreOrder")
    )
    assert read_listing(html, released=False) == Listing("preorder", 14000, "EUR")


def test_in_stock_before_release_is_a_preorder():
    html = page(product(price=120, priceCurrency="EUR", availability="https://schema.org/InStock"))
    assert read_listing(html, released=False).state == "preorder"
    assert read_listing(html, released=True).state == "in_stock"


def test_several_prices_without_a_name_are_no_price():
    offers = [
        {"price": "360", "priceCurrency": "EUR", "availability": "schema.org/InStock"},
        {"price": "480", "priceCurrency": "EUR", "availability": "schema.org/InStock"},
        {"price": "100", "priceCurrency": "EUR", "availability": "schema.org/OutOfStock"},
    ]
    html = page({"@graph": [{"@type": "WebSite"}, {"@type": "Product", "offers": offers}]})
    assert read_listing(html, released=False) == Listing("unknown", None, None)
    # The price that the watched goods had tells them from the others.
    known = Listing("preorder", 48000, "EUR")
    assert read_listing(html, released=False, known=known) == known


def test_reads_product_groups_and_nested_price():
    spec = [{"price": "3850", "priceCurrency": "JPY"}]
    variant = product(availability="https://schema.org/SoldOut", priceSpecification=spec)
    html = page({"@type": "ProductGroup", "hasVariant": [variant]})
    assert read_listing(html, released=False) == Listing("sold_out", 3850, "JPY")


def test_ignores_other_products_shown_on_the_page():
    related = {"@type": "ItemList", "itemListElement": [product(price="5", priceCurrency="EUR")]}
    with pytest.raises(Unreadable):
        read_listing(page(related), released=False)


@pytest.mark.parametrize("price", ["0", "0.00", "", None, "call us", "1.679,88", "NaN", "-5"])
def test_an_unclear_price_is_not_a_price(price):
    html = page(product(price=price, priceCurrency="EUR", availability="schema.org/PreOrder"))
    assert read_listing(html, released=False) == Listing("preorder", None, None)


def test_a_prestashop_page_without_such_data_is_read_from_its_cart_button():
    told = '<script type="application/sender+json">{"price": "552", "currency": "PLN"}</script>'
    button = '<div class="product-add-to-cart"><button data-button-action="add-to-cart" {}></div>'
    shut, open_ = button.format("disabled"), button.format("")
    assert read_listing(f"<main>{shut}{told}</main>", True) == Listing("sold_out", 55200, "PLN")
    assert read_listing(f"<main>{open_}{told}</main>", False) == Listing("preorder", 55200, "PLN")
    assert read_listing(f"<main>{open_}</main>", True) == Listing("in_stock", None, None)
    with pytest.raises(Unreadable):  # which of them is the page's own is not known
        read_listing(f"<main>{open_}{open_}</main>", True)


@pytest.mark.parametrize(
    ("taken", "availability", "state"),
    [
        ("0", "unavailable", "sold_out"),
        ("0", "available", "sold_out"),  # it has some, and its orders are closed
        ("1", "unavailable", "sold_out"),
        ("1", "available", "preorder"),
        ("1", "last_remaining_items", "preorder"),
    ],
)
def test_a_prestashop_page_is_read_from_the_product_it_gives_its_own_script(
    taken, availability, state
):
    product = {"available_for_order": taken, "availability": availability, "price_amount": 149.9}
    html = (
        '<head><meta property="product:price:amount" content="149.9">'
        '<meta property="product:price:currency" content="EUR"></head>'
        f'<div id="product-details" data-product="{escape(json.dumps(product))}"></div>'
        # A real page of a sold out product still told search engines this.
        '<div itemprop="offers"><link itemprop="availability" href="https://schema.org/InStock">'
        '<meta itemprop="price" content="149.9"></div>'
    )
    assert read_listing(html, released=False) == Listing(state, 14990, "EUR")


def test_a_place_that_states_the_availability_goes_first():
    def told(**offer):
        data = {"@type": "Product", "offers": {"@type": "Offer", "priceCurrency": "USD"} | offer}
        return f'<script type="application/ld+json">{json.dumps(data)}</script>'

    price_only = told(price="1437.12")
    both = price_only + told(price="1,437.12", availability="https://schema.org/OutOfStock")
    assert read_listing(both, released=False) == Listing("sold_out", 143712, "USD")
    assert read_listing(price_only, released=False) == Listing("unknown", 143712, "USD")


def test_falls_back_to_microdata_then_meta_tags():
    micro = (
        '<div itemprop="offers"><link itemprop="availability" href="https://schema.org/InStock">'
        '<span itemprop="price" content="120"></span>'
        '<meta itemprop="priceCurrency" content="EUR"></div>'
    )
    assert read_listing(page(extra=micro), released=True) == Listing("in_stock", 12000, "EUR")
    meta = (
        '<meta property="product:price:amount" content="99.5">'
        '<meta property="product:price:currency" content="EUR">'
    )
    assert read_listing(f"<head>{meta}</head>", released=True) == Listing("unknown", 9950, "EUR")


def test_broken_structured_data_is_reported():
    with pytest.raises(Unreadable):
        read_listing('<script type="application/ld+json">{oops</script>', released=False)


def test_reads_visible_lines_once_without_menus():
    html = (
        "<body><nav>Menu item</nav><main><h1>Starter  Deck</h1><p>25 June 2027</p>"
        "<p>25 June 2027</p><script>var hidden</script></main><footer>Copyright</footer></body>"
    )
    assert read_lines(html) == ["Starter Deck", "25 June 2027"]


def test_reads_product_links_of_both_shop_systems():
    html = """
      <a href="/collections/naruto-card-game">x</a> <a href="/pages/naruto-card-game">x</a>
      <a href="/en/products/naruto-card-game-case?variant=1#top">x</a>
      <a href="https://shop.example/82-naruto-card-game">x</a>
      <a href="https://shop.example/en/748-naruto-tcg">x</a>
      <a href="https://shop.example/cajas/53-naruto-card-game-nt01.html">x</a>
      <a href="https://elsewhere.example/products/naruto-card-game-case">x</a>
      <a href="/products/naruto-kayou-tcg-box">x</a>"""
    assert read_product_links(html, "https://shop.example/en/list") == {
        "naruto-card-game-case": "https://shop.example/en/products/naruto-card-game-case",
        "53-naruto-card-game-nt01": "https://shop.example/cajas/53-naruto-card-game-nt01.html",
    }


def test_an_empty_category_is_fine_but_a_changed_page_is_not():
    other = '<a href="/products/naruto-kayou-box">x</a>'
    assert read_product_links(other, "https://shop.example/") == {}
    with pytest.raises(Unreadable):
        read_product_links("<p>new design</p>", "https://shop.example/")


def test_reads_codes():
    assert read_codes("nt01 and ST-02, NT-01, 2027 US-99") == ["NT-01", "ST-02"]
    assert read_codes("【EX-01】 [NT-02] [PG13]") == ["NT-02"]
    assert read_codes("【EX-01】 [NT-02]", official=True) == ["NT-02", "EX-01"]


def test_the_page_itself_may_say_that_nothing_can_be_ordered():
    page = "<main><h1>Box</h1><p>{}</p><h2>Related products</h2><p>Out of stock</p></main>"
    assert says_sold_out(page.format("Out of stock"), ["out of stock"])
    assert not says_sold_out(page.format("Pre-order"), ["Out of stock"])


def sitemap(*addresses: str) -> str:
    return "".join(f"<url><loc>{a}</loc></url>" for a in addresses)


def test_a_shops_sitemap_leads_to_its_newest_products():
    base = "https://shop.example/sitemap.xml"
    newest = "https://shop.example/sitemap_products_10.xml?from=5&amp;to=9"
    index = sitemap(
        "https://shop.example/sitemap_products_9.xml?from=1&amp;to=4",
        newest,
        "https://elsewhere.example/sitemap_products_11.xml",
        "https://shop.example/sitemap_pages_12.xml",
    )
    assert read_newest_products(index, base) == newest.replace("&amp;", "&")
    with pytest.raises(Unreadable):
        read_newest_products("<html></html>", base)
    box = "https://shop.example/products/naruto-card-game-nt-01-booster-box"
    listed = sitemap(box, "https://shop.example/products/pikachu")
    assert read_sitemap_products(listed, base) == {box.rsplit("/", 1)[-1]: box}


def test_a_woocommerce_shops_sitemap_is_read_too():
    base = "https://shop.example/sitemap.xml"
    lists = [f"https://shop.example/{n}" for n in ("product-sitemap.xml", "product-sitemap7.xml")]
    others = (
        "https://shop.example/product_cat-sitemap.xml",
        "https://shop.example/post-sitemap9.xml",
    )
    assert read_newest_products(sitemap(*lists, *others), base) == lists[1]
    assert read_newest_products(sitemap(lists[0], *others), base) == lists[0]
    box = "https://shop.example/product/naruto-card-game-nt-01-booster-box/"
    assert read_sitemap_products(sitemap(box), base) == {"naruto-card-game-nt-01-booster-box": box}


def test_a_shops_menu_and_lists_show_where_the_game_appears():
    html = """
      <a href="http://shop.example/detail.asp?itemid=nar01">Naruto Card Game: NT-01 Booster Case</a>
      <a href="/trading-card-games/naruto.html"><img></a>
      <a href="/Naruto-Card-Game-Booster-Box-Preorder/BAN123-BOX">x</a>
      <a href="/board-games/naruto-ninja-arena">Naruto: Ninja Arena</a>
      <a href="/products/naruto-kayou-tcg-box">Naruto Kayou TCG</a>
      <a href="/search?q=naruto+card+game">Naruto Card Game</a>
      <a href="https://elsewhere.example/naruto-card-game">Naruto Card Game</a>"""
    assert read_game_links(html, "https://shop.example/new") == {
        "https://shop.example/detail.asp?itemid=nar01": "Naruto Card Game: NT-01 Booster Case",
        "https://shop.example/trading-card-games/naruto.html": "trading card games naruto",
        "https://shop.example/Naruto-Card-Game-Booster-Box-Preorder/BAN123-BOX": (
            "Naruto Card Game Booster Box Preorder BAN123 BOX"
        ),
    }
    assert read_game_links('<a href="/pikachu">x</a>', "https://shop.example/") == {}
    with pytest.raises(Unreadable):
        read_game_links("<p>Just a moment</p>", "https://shop.example/")
