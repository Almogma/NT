import json

import pytest

from ntintel.connectors import Listing, Unreadable, read_lines, read_listing


def page(*blocks: object, extra: str = "") -> str:
    scripts = "".join(
        f'<script type="application/ld+json">{json.dumps(block)}</script>' for block in blocks
    )
    return f"<html><head>{scripts}</head><body>{extra}</body></html>"


def product(**offer: object) -> dict:
    return {"@type": "Product", "name": "Box", "offers": {"@type": "Offer", **offer}}


def test_reads_price_and_availability():
    html = page(
        product(price="140.00", priceCurrency="EUR", availability="http://schema.org/PreOrder")
    )
    assert read_listing(html, released=False) == Listing("preorder", 14000, "EUR")


def test_in_stock_before_release_is_a_preorder():
    html = page(product(price=120, priceCurrency="EUR", availability="https://schema.org/InStock"))
    assert read_listing(html, released=False).state == "preorder"
    assert read_listing(html, released=True).state == "in_stock"


def test_picks_the_cheapest_variant_that_can_be_ordered():
    offers = [
        {"price": "360", "priceCurrency": "EUR", "availability": "schema.org/InStock"},
        {"price": "480", "priceCurrency": "EUR", "availability": "schema.org/InStock"},
        {"price": "100", "priceCurrency": "EUR", "availability": "schema.org/OutOfStock"},
    ]
    html = page({"@graph": [{"@type": "WebSite"}, {"@type": "Product", "offers": offers}]})
    assert read_listing(html, released=False).price_minor == 36000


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
