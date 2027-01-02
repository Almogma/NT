import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from pinned import pinned

from ntintel.alerts import Settings
from ntintel.cloud import (
    AGAIN_FIRST,
    ASKED_AGAIN,
    ISRAEL,
    SITEMAPS,
    Live,
    Pass,
    State,
    _from_event,
    load,
    notify,
    store,
)
from ntintel.dataset import read_dataset
from ntintel.fetch import FetchError

SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
START = datetime(2026, 12, 24, 10, 0, tzinfo=UTC)
NEWS = "bandai-news"


def shop_page(price: str, availability: str) -> str:
    offer = {"price": price, "priceCurrency": "EUR", "availability": availability}
    product = json.dumps({"@type": "Product", "offers": offer})
    return f'<script type="application/ld+json">{product}</script>'


class Site:
    """Passes in a row over the pages given. Any other page is unreachable."""

    def __init__(self) -> None:
        full = pinned(read_dataset())
        # The research may have noted a check of an event or a post, which must go with it.
        checks = [c for c in full.checks if c.topic != "event" and not c.ref.startswith("post:")]
        self.data = full.model_copy(update={"events": [], "posts": [], "checks": checks})
        self.urls = {w.id: str(w.url) for w in full.watch}
        self.live: Live | None = None
        self.state = State()
        self.now = START
        self.rates: dict[str, float] = {}

    def check(self, pages: dict[str, str], hours: float = 200) -> Pass:
        wanted = {self.urls[name]: page for name, page in pages.items()}

        class Pages:
            asked: list[str] = []

            def get(self, url: str) -> str:
                self.asked.append(url)
                if url in wanted:
                    return wanted[url]
                raise FetchError("the site answered 503", 503)

        run = Pass(self.data, self.live, self.state, Pages(), self.now, lambda: self.rates)
        run.asked = Pages.asked
        run.run()
        self.live, self.state, self.last = run.live, run.state, run
        self.now += timedelta(hours=hours)
        return run


@pytest.fixture
def site() -> Site:
    return Site()


def news(run: Pass) -> list[tuple[str, str]]:
    """What was found, without the reports about the pages a test left out."""
    return [(i.kind, i.title.en) for i in run.found if i.kind != "source_problem"]


def test_a_box_and_its_case_on_one_page_are_read_together(site):
    offers = [
        {"price": p, "priceCurrency": "SGD", "availability": "PreOrder"} for p in ("180", "2160")
    ]
    product = json.dumps({"@type": "Product", "offers": offers})
    page = f'<script type="application/ld+json">{product}</script>'
    site.check({"shop-brints": page}, hours=1)
    # Only the case is due, for example because it was refused in a pass of its own.
    site.state.sources["shop-brints"].next_run_at = site.now + timedelta(hours=1)
    site.state.sources["shop-brints-nt-01-case"].next_run_at = site.now
    run = site.check({"shop-brints": page})
    assert run.asked.count(site.urls["shop-brints"]) == 1
    ids = ("shop-brints", "shop-brints-nt-01-case")
    assert {site.state.sources[i].last_checked_at for i in ids} == {run.now}
    read = {o.unit: o.price_minor for o in run.live.offers if o.supplier == "brints"}
    assert read == {"booster_box": 18000, "booster_case": 216000}


def test_a_listing_through_its_changes(site):
    def pass_with(price, availability):
        return site.check({"shop-nosolomerch": shop_page(price, availability)})

    assert news(pass_with("140", "PreOrder")) == []  # as in the dataset
    sold = pass_with("140", "OutOfStock")
    back = pass_with("150", "PreOrder")
    assert news(pass_with("150", "PreOrder")) == []
    down = pass_with("145.50", "PreOrder")
    label = "NT-01 booster box at NoSoloMerch"
    assert news(sold)[0] == ("sold_out", f"{label}: sold out")
    assert news(back)[0] == ("preorder_open", f"{label}: orders are open, EUR 150.00")
    assert news(down)[0] == ("price_down", f"{label}: price down from EUR 150.00 to EUR 145.50")

    [item] = [i for i in down.found if i.kind == "price_down"]
    assert (item.price_minor, item.previous_price_minor, item.currency) == (14550, 15000, "EUR")
    assert (item.country, item.language, item.status) == ("ES", "en", "unverified")
    assert "המחיר ירד" in item.title.he
    [history] = [h for h in site.live.history if h.supplier == "nosolomerch"]
    assert [p.price_minor for p in history.points] == [14000, 14000, 15000, 14550]
    [offer] = site.live.offers
    assert (offer.state, offer.price_minor, offer.checked_at) == ("preorder", 14550, down.now)
    assert ("price_differs", "nosolomerch/nt-01-en/booster_box") in [
        (p.kind, p.record) for p in site.live.problems
    ]


