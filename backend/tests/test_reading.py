"""A page is read for one product in one package, and what is far off waits for a second look."""

import json
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
from pinned import pinned
from test_cloud import NEWS, SAMPLES, START, Site, news, shop_page
from test_daily import NOW, OFFER, RATES, Days, edit_offer, make_settings
from test_fetch import fetcher

from ntintel import cloud, history
from ntintel.cloud import Live, State
from ntintel.connectors import Listing, Unreadable, is_other_page, last_stated, read_listing
from ntintel.connectors import says_sold_out as closed
from ntintel.dataset import find_problems, read_dataset
from ntintel.fetch import Page
from ntintel.identity import Sought
from ntintel.intel import _kind
from ntintel.items import Text
from ntintel.opportunities import Current, Ranking
from ntintel.outbox import _of_change, trusted
from ntintel.value import priced_as_one

NAME = "Naruto Card Game NT-01 Booster Box"
MAIN = {"USD": 0.27, "EUR": 0.25, "GBP": 0.2, "JPY": 42.0, "CAD": 0.37, "HKD": 2.1}


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def site() -> Site:
    return Site()


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def offer(price, state="InStock", name=None, **more) -> dict:
    named = {"name": name} if name else {}
    return {"price": price, "priceCurrency": "EUR", "availability": state, **named, **more}


def page(*items: dict, body="") -> str:
    scripts = (f'<script type="application/ld+json">{json.dumps(i)}</script>' for i in items)
    return f"{''.join(scripts)}<main>{body}</main>"


def product(*offers: dict, name=NAME, **more) -> dict:
    return {"@type": "Product", "name": name, "offers": [*offers], **more}


def group(*variants: dict, name="Naruto Card Game NT-01") -> dict:
    return {"@type": "ProductGroup", "name": name, "hasVariant": [*variants]}


@pytest.fixture
def read(data):
    def of(html, unit="booster_box", language="en", **more):
        about = next(p for p in data.products if p.id == f"nt-01-{language}")
        goods = Sought(about, unit, sizes=more.get("shared") is None)
        return read_listing(html, True, goods=goods, now=START, **more)

    return of


# ---------- The price of the watched goods ----------


def test_the_variant_that_is_watched_gives_the_price(read):
    sizes = page(
        group(
            product(offer("9.99"), name="Booster Pack"),
            product(offer("200", "OutOfStock"), name="Booster Box"),
            product(offer("2400"), name="Case of 12 Boxes"),
        )
    )
    assert read(sizes) == Listing("sold_out", 20000, "EUR")
    assert read(sizes, "booster_case") == Listing("in_stock", 240000, "EUR")
    editions = page(
        group(
            product(offer("200", "OutOfStock"), name="English"),
            product(offer("90"), name="Japanese"),
        )
    )
    assert read(editions) == Listing("sold_out", 20000, "EUR")
    assert read(editions, language="ja") == Listing("in_stock", 9000, "EUR")


def test_a_deposit_is_not_the_price(read):
    parts = page(product(offer("20", name="Deposit"), offer("200", name="Full payment")))
    assert read(parts) == Listing("in_stock", 20000, "EUR")


def test_variants_that_say_nothing_leave_the_price_open(read):
    html = page(product(offer("20", name="A"), offer("200", name="B")))
    assert read(html) == Listing("unknown", None, None)
    known = Listing("in_stock", 20000, "EUR")
    assert read(html, known=known) == known
    gone = page(product(offer("20", "SoldOut", "A"), offer("200", "SoldOut", "B")))
    assert read(gone) == Listing("sold_out", None, None)


def test_a_single_price_needs_no_telling_name(read):
    for name in ("Default Title", "Naruto Shippuden", "", "810233920491"):
        assert read(page(product(offer("140", name=name), name=name))).price_minor == 14000


def test_a_pack_beside_a_box_and_its_case(read):
    html = page(product(offer("9"), offer("200", "OutOfStock"), offer("2400")))
    assert read(html, shared="single") == Listing("sold_out", 20000, "EUR")
    assert read(html, "booster_case", shared="case") == Listing("in_stock", 240000, "EUR")


