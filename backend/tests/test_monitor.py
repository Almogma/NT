import json

import pytest
from fastapi.testclient import TestClient
from pinned import pinned
from sqlalchemy import text

from ntintel.api import app, get_engine
from ntintel.connectors import Listing
from ntintel.dataset import read_dataset
from ntintel.fetch import FetchError
from ntintel.monitor import describe_change, run_due, sync_sources

NEWS = "https://www.naruto-cardgame.com/en/news/article-list.php"


def shop_page(price: str, availability: str) -> str:
    offer = {"price": price, "priceCurrency": "EUR", "availability": availability}
    return (
        '<script type="application/ld+json">'
        + json.dumps({"@type": "Product", "offers": offer})
        + "</script>"
    )


class Pages:
    """Stands in for the fetcher. Unlisted addresses fail like an unreachable site."""

    def __init__(self, pages: dict[str, str]) -> None:
        self.pages = pages

    def get(self, url: str) -> str:
        if url in self.pages:
            return self.pages[url]
        raise FetchError("the site answered 503", 503)


@pytest.fixture
def site(engine):
    """A loaded database, emptied afterwards, and a way to run every check at once."""
    data = pinned(read_dataset())
    with engine.begin() as db:
        sync_sources(db, data)

    def check(pages: dict[str, str]) -> None:
        with engine.begin() as db:
            db.execute(text("UPDATE source SET next_run_at = now() WHERE enabled"))
        run_due(engine, Pages(pages))

    yield check
    with engine.begin() as db:
        db.execute(text("TRUNCATE source, product, supplier, opportunity CASCADE"))


@pytest.fixture
def client(engine):
    app.dependency_overrides[get_engine] = lambda: engine
    yield TestClient(app, base_url="http://localhost")
    app.dependency_overrides.clear()


def shop(supplier: str) -> str:
    return next(
        str(w.url) for w in read_dataset().watch if w.offer and w.offer.supplier == supplier
    )


def test_a_shop_going_out_of_stock_and_back(site, client):
    url = shop("nosolomerch")
    site({url: shop_page("140", "schema.org/PreOrder")})
    assert client.get("/api/feed").json() == []  # same as the dataset: no news

    site({url: shop_page("140", "schema.org/OutOfStock")})
    site({url: shop_page("150", "schema.org/PreOrder")})
    site({url: shop_page("150", "schema.org/PreOrder")})
    site({url: shop_page("145.50", "schema.org/PreOrder")})

    items = client.get("/api/feed").json()
    assert [(i["kind"], i["title"]) for i in items] == [
        (
            "price_change",
            "NT-01 booster box at NoSoloMerch: price down from EUR 150.00 to EUR 145.50",
        ),
        ("preorder_open", "NT-01 booster box at NoSoloMerch: orders are open, EUR 150.00"),
        ("other", "NT-01 booster box at NoSoloMerch: sold out"),
    ]
    assert {(i["url"], i["status"], i["language"]) for i in items} == {(url, "unverified", "en")}

    offer = next(o for o in client.get("/api/offers").json() if o["supplier"] == "nosolomerch")
    assert (offer["state"], offer["price_minor"], offer["currency"]) == ("preorder", 14550, "EUR")


def test_out_of_stock_before_orders_open_is_not_sold_out(site, client):
    url = shop("gameology")  # listed in the dataset as announced
    site({url: shop_page("280", "schema.org/OutOfStock")})
    offer = next(o for o in client.get("/api/offers").json() if o["supplier"] == "gameology")
    assert offer["state"] == "announced"
    site({url: shop_page("280", "schema.org/InStock")})
    [item] = client.get("/api/feed").json()
    assert item["title"].endswith("orders are open, EUR 280.00")


def test_a_misleading_stock_status_is_left_out(site, client):
    site({shop("turol"): shop_page("125", "schema.org/InStock")})
    offer = next(o for o in client.get("/api/offers").json() if o["supplier"] == "turol")
    assert (offer["state"], offer["price_minor"]) == ("unknown", 12500)


def test_new_lines_on_an_official_page_become_verified_news(site, client):
    site({NEWS: "<main><p>First article</p></main>"})
    assert client.get("/api/feed").json() == []
    site({NEWS: "<main><p>NT-02 announced</p><p>First article</p></main>"})
    site({NEWS: "<main><p>NT-02 announced</p><p>First article</p></main>"})
    [item] = client.get("/api/feed").json()
    assert (item["summary"], item["status"], item["url"]) == ("NT-02 announced", "verified", NEWS)


def test_failures_are_reported_and_slow_the_checks_down(site, client, engine):
    site({})
    site({NEWS: "<main><p>First article</p></main>", shop("turol"): "<p>nothing here</p>"})
    status = client.get("/api/status").json()
    by_url = {s["url"]: s for s in status["sources"]}
    assert status["worker"] == "running"
    assert by_url[NEWS]["health"] == "ok"
    assert "structured data" in by_url[shop("turol")]["last_error"]
    assert by_url[shop("gameology")]["last_error"] == "the site answered 503"
    with engine.connect() as db:
        wait = db.scalar(
            text("SELECT next_run_at - now() > poll_interval * 3 FROM source WHERE base_url = :u"),
            {"u": shop("gameology")},
        )
    assert wait


def test_only_reviewed_pages_are_watched(site, client):
    data = read_dataset()
    watched = {s["watch"] for s in client.get("/api/status").json()["sources"]}
    # The scheduled job reads these.
    scheduled = (
        "product_sitemap",
        "stock_list",
        "shop_page",
        "news_feed",
        "shipping_countries",
        "shipping_page",
    )
    here = [w for w in data.watch if w.allowed and w.connector not in scheduled]
    # A box and its case on one page are one source.
    first = {str(w.url): w.id for w in reversed(here)}
    assert watched == set(first.values())


def test_a_page_removed_from_the_list_is_switched_off(site, client, engine):
    data = read_dataset()
    fewer = data.model_copy(update={"watch": [w for w in data.watch if w.id != "bandai-news"]})
    with engine.begin() as db:
        sync_sources(db, fewer)
    watched = {s["watch"] for s in client.get("/api/status").json()["sources"]}
    assert "bandai-news" not in watched


def test_a_stopped_worker_is_noticed(site, client, engine):
    with engine.begin() as db:
        db.execute(text("UPDATE source SET next_run_at = now() - interval '1 hour' WHERE enabled"))
    assert client.get("/api/status").json()["worker"] == "stopped"


def test_refuses_other_host_names(client):
    assert client.get("/api/feed", headers={"host": "evil.example"}).status_code == 400


@pytest.mark.parametrize(
    ("before", "now", "kind"),
    [
        (Listing("sold_out", None, None), Listing("in_stock", 100, "EUR"), "restock"),
        (Listing("sold_out", None, None), Listing("preorder", 100, "EUR"), "preorder_open"),
        (Listing("preorder", 100, "EUR"), Listing("in_stock", 100, "EUR"), None),
        (Listing("announced", None, None), Listing("preorder", 100, "EUR"), "preorder_open"),
        (Listing("unknown", 100, "EUR"), Listing("preorder", 100, "EUR"), None),
        (Listing("preorder", 100, "EUR"), Listing("preorder", 120, "USD"), None),
        (Listing("preorder", None, None), Listing("preorder", 100, "EUR"), None),
        (Listing("sold_out", 100, "EUR"), Listing("sold_out", 90, "EUR"), "price_change"),
    ],
)
def test_what_counts_as_news(before, now, kind):
    change = describe_change(before, now)
    assert (change and change.kind) == kind