def test_a_page_that_starts_to_say_it_can_be_ordered_is_news(site):
    [offer] = [o for o in site.data.offers if o.supplier == "nosolomerch"]
    never = offer.model_copy(update={"state": "unknown"})
    site.data.offers[site.data.offers.index(offer)] = never
    assert news(site.check({"shop-nosolomerch": shop_page("140", "")})) == []
    [(kind, title)] = news(site.check({"shop-nosolomerch": shop_page("140", "PreOrder")}))
    assert kind == "preorder_open" and title.endswith("orders are open, EUR 140.00")


def test_the_words_alone_are_a_reading_before_orders_open(site):
    name = "shop-tcg-royal-si"
    [watch] = [w for w in site.data.watch if w.id == name]
    told = {"allowed": True, "status_reliable": True, "sold_out_words": ["Coming soon"]}
    site.data = site.data.model_copy(update={"watch": [watch.model_copy(update=told)]})
    assert news(site.check({name: "<main><p>Coming soon</p></main>"})) == []
    assert site.state.sources[name].last_checked_at
    page = shop_page("129.99", "InStock") + "<main><p>Order it now</p></main>"
    [(kind, _)] = news(site.check({name: page}))
    assert kind == "preorder_open"


def test_a_sold_out_page_without_data_is_read_by_its_own_button(site):
    name = "shop-punkouter-games"
    [offer] = [o for o in site.data.offers if o.supplier == "punkouter-games"]
    at = site.data.offers.index(offer)
    site.data.offers[at] = offer.model_copy(update={"state": "sold_out"})
    button = '<form action="/cart/add"><button name="add" {}>{}</button></form>'
    page = "<main><p>NT-01 box</p><span hidden>Sold out</span>" + button + "</main>"
    for off, says in (("", "Add to cart"), ("", "Sold out"), ("disabled", "Add to cart")):
        site.check({name: page.format(off, says)})
        assert site.state.sources[name].last_checked_at is None
    run = site.check({name: page.format("disabled", "Sold out")})
    assert news(run) == [] and site.state.sources[name].last_checked_at
    site.check({name: shop_page("179.99", "InStock")})  # Another currency is read twice.
    run = site.check({name: shop_page("179.99", "InStock")})
    assert "preorder_open" in [kind for kind, _ in news(run)]

    # It is open now, which takes the page's data to end. A button alone does not.
    site.check({name: page.format("disabled", "Sold out")})
    assert site.state.sources[name].last_error


def test_a_first_reading_does_not_reopen_what_a_reader_saw_closed(site):
    page = {"shop-punkouter-games": shop_page("179.99", "InStock")}
    [offer] = [o for o in site.data.offers if o.supplier == "punkouter-games"]
    site.data.offers[site.data.offers.index(offer)] = offer.model_copy(update={"state": "sold_out"})
    run = site.check(page)
    assert news(run) == [] and run.live.offers == []
    [source] = [s for s in run.live.sources if s.watch == "shop-punkouter-games"]
    assert source.health == "failing" and "the page said it cannot" in source.last_error

    # Read as sold out once, an opening is believed.
    assert news(site.check({"shop-punkouter-games": shop_page("179.99", "OutOfStock")})) == []
    title = "NT-01 booster box at PunkOuter Games: orders are open, EUR 179.99"
    assert ("preorder_open", title) in news(site.check(page))


def test_shops_are_read_a_few_at_a_time_and_left_alone_when_busy(site):
    class Busy:
        asked: list[str] = []

        def get(self, url: str) -> str:
            self.asked.append(url)
            raise FetchError("the site answered 429", 429)

    def counted(watch) -> bool:  # sitemaps have a limit of their own, and come last
        return watch.kind == "retailer" and watch.connector != "product_sitemap"

    shops = {str(w.url) for w in site.data.watch if counted(w)}
    first = Pass(site.data, None, State(), Busy(), START, shop_pages=2)
    first.run()
    assert sum(url in shops for url in Busy.asked) == 2
    read = [w for w in first.read if counted(w)]
    for watch in read:
        source = first.state.sources[watch.id]
        usual = 2 * timedelta(minutes=first.minutes(watch))
        assert source.next_run_at - START == (timedelta(hours=2) if watch.supplier else usual)

    # The next pass takes others, and stops asking Shopify's shops after three such answers.
    Busy.asked.clear()
    second = Pass(site.data, first.live, first.state, Busy(), START + timedelta(minutes=30))
    second.run()
    shopify = {url for url in shops if "/products/" in url or "/policies/" in url}
    shopify |= {url for url in shops if "/pages/" in url or url.endswith("/meta.json")}
    assert sum(url in shopify for url in Busy.asked) == 3
    assert any(url in shops - shopify for url in Busy.asked)
    assert not {w.id for w in read} & {w.id for w in second.read if counted(w)}
    assert second.told_to_slow_down()

    # Then the next game stops at the first refusal.
    Busy.asked.clear()
    Pass(site.data, None, State(), Busy(), START, patience=1).run()
    assert sum(url in shopify for url in Busy.asked) == 1

    # The two that were refused the longest ago start, and the others come after what was not.
    Busy.asked.clear()
    late = Pass(site.data, first.live, first.state, Busy(), START + timedelta(days=1))
    due = [w for w in late._due() if counted(w)]
    order = [*dict.fromkeys(w.url for w in due)]
    refused = {w.url for w in due if late.state.sources[w.id].last_status == 429}
    assert len(refused) > AGAIN_FIRST and set(order[:AGAIN_FIRST]) <= refused
    assert set(order[-len(refused) + AGAIN_FIRST :]) == refused - set(order[:AGAIN_FIRST])