def test_only_what_this_buyer_pays_now_is_a_price(read):
    def spec(*parts):
        own = {"availability": "InStock", "priceSpecification": [*parts]}
        return page(product({**own, "priceCurrency": "EUR"}))

    before = {"price": "250", "priceType": "https://schema.org/StrikethroughPrice"}
    member = {"price": "150", "validForMemberTier": {"@type": "MemberProgramTier"}}
    assert read(spec(before, member, {"price": "200"})).price_minor == 20000
    ends = {"@type": "AggregateOffer", "lowPrice": "9", "highPrice": "2400"}
    ends |= {"priceCurrency": "EUR", "availability": "InStock"}
    assert read(page(product(ends))) == Listing("unknown", None, None)
    assert read(page(product({**ends, "highPrice": "9"}))).price_minor == 900


def test_an_offer_that_ended_cannot_be_ordered(read):
    assert read(page(product(offer("200", availabilityEnds="2026-12-23")))).state == "sold_out"
    assert read(page(product(offer("200", availabilityEnds="2026-12-24")))).state == "in_stock"


def test_another_product_on_the_page_does_not_lend_its_price(read):
    own, other = product(offer("200", "OutOfStock")), product(offer("5"), name="Pokemon Sleeves")
    assert read(page(own, other)) == Listing("sold_out", 20000, "EUR")
    title = f"<h1>{NAME}</h1>"
    assert read(page(other, own, body=title)) == Listing("sold_out", 20000, "EUR")


def test_a_point_that_may_part_thousands_is_no_price(read):
    assert read(page(product(offer("1.437")))).price_minor is None
    assert read(page(product(offer("1,437.12")))).price_minor == 143712


def test_a_page_of_something_else_is_not_read(read):
    old = "https://shop.test/products/naruto-nt-01-booster-box"
    new = "https://shop.test/products/one-piece-op-09"
    moved = page(product(offer("90"), name="One Piece Card Game OP-09 Booster Box"))
    with pytest.raises(Unreadable, match="another product"):
        read(moved, asked=old, address=new)
    with pytest.raises(Unreadable, match="another product"):
        read(page(product(offer("90"), name="Gift Card")), asked=old, address=new)
    # The shop only gave it a new address, or names nothing.
    assert read(page(product(offer("90"))), asked=old, address=f"{old}-english").price_minor
    assert read(page(product(offer("90"), name="")), asked=old, address=new).price_minor == 9000


@pytest.mark.parametrize(
    ("body", "said"),
    [
        ("<button disabled>Sold out - notify me</button>", True),
        ("<p>Naruto and all related characters.</p><button>Sold out</button>", True),
        ("<p>Sold out items never come back</p>", False),
        ("<h2>Related products</h2><p>Sold out</p>", False),
    ],
)
def test_the_label_of_the_product_says_whether_it_is_sold_out(body, said):
    assert closed(f"<main>{body}</main>", ["Sold out"]) is said


def test_a_site_that_answers_with_something_else():
    before = [f"line {n}" for n in range(20)]
    assert is_other_page(["We are back soon"], before)
    assert not is_other_page([*before[:15], "a new line"], before)
    assert is_other_page(["Just a moment...", "Checking your browser"], [])
    assert not is_other_page(["A page of its own"], [])


def test_a_page_knows_where_it_was_found():
    pages = {
        "https://shop.test/a": httpx.Response(302, headers={"location": "/b"}),
        "https://shop.test/b": httpx.Response(200, text="hi"),
    }
    found = fetcher(pages).get("https://shop.test/a")
    assert (found, found.url) == ("hi", "https://shop.test/b")


def test_a_site_may_name_the_moment_to_come_back():
    later = datetime.now(UTC) + timedelta(hours=2)
    said = {"retry-after": later.strftime("%a, %d %b %Y %H:%M:%S GMT")}
    with pytest.raises(cloud.FetchError) as caught:
        fetcher({"https://shop.test/a": httpx.Response(429, headers=said)}).get(
            "https://shop.test/a"
        )
    assert 7100 < caught.value.retry_after <= 7201