def test_official_news_is_announced_but_its_text_is_never_published(site):
    page = "<main><p>First article [NT-01]</p>{}</main>"
    assert news(site.check({NEWS: page.format("")})) == []
    link = '<a href="/en/products/boosters/nt02.php">BOOSTER PACK Secret Subtitle [NT-02]</a>'
    run = site.check({NEWS: page.format(link)})
    [item] = [i for i in run.found if i.source == NEWS]
    assert (item.kind, item.priority, item.codes) == ("new_product", 1, ["NT-02"])
    assert item.url == "https://www.naruto-cardgame.com/en/products/boosters/nt02.php"
    assert "Secret Subtitle" in run.quotes[item.id]
    published = run.live.model_dump_json() + run.state.model_dump_json()
    assert "Secret Subtitle" not in published and "First article" not in published

    assert news(site.check({NEWS: page.format("")})) == []  # a line leaving is not news
    assert news(site.check({NEWS: page.format(link)})) == []  # nor is one coming back


def test_a_new_product_in_a_shop(site):
    def pass_with(*slugs):
        links = "".join(f'<a href="/products/{slug}">x</a>' for slug in slugs)
        return site.check({"list-universe-tcg": links})

    box = "naruto-card-game-booster-box"
    assert news(pass_with(box)) == []
    run = pass_with(box, "naruto-card-game-nt-02-case-12-boxes", "naruto-kayou-box", "pikachu")
    [item] = [i for i in run.found if i.kind == "new_listing"]
    assert (item.unit, item.priority, item.codes) == ("booster_case", 1, ["NT-02"])
    assert (item.supplier, item.country) == ("universe-tcg", "ES")
    assert item.url == "https://www.universetcg.com/products/naruto-card-game-nt-02-case-12-boxes"


def test_a_shop_that_starts_to_sell_the_game_is_told_from_its_sitemap(site):
    home = "https://guubuu.com"
    site.urls["newest"] = f"{home}/sitemap_products_2.xml?from=1&to=2"
    index = "".join(f"<loc>{home}/sitemap_products_{n}.xml?from=1&amp;to=2</loc>" for n in (1, 2))

    def pass_with(*slugs):
        listed = "".join(f"<loc>{home}/products/{slug}</loc>" for slug in slugs)
        return site.check({"new-at-guubuu-hobby": index, "newest": listed}, hours=3)

    # Of what is there already, only what names a product of this game is told.
    old = ("naruto-tcg-booster-box", "naruto-card-game-st-01-starter-deck")
    [item] = [i for i in pass_with(*old).found if i.kind == "new_listing"]
    assert (item.supplier, item.product, item.unit) == ("guubuu-hobby", "st-01-en", "starter_deck")
    # Four sitemaps are read in one pass, so this one is due again after the others.
    found = [i for _ in range(6) for i in pass_with(*old, "naruto-card-game-nt-01").found]
    [item] = [i for i in found if i.kind == "new_listing"]
    assert item.url == f"{home}/products/naruto-card-game-nt-01"


def test_a_refused_page_is_asked_again_however_many_others_are_due(site):
    state = State()
    every = Pass(site.data, None, state, None, START)
    every._due()
    pages = [
        w for w in every.watched if w.connector == "product_page" and "/products/" in w.url.path
    ]
    refused = {}
    for n, watch in enumerate({w.url: w for w in pages}.values()):
        if len(refused) == ASKED_AGAIN + 2:
            break
        refused[watch.id] = watch
        for same in every._on_page(watch):  # they are always asked for together
            source = state.sources[same.id]
            source.last_status = 429
            source.last_attempt_at = START - timedelta(days=9, hours=-n)
            source.next_run_at = START - timedelta(days=8)
    due = Pass(site.data, None, state, None, START, shop_pages=6)._due()
    waited = [w.url for w in refused.values()]  # the longest first
    order = [*dict.fromkeys(w.url for w in due)]
    again = [url for url in order if url in waited]
    assert set(again) == set(waited[:ASKED_AGAIN])
    assert order[:AGAIN_FIRST] == again[:AGAIN_FIRST] == waited[:AGAIN_FIRST]
    assert order.index(again[AGAIN_FIRST]) >= 6 + AGAIN_FIRST  # after the others


def test_urgent_pages_leave_turns_for_the_others(site):
    """More urgent pages than turns once kept all other pages unread for days."""
    due = Pass(site.data, None, State(), None, START)
    shops = [w for w in due._due() if w.kind == "retailer" and w.connector != "product_sitemap"]
    urgent, others = {w.id for w in shops[:9]}, {w.id for w in shops[9:]}
    state = State(pace=dict.fromkeys(urgent, 1 / 3))
    read = Pass(site.data, None, state, None, START, shop_pages=6)._due()
    read = [w.id for w in read if w.kind == "retailer" and w.connector != "product_sitemap"]
    assert len(urgent & {*read}) >= 4 and len(others & {*read}) >= 2
    # Turns that no other page needs stay with the urgent ones.
    state.pace |= dict.fromkeys(others, 1 / 3)
    assert len(Pass(site.data, None, state, None, START, shop_pages=6)._due()) >= 6


def test_sitemaps_come_last_and_a_few_at_a_time(site):
    run = site.check({}, hours=0.5)
    sitemaps = {str(w.url) for w in site.data.watch if w.connector == "product_sitemap"}
    first = run.asked[-SITEMAPS:]
    assert {*first} <= sitemaps and not sitemaps & {*run.asked[:-SITEMAPS]}
    second = [url for url in site.check({}).asked if url in sitemaps]
    assert len(second) == SITEMAPS and not {*first} & {*second}


def test_a_short_pass_reads_sitemaps_only_when_shopify_answers(site):
    site.check({}, hours=0.5)  # every page is known now, and every sitemap that was not read is due
    sitemaps = {str(w.url) for w in site.data.watch if w.connector == "product_sitemap"}
    site.state.quick = ["shop-punkouter-games"]

    def short(answer, refusal=429) -> list[str]:
        class Pages:
            asked: list[str] = []

            def get(self, url: str) -> str:
                self.asked.append(url)
                if "/products/" in url and answer:
                    return answer
                raise FetchError(f"the site answered {refusal}", refusal)

        state = site.state.model_copy(deep=True)
        for name in state.quick:
            state.sources[name].next_run_at = None
        Pass(site.data, site.live, state, Pages(), site.now, patience=1, quick=True).run()
        return Pages.asked

    assert not sitemaps & {*short(None)}
    page, *after = short(shop_page("179.99", "OutOfStock"))
    assert page == site.urls["shop-punkouter-games"]
    assert len(after) == 1 and after[0] in sitemaps  # the first refusal ends it

    # One has its place early, so it is read also when the time runs out before the others.
    offers = [w for w in site.data.watch if w.offer and w.id in site.state.sources]
    site.state.quick = [w.id for w in offers if "/products/" in str(w.url)]
    asked = short(shop_page("179.99", "OutOfStock"), refusal=503)
    assert [url in sitemaps for url in asked[:4]] == [False, False, True, False]


def test_a_shops_list_only_calls_for_the_pages_that_changed(site, caplog):
    """One request for many products. The mark is known to be missing at some sold out ones."""
    caplog.set_level("INFO", "ntintel")
    box, deck = "shop-universe-tcg", "shop-universe-tcg-st-01"
    home = "https://www.universetcg.com/products/"

    def shelf(*sold):
        marks = {name: "Sold Out" if name in sold else "Buy" for name in (box, deck)}
        cards = (f"<li><a href='{site.urls[n]}'>x</a><b>{m}</b></li>" for n, m in marks.items())
        hidden = "<script>var words = 'Sold out'</script><p>Sold out? Write to us</p>"
        return f"<ul>{''.join(cards)}</ul>{hidden}<a href='{home}other-game'>x</a>"

    def called():
        return {n for n in (box, deck) if site.state.sources[n].hinted}

    open_, sold = shop_page("180.00", "PreOrder"), shop_page("24.90", "OutOfStock")
    site.check({box: open_, deck: sold})
    # A list that agrees calls for nothing, and neither does a sold out product without a mark.
    site.check({box: open_, deck: sold, "list-universe-tcg": shelf()})
    assert called() == set()
    site.check({box: open_, deck: sold, "list-universe-tcg": shelf(deck)})
    assert called() == set()
    # Both changed: one was marked, and the other's mark went away. A short pass reads the list
    # where Shopify answers, and tells no news without the products' own pages.
    awaited = "shop-punkouter-games"

    def short(pages):
        class Pages:
            asked: list[str] = []

            def get(self, url: str) -> str:
                self.asked.append(url)
                if url in pages:
                    return pages[url]
                raise FetchError("the site answered 429", 429)

        site.now += timedelta(minutes=5)
        run = Pass(site.data, site.live, site.state, Pages(), site.now, patience=9, quick=True)
        run.run()
        site.live, site.state = run.live, run.state
        return Pages.asked, [i.kind for i in run.found if i.source in (box, deck)]

    site.state.quick = [awaited]
    changed = {site.urls["list-universe-tcg"]: shelf(box)}
    assert short(changed)[1] == [] and called() == set()  # Shopify refused, so no list was asked
    answered = changed | {site.urls[awaited]: shop_page("180.00", "OutOfStock")}
    asked, told = short(answered)
    assert site.urls["list-universe-tcg"] in asked and told == []
    assert called() == {box, deck}
    # The next one reads both, though nobody awaits them. A refusal keeps the call.
    asked, told = short(answered | {site.urls[box]: shop_page("180.00", "OutOfStock")})
    assert {site.urls[box], site.urls[deck]} <= {*asked}
    assert told == ["sold_out"] and called() == {deck}
    hints = [m for m in caplog.messages if m.startswith("hint: ")]
    assert [m for m in hints if "a list shows" not in m] == [
        f"hint: {box}: confirmed, preorder to sold_out"
    ]
    assert len(hints) == 3  # each call is told once, and the answered one