# ---------- What the notes leave open ----------


def test_a_note_that_leaves_something_open_needs_its_flag(data):
    def problems(**fields):
        about = edit_offer(data, **fields)
        return [p for p in find_problems(about) if "nosolomerch" in p and "stated" in p]

    silent = "The page does not state the language."
    assert problems(note=silent) and not problems(note=silent, language_stated=False)
    assert not problems(note="The page states the language.")


# ---------- From one pass to the next ----------


def nosolo(site, price, state="PreOrder", hours=1.0):
    run = site.check({"shop-nosolomerch": shop_page(price, state)}, hours=hours)
    [told] = [o for o in run.live.offers if o.supplier == "nosolomerch"]
    return news(run), told.price_minor, told.state


def test_a_price_that_jumped_waits_for_a_second_reading(site):
    nosolo(site, "140", hours=200)
    assert nosolo(site, "20") == ([], 14000, "preorder")
    held = site.state.sources["shop-nosolomerch"].held
    assert held and (held.price_minor, held.at) == (2000, site.last.now)
    [(kind, _)], price, _ = nosolo(site, "20")
    assert (kind, price) == ("price_down", 2000)
    assert site.state.sources["shop-nosolomerch"].held is None
    # Up as well. Another value, or the old one again, starts it over.
    assert nosolo(site, "200")[1] == 2000
    assert nosolo(site, "300")[1] == 2000
    assert nosolo(site, "20") == ([], 2000, "preorder")
    assert nosolo(site, "300")[1] == 2000
    assert nosolo(site, "300")[1] == 30000


def test_a_sold_out_page_is_told_at_once_whatever_its_price(site):
    nosolo(site, "140", hours=200)
    [(kind, _)], price, state = nosolo(site, "20", "OutOfStock")
    assert (kind, price, state) == ("sold_out", 14000, "sold_out")


def test_a_jump_cannot_open_an_offer(site):
    nosolo(site, "140", hours=200)
    nosolo(site, "140", "OutOfStock", hours=200)
    assert nosolo(site, "20") == ([], 14000, "sold_out")
    [(kind, _)], price, _ = nosolo(site, "20")
    assert (kind, price) == ("preorder_open", 2000)


def test_less_than_a_percent_is_no_news(site):
    nosolo(site, "140", hours=200)
    assert nosolo(site, "140.90", hours=200) == ([], 14090, "preorder")


def test_a_page_of_another_product_leaves_the_offer_as_it_was(site):
    nosolo(site, "140", hours=200)
    other = product(offer("90"), name="One Piece Card Game OP-09 Booster Box")
    run = site.check({"shop-nosolomerch": Page(page(other), "https://nosolomerch.com/op-09")})
    assert news(run) == []
    [source] = [s for s in run.live.sources if s.watch == "shop-nosolomerch"]
    assert "another product" in source.last_error
    assert [o.price_minor for o in run.live.offers if o.supplier == "nosolomerch"] == [14000]


def test_a_page_that_leaves_its_stock_out_neither_closes_nor_opens(site):
    nosolo(site, "140", hours=200)
    assert nosolo(site, "140", "", hours=200) == ([], 14000, "unknown")
    [told] = [o for o in site.live.offers if o.supplier == "nosolomerch"]
    assert told.stated == "preorder"
    assert nosolo(site, "140", hours=200) == ([], 14000, "preorder")
    nosolo(site, "140", "OutOfStock", hours=200)
    nosolo(site, "140", "", hours=200)
    [(kind, _)], _, _ = nosolo(site, "140", hours=200)
    assert kind == "preorder_open"


@pytest.mark.parametrize(
    ("stated", "category", "event"),
    [("preorder", "update", None), ("sold_out", "new_preorder", "preorder_opened")],
)
def test_every_part_compares_with_what_was_last_said(stated, category, event):
    change = history.Change(
        id="c", at=NOW, record="opportunity", ref=OFFER, field="state",
        before="unknown", after="preorder", title=Text(en="x", he="x"), url="https://shop.test",
        stated=stated,
    )  # fmt: skip
    assert (_of_change([change]), _kind(change)) == (category, event)
    assert (history.importance(change, None) == "low") is (event is None)


def test_the_last_state_goes_through_the_ranking_and_the_log(days, data):
    days.check(hours=1)
    for state in ("unknown", "preorder"):
        days.data = edit_offer(data, state=state, checked_at=days.now)
        days.check(hours=1)
    change = next(c for c in days.files.changes.items if c.ref == OFFER and c.field == "state")
    assert (change.before, change.since, change.after) == ("unknown", "preorder", "preorder")
    assert not [e for e in days.files.outbox.events if e.category in ("new_preorder", "restock")]


def test_last_stated():
    assert last_stated(["unknown", None, "sold_out", "preorder"]) == "sold_out"
    assert last_stated(["unknown"]) is None


# ---------- A case at the price of a box ----------


def test_a_case_is_not_sold_for_the_price_of_a_box(data):
    about = next(p for p in data.products if p.id == "nt-01-en")
    assert priced_as_one(about, "booster_case", 180, {"booster_box": 180}) == 92
    assert priced_as_one(about, "booster_case", 1700, {"booster_box": 180}) is None
    assert priced_as_one(about, "booster_box", 180, {"booster_case": 2160}) is None
    assert priced_as_one(about, "booster_case", 180, {}) is None


def test_such_a_price_is_taken_off_what_was_stored(site):
    parts = [offer(p, "PreOrder", priceCurrency="SGD") for p in ("180", "2160")]
    site.check({"shop-brints": page({"@type": "Product", "offers": parts})})
    [case] = [h for h in site.live.history if (h.supplier, h.unit) == ("brints", "booster_case")]
    case.points[-1].price_minor = 18000
    [told] = [o for o in site.check({}).live.offers if o.unit == "booster_case"]
    assert (told.price_minor, told.too_low, told.state) == (None, 92, "preorder")


def test_such_an_offer_goes_to_a_person_and_not_to_the_phone(data):
    key = ("brints", "nt-01-en", "booster_case")
    read = Current("preorder", None, None, datetime(2027, 1, 1, tzinfo=UTC), too_low=92)
    ranked = Ranking(data, make_settings(), NOW, rates=RATES, current={key: read}).rank()
    item = next(i for i in ranked.items if i.id == f"offer:{'/'.join(key)}")
    assert item.price_minor is None and not item.identity.comparable
    assert "price_low" in [w.id for w in item.identity.warnings]
    assert not trusted(item.model_copy(update={"credibility": 95}))


# ---------- Official pages ----------


def official_page(*lines):
    return {NEWS: f"<main>{''.join(f'<p>{x}</p>' for x in ('Set [NT-01]', *ROWS, *lines))}</main>"}


ROWS = [f"An article of the site, number {n}" for n in range(15)]


def test_a_page_closed_for_repair_is_no_news_and_forgets_nothing(site):
    site.check(official_page(), hours=5)
    run = site.check({NEWS: "<main><p>Under maintenance [NT-99]</p></main>"}, hours=5)
    assert not [i for i in run.found if i.source == NEWS]
    [source] = [s for s in run.live.sources if s.watch == NEWS]
    assert "something else" in source.last_error
    for _ in range(2):
        assert not [i for i in site.check(official_page(), hours=5).found if i.source == NEWS]


def test_new_words_on_an_official_page_have_to_stay(site):
    site.check(official_page(), hours=5)
    line = "Pre-orders of [NT-01] open in January"
    assert not [i for i in site.check(official_page(line), hours=5).found if i.source == NEWS]
    assert not [i for i in site.check(official_page(), hours=5).found if i.source == NEWS]
    assert not [i for i in site.check(official_page(line), hours=5).found if i.source == NEWS]
    assert [i for i in site.check(official_page(line), hours=5).found if i.source == NEWS]
    assert not [i for i in site.check(official_page(line), hours=5).found if i.source == NEWS]


# ---------- Exchange rates ----------


def rates(state: State, table: dict, on="2026-12-24", now=START, days=None):
    of = (days or {}).get
    rows = [{"date": of(q, on), "base": "ILS", "quote": q, "rate": r} for q, r in table.items()]
    client = httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(200, json=rows)))
    return cloud._rates_once(client, state, now)()