def test_a_page_a_list_called_for_waits_longer_while_it_fails(site):
    name = "shop-universe-tcg-st-01"
    site.check({name: shop_page("24.90", "OutOfStock")})
    source = site.state.sources[name]
    source.hinted, source.next_run_at = True, None

    class Gone:
        asked: list[str] = []

        def get(self, url: str) -> str:
            self.asked.append(url)
            raise FetchError("the site answered 404", 404)

    def asked() -> bool:
        Gone.asked.clear()
        run = Pass(site.data, site.live, site.state, Gone(), site.now)
        run.run()
        site.live, site.state = run.live, run.state
        site.now += timedelta(minutes=30)
        return site.urls[name] in Gone.asked

    assert asked() and not asked()
    assert site.state.sources[name].hinted


def test_a_stock_list_needs_its_words(site):
    watch = next(w for w in site.data.watch if w.id == "list-universe-tcg")
    fields = watch.model_dump() | {"connector": "stock_list"}
    assert type(watch)(**fields)
    for words in ([], [" "]):
        with pytest.raises(ValueError):
            type(watch)(**fields | {"sold_out_words": words})


def test_a_new_category_in_a_shops_menu(site):
    menu = '<a href="/trading-card-games/one-piece.html">One Piece</a>'
    assert news(site.check({"menu-miniature-market": menu})) == []
    menu += '<a href="/trading-card-games/naruto.html">Naruto</a>'
    [item] = [
        i for i in site.check({"menu-miniature-market": menu}).found if i.kind == "new_listing"
    ]
    assert item.supplier == "miniature-market"
    assert item.url == "https://www.miniaturemarket.com/trading-card-games/naruto.html"


def test_failures_slow_down_and_are_reported_once(site):
    kinds = []
    for _ in range(7):
        run = site.check({})
        kinds += [i.kind for i in run.found if i.source == NEWS]
    assert kinds == ["source_problem"]
    [health] = [s for s in site.live.sources if s.watch == NEWS]
    assert (health.health, health.failures, health.last_error) == (
        "failing",
        7,
        "the site answered 503",
    )
    assert health.next_run_at - run.now == timedelta(hours=24)


def test_pages_are_read_only_when_due_and_only_where_allowed(site):
    first = site.check({}, hours=0.4)
    allowed = {
        str(w.url)
        for w in site.data.watch
        if w.allowed and w.publish and w.connector != "product_sitemap"
    }
    assert set(first.asked[:-SITEMAPS]) == allowed  # the sitemaps take turns
    assert site.urls["shop-gameology"] not in allowed
    page = {NEWS: "<main><p>First article</p></main>"}
    site = Site()
    site.check(page, hours=0.4)  # 24 minutes: early, but close enough to its 30
    second = site.check(page)
    assert site.urls[NEWS] in second.asked
    assert site.urls["shop-turol"] not in second.asked


def test_research_becomes_news(site):
    site.check({})
    raw = site.data.model_dump()
    raw["suppliers"].append({**raw["suppliers"][1], "id": "new-shop", "name": "New Shop"})
    site.data = type(site.data).model_validate(raw)
    run = site.check({})
    kinds = {i.kind: i.supplier for i in run.found if i.source == "dataset"}
    assert kinds == {"new_supplier": "new-shop"}
    assert not [i for i in site.check({}).found if i.source == "dataset"]


def test_a_batch_of_research_is_one_line_for_each_kind_but_cases_stay_apart(site):
    full = site.data
    kept = {o.supplier for o in full.offers if o.unit == "booster_case"}
    late = [s for s in full.suppliers if s.id not in kept][:8]
    late_ids = {s.id for s in late}
    case = next(o for o in full.offers if o.unit == "booster_case")
    boxes = [o for o in full.offers if o.unit == "booster_box"][:7]
    site.data = full.model_copy(
        update={"offers": [o for o in full.offers if o != case and o not in boxes]}
    )
    site.data = site.data.model_copy(update={"watch": []})
    site.check({})
    site.state.dataset.suppliers = sorted(set(site.state.dataset.suppliers) - late_ids)
    site.data = full.model_copy(update={"events": [], "watch": []})
    titles = [i.title.en for i in site.check({}).found]
    assert sorted(t for t in titles if t[0].isdigit()) == sorted(
        [
            "8 shops and distributors were added",
            "7 new listings were found",
        ]
    )
    [single] = [t for t in titles if not t[0].isdigit()]
    assert "sealed case" in single