def test_rates_carry_their_day_and_their_source():
    state = State()
    assert rates(state, MAIN) == MAIN
    assert (state.rates_on, state.rates_from) == (date(2026, 12, 24), "frankfurter.dev")


@pytest.mark.parametrize(
    ("table", "on"),
    [
        ({"USD": 0.27}, "2026-12-25"),
        ({k: 1 / v for k, v in MAIN.items()}, "2026-12-25"),
        ({**MAIN, "EUR": 0.31}, "2026-12-25"),
        ({**MAIN, "USD": 0.271}, "2026-12-20"),
        ({**MAIN, "USD": 0.271}, "2027-02-01"),
        ({}, "2026-12-25"),
    ],
)
def test_a_table_that_cannot_be_right_changes_nothing(table, on):
    state = State(rates=MAIN, rates_on=date(2026, 12, 24), rates_from="frankfurter.dev")
    assert rates(state, table, on) == MAIN
    assert (state.rates, state.rates_on) == (MAIN, date(2026, 12, 24))
    # Without a table to compare with, one that is upside down is still seen.
    if table and len(table) > 1 and table["USD"] > 1:
        assert rates(State(), table, "2026-12-24") == {}


@pytest.mark.parametrize("won", [None, 0, 400 * 10])
def test_the_rate_of_every_currency_in_use_is_checked(won):
    """A wrong one of the smaller currencies keeps its last rate, and the others go on."""
    state = State(rates={**MAIN, "KRW": 400.0}, rates_on=date(2026, 12, 24))
    new = {**MAIN, "USD": 0.271}
    told = new | ({} if won is None else {"KRW": won})
    assert rates(state, told, "2026-12-25") == {**new, "KRW": 400.0}


def test_an_old_first_table_is_refused_and_one_new_row_does_not_hide_it():
    state = State()
    assert rates(state, MAIN, "2025-01-02") == {}
    late = {name: "2026-12-10" for name in MAIN if name != "HKD"}
    assert rates(state, MAIN, "2026-12-24", days=late) == {}
    assert state.rates_on is None


def test_old_rates_are_told_and_published_with_their_day(days):
    days.state.rates, days.state.rates_on = MAIN, NOW.date() - timedelta(days=4)
    days.state.rates_from = "frankfurter.dev"
    days.check(hours=1)
    for name in ("market", "cards"):
        told = json.loads((days.directory / f"{name}.json").read_text("utf-8"))
        assert (told["rates_on"], told["rates_from"]) == ("2026-12-20", "frankfurter.dev")
    assert "rates" in (days.directory / "health.json").read_text("utf-8")


def test_files_from_before_are_still_read():
    live = Live.model_validate_json((SAMPLES / "live.json").read_text("utf-8"))
    assert "too_low" not in live.model_dump_json() and "stated" not in live.model_dump_json()
    assert "held" not in State().model_dump_json()


def test_a_smaller_currency_that_stays_at_a_new_level_is_taken_after_three_days():
    """R3-4: one move of over 10%, or a wrong first value, froze it for ever."""
    state = State(rates={**MAIN, "KRW": 400.0}, rates_on=date(2026, 12, 24))
    seen = [
        rates(
            state, {**MAIN, "KRW": 480.0}, f"2026-12-{day}", datetime(2026, 12, day, 12, tzinfo=UTC)
        )["KRW"]
        for day in range(25, 30)
    ]
    assert seen == [400.0, 400.0, 400.0, 480.0, 480.0]
    assert state.rates_doubted == {}


def test_one_wrong_rate_between_right_ones_starts_the_wait_again():
    state = State(rates={**MAIN, "KRW": 400.0}, rates_on=date(2026, 12, 24))
    for day, won in zip(range(25, 30), (4000, 401, 4000, 402, 4000), strict=True):
        told = rates(
            state, {**MAIN, "KRW": won}, f"2026-12-{day}", datetime(2026, 12, day, 12, tzinfo=UTC)
        )
        assert told["KRW"] < 410