def test_deadline_reminders_come_once_for_each_stage(site):
    event = next(e for e in read_dataset().events if e.id == "gametrade-deadline")
    site.data = site.data.model_copy(update={"events": [event]})
    titles = []
    for _ in range(int((date(2027, 1, 8) - START.date()).days)):
        titles += [i.title.en.rsplit(": ")[-1] for i in site.check({}, 24).found if i.due]
    assert titles == [f"deadline {w}" for w in ("in 12 days", "in 3 days", "tomorrow", "today")]
    assert [p.kind for p in site.live.problems if p.record == event.id] == ["event_passed"]


def test_a_reminder_gives_the_hour_and_the_day_in_israel(site):
    event = next(e for e in read_dataset().events if e.id == "jp-general-1")
    midnight = datetime.fromisoformat("2027-01-08T00:30:00+09:00")
    for opens_at, day, hour in ((event.opens_at, 8, "12:00"), (midnight, 7, "17:30")):
        dated = _from_event(event.model_copy(update={"opens_at": opens_at}))
        assert dated.moments[0] == ("opens", date(2027, 1, day))
        assert f"{dated.hours['opens'].astimezone(ISRAEL):%H:%M}" == hour
    site.data = site.data.model_copy(update={"events": [event]})
    titles = [i.title.en for _ in range(16) for i in site.check({}, 24).found if i.due]
    assert "Premium Bandai general pre-sale: opens tomorrow, 12:00 Israel time" in titles


def test_a_sale_is_told_of_once_at_its_hour(site):
    event = next(e for e in read_dataset().events if e.id == "jp-general-1")
    opened = event.model_copy(update={"opens_at": START + timedelta(hours=2)})
    site.data = site.data.model_copy(update={"events": [opened]})
    runs = [site.check({}, 1) for _ in range(5)]
    [run] = [r for r in runs if any("opens now" in i.title.en for i in r.found)]
    assert timedelta() <= run.now - opened.opens_at < timedelta(hours=1)


def test_state_survives_a_round_trip_and_damage_is_not_ignored(site, tmp_path):
    site.check({"shop-nosolomerch": shop_page("140", "OutOfStock")})
    store(tmp_path, site.live, site.state)
    assert load(tmp_path) == (site.live, site.state)
    (tmp_path / "state.json").write_text("{")
    with pytest.raises(ValueError):
        load(tmp_path)


def test_the_sample_the_website_is_tested_with_is_valid():
    Live.model_validate_json((SAMPLES / "live.json").read_text())
    Settings.model_validate_json((SAMPLES / "notify_rules.json").read_text())


# ---------- Notifications in a whole pass ----------

DISCORD = {"DISCORD_WEBHOOK_URL": "https://discord.com/api/webhooks/1/secret"}


class Service:
    """Discord's side of the conversation."""

    def __init__(self) -> None:
        self.status = 204
        self.titles: list[str] = []
        self.client = httpx.Client(transport=httpx.MockTransport(self.answer))

    def answer(self, request: httpx.Request) -> httpx.Response:
        if self.status < 400:
            self.titles.append(json.loads(request.content)["embeds"][0]["title"])
        return httpx.Response(self.status)


def test_a_failed_message_is_kept_for_the_next_pass(site):
    service, problems = Service(), []
    everything = {**DISCORD, "NOTIFY_RULES": '{"rules": [{"priority": 2}]}'}

    def send(run, env=everything):
        notify(run, env, service.client, test=False, problems=problems)
        return next(c for c in run.live.channels if c.channel == "discord")

    send(site.check({"shop-nosolomerch": shop_page("140", "PreOrder")}))
    service.status = 500
    channel = send(site.check({"shop-nosolomerch": shop_page("130", "PreOrder")}, hours=3))
    assert (channel.last_sent_at, channel.last_error) == (None, "the service answered 500")
    assert "secret" not in str(problems)
    service.status = 204
    run = site.check({})
    channel = send(run)
    assert (channel.last_sent_at, channel.last_error) == (run.now, None)
    assert "price down" not in service.titles and len(service.titles) == 1
    send(site.check({}))
    assert len(service.titles) == 1


def test_a_channel_without_secrets_is_shown_as_not_set_up(site):
    service = Service()
    notify(site.check({}), {}, service.client, test=True, problems=[])
    assert not any(c.configured or c.last_test_at for c in site.live.channels)
    assert service.titles == []


def test_a_test_message_is_recorded(site):
    service = Service()
    run = site.check({})
    notify(run, DISCORD, service.client, test=True, problems=[])
    channel = next(c for c in run.live.channels if c.channel == "discord")
    assert channel.last_test_at == run.now
    assert service.titles == ["TCG MA: הודעת בדיקה"]


def test_discord_goes_on_when_the_bot_sends_to_telegram_itself(site):
    service = Service()
    site.check({"shop-nosolomerch": shop_page("140", "PreOrder")})
    run = site.check({"shop-nosolomerch": shop_page("130", "PreOrder")}, hours=3)
    env = {**DISCORD, "NOTIFY_RULES": '{"rules": [{}]}'}
    env |= {"TELEGRAM_BOT_TOKEN": "t", "TELEGRAM_CHAT_ID": "1"}
    notify(run, env, service.client, test=False, problems=[], worker_sends=True)
    sent = {c.channel: c.last_sent_at for c in run.live.channels}
    assert (sent["discord"], sent["telegram"]) == (run.now, None)


def test_broken_settings_do_not_silence_the_alerts(site):
    service, problems = Service(), []
    site.check({"shop-nosolomerch": shop_page("140", "PreOrder")})
    run = site.check({"shop-nosolomerch": shop_page("130", "PreOrder")})
    env = {**DISCORD, "NOTIFY_RULES": '{"rules": [{"max_price": {"amount": 987}}]}'}
    notify(run, env, service.client, test=False, problems=problems)
    assert len(service.titles) == 1
    assert problems == ["NOTIFY_RULES is not valid: rules.0.max_price.currency"]


# ---------- Official prices ----------

LIST = "bandai-products"


def product_list(price: str) -> str:
    return (
        '<main><a href="/en/products/boosters/nt01.php"><p class="cardTitle">NT-01</p>'
        f"<dl><dt>MSRP</dt><dd>{price}</dd></dl></a></main>"
    )


def official(run: Pass) -> list:
    return [i for i in run.found if i.kind.startswith("msrp_")]


def test_a_new_official_price_is_told_once_and_measures_the_listings(site):
    site.rates = {"EUR": 0.25, "USD": 0.3}
    shop = {"shop-nosolomerch": shop_page("140", "PreOrder")}
    assert official(site.check({LIST: product_list("COMING SOON"), **shop})) == []
    assert site.live.msrp == []

    # 24 packs at 5 dollars are 120 dollars, or 100 euros at these rates.
    [item] = official(site.check({LIST: product_list("5 USD / pack"), **shop}))
    assert (item.kind, item.priority, item.product) == ("msrp_published", 1, "nt-01-en")
    assert "published: USD 5.00" in item.title.en and "Lowest open listing" in item.title.en
    assert "המחיר הרשמי" in item.title.he
    assert item.premium is not None and item.premium <= 40

    cheaper = {"shop-nosolomerch": shop_page("110", "PreOrder")}
    run = site.check({LIST: product_list("5 USD / pack"), **cheaper})
    assert official(run) == []
    [drop] = [i for i in run.found if i.kind == "price_down"]
    assert (drop.premium, drop.previous_premium) == (10, 40)

    [changed] = official(site.check({LIST: product_list("6 USD / pack"), **cheaper}))
    assert (changed.kind, changed.previous_price_minor) == ("msrp_changed", 500)
    [reading] = site.live.msrp
    assert (reading.amount_minor, reading.unit, reading.region) == (600, "booster_pack", "global")


def test_an_official_price_without_a_unit_is_told_but_not_used(site):
    site.check({LIST: product_list("COMING SOON")})
    [item] = official(site.check({LIST: product_list("5 USD")}))
    assert "unit not stated" in item.title.en and "היחידה לא צוינה" in item.title.he
    assert (item.unit, item.premium) == (None, None)
    site.check({"shop-nosolomerch": shop_page("140", "PreOrder")})
    run = site.check({"shop-nosolomerch": shop_page("110", "PreOrder")})
    assert [i.premium for i in run.found if i.kind == "price_down"] == [None]


def test_prices_already_in_the_research_are_no_news(site):
    page = (
        '<main><a href="/en/products/accessories/playmat001.php"><p class="cardTitle">Mat</p>'
        "<dl><dt>MSRP</dt><dd>40 USD</dd></dl></a></main>"
    )
    assert official(site.check({LIST: page})) == []
    record = next(
        r for r in site.data.msrp if (r.product, r.region) == ("playmat-001-en", "global")
    )
    [reading] = site.live.msrp
    assert reading.first_seen_at == record.seen_at


def test_wholesale_suppliers_are_marked(site):
    site.check({})
    raw = site.data.model_dump()
    shop = next(s for s in raw["suppliers"] if s["kind"] == "distributor")
    raw["suppliers"].append({**shop, "id": "new-wholesaler", "name": "New"})
    site.data = type(site.data).model_validate(raw)
    [item] = [i for i in site.check({}).found if i.kind == "new_supplier"]
    assert item.wholesale


# ---------- Posts and editions ----------


def test_posts_become_news_and_their_deadline_is_remembered(site):
    posts = read_dataset().posts
    case = next(p for p in posts if p.id == "sg-case-1900")
    site.check({}, hours=1)
    site.data = site.data.model_copy(update={"posts": [case]})
    found = [i for i in site.check({}, hours=1).found if i.source == "dataset"]
    assert {i.kind for i in found} == {"social_post", "deadline"}
    post = next(i for i in found if i.kind == "social_post")
    assert (post.title.en, post.priority, post.country) == (case.summary.en, 1, "SG")
    assert (post.price_minor, post.currency, post.unit) == (190000, "SGD", "booster_case")
    reminder = next(i for i in found if i.kind == "deadline")
    assert reminder.title.he.endswith("מועד אחרון בעוד 2 ימים")
    assert not [i for i in site.check({}, hours=1).found if i.source == "dataset"]


def test_posts_known_before_posts_were_followed_are_no_news(site):
    site.check({})
    site.state.dataset.posts = None
    site.data = site.data.model_copy(update={"posts": read_dataset().posts})
    assert not [i for i in site.check({}).found if i.kind == "social_post"]


@pytest.mark.parametrize(
    ("line", "words", "priority"),
    [
        ("The release of [NT-01] is postponed to March", "news about release date (NT-01)", 1),
        ("Pre-orders: price and purchase limits", "news about price, orders and supply", 1),
        ("[NT-01] の予約受付を開始", "news about orders and supply (NT-01)", 1),
        ("Report from a tournament in Osaka", "page updated", 2),
    ],
)
def test_official_news_says_what_it_is_about(site, line, words, priority):
    site.check({NEWS: "<main><p>Set [NT-01]</p></main>"})
    page = f"<main><p>Set [NT-01]</p><p>{line}</p></main>"
    assert not [i for i in site.check({NEWS: page}).found if i.source == NEWS]
    [news] = [i for i in site.check({NEWS: page}).found if i.source == NEWS]
    assert (news.title.en.split(": ")[1], news.priority) == (words, priority)


def test_one_announcement_on_two_pages_of_an_edition_is_urgent_once(site):
    card = '<a href="/en/products/x.php"><dl><dt>MSRP</dt><dd>COMING SOON</dd></dl></a>'
    pages = (NEWS, "bandai-products")
    site.check({p: f"<main><p>[NT-01]</p>{card}</main>" for p in pages})
    text = f"<main><p>[NT-01]</p><p>Pre-orders of [NT-01] open</p>{card}</main>"
    site.check(dict.fromkeys(pages, text))
    found = [i for i in site.check(dict.fromkeys(pages, text)).found if i.source in pages]
    assert sorted(i.priority for i in found) == [1, 2]


def test_one_edition_announces_a_code_once_but_the_other_is_news_too(site):
    pages = [NEWS, "bandai-products", "bandai-asia-news", "bandai-jp-news"]

    def everywhere(code):
        # The product lists need a card, or they count as redesigned.
        card = '<a href="/en/products/x.php"><dl><dt>MSRP</dt><dd>COMING SOON</dd></dl></a>'
        return site.check({p: f"<main><p>Set [{code}]</p>{card}</main>" for p in pages})

    everywhere("NT-01")
    everywhere("NT-02")
    found = [i for i in everywhere("NT-02").found if i.codes == ["NT-02"]]
    assert sorted((i.kind, i.language, i.priority) for i in found) == [
        ("new_product", "en", 1),
        ("new_product", "ja", 1),
        ("official_update", "en", 2),
        ("official_update", "en", 2),
    ]


def test_a_short_pass_ends_soon_after_a_sale_opened(site, monkeypatch):
    """The rest is read three minutes later, and the news of the opening does not wait for it."""
    monkeypatch.setattr("ntintel.cloud.QUICK_AFTER_NEWS", -1)  # at once, to need no clock
    first = "shop-punkouter-games"
    site.check({first: shop_page("179.99", "OutOfStock")})
    watches = {w.id: w for w in site.data.watch}
    asked: list[str] = []

    class Pages:
        def __init__(self, state: str) -> None:
            self.state = state

        def get(self, url: str) -> str:
            asked.append(url)
            if url == site.urls[first]:
                return shop_page("179.99", self.state)
            raise FetchError("the site answered 503", 503)

    def read(state: str) -> list[str]:
        asked.clear()
        live, known = site.live.model_copy(deep=True), site.state.model_copy(deep=True)
        run = Pass(site.data, live, known, Pages(state), site.now, quick=True)
        run._due_quickly = lambda: [watches[first], watches["shop-oupi-st-02"]]
        run.run()
        return [*asked]

    assert len(read("OutOfStock")) == 2
    assert read("InStock") == [site.urls[first]]


def test_pages_of_cards_that_are_not_in_english_wait_longer_but_get_their_turn(site):
    products = {p.id: p for p in site.data.products}
    state = State()
    every = Pass(site.data, None, state, None, START)
    every._due()
    pages = [w for w in every.watched if w.offer]
    foreign = next(w for w in pages if products[w.offer.product].language != "en")
    state.pace = {w.id: 0.5 for w in pages}

    def turn_after(waited: float) -> bool:
        for watch in every.watched:
            state.sources[watch.id].next_run_at = START - timedelta(hours=1)
        state.sources[foreign.id].next_run_at = START - timedelta(hours=waited)
        return foreign in Pass(site.data, None, state, None, START, shop_pages=2)._due()

    assert not turn_after(waited=2)
    assert turn_after(waited=9)
