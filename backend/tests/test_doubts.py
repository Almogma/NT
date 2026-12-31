"""What may be a mistake or a trap is held for a person, and what is unknown never helps."""

from datetime import timedelta

import pytest
import test_daily
from test_cloud import NEWS, START, shop_page, site  # noqa: F401
from test_daily import NOW, OFFER, RATES, Days, edit_offer, make_settings
from test_grade import KNOWN, OTHERS, without_reference
from test_hot import SURE, data, edit, rank, reviewed, shop  # noqa: F401
from test_reading import MAIN, nosolo, offer, official_page, page, product, rates, read  # noqa: F401

from ntintel import cloud, market
from ntintel.agent import Thresholds
from ntintel.cloud import State, credibility_ratings
from ntintel.connectors import Unreadable
from ntintel.dataset import Checkout, Money, ReviewTheme, Risk
from ntintel.opportunities import Opportunities, Ranking, Rating
from ntintel.outbox import trusted
from ntintel.review import good_price
from ntintel.risks import serious

KEY = tuple(OFFER.removeprefix("offer:").split("/"))
DAY = timedelta(days=1)


def euro(amount: float) -> Money:
    return Money(amount=amount, currency="EUR")


class Shop:
    """The perfect offer through many passes, each of which knows only what the last one wrote."""

    def __init__(self, data, ratings=SURE) -> None:  # noqa: F811
        self.data, self.ratings, self.now = data, ratings, NOW
        self.before: Opportunities | None = None

    def asks(self, amount: float, days: float = 0, currency="EUR"):
        self.now += timedelta(days=days)
        told = edit_offer(
            self.data, price=Money(amount=amount, currency=currency), checked_at=self.now
        )
        about = {"rates": RATES, "ratings": self.ratings, "before": self.before}
        ranked = Ranking(told, make_settings(), self.now, **about).rank()
        # What is written to the file and read again is all that a pass knows.
        self.before = Opportunities.model_validate_json(ranked.model_dump_json())
        return next(o for o in ranked.items if o.id == OFFER)


def held(item) -> bool:
    if "price_too_low" not in item.gates:
        return False
    assert item.tier == "needs_verification" and item.grade in (
        "insufficient_evidence",
        "high_risk",
    )
    assert not trusted(item.model_copy(update={"credibility": 99}))
    assert not good_price(item, Thresholds(), item.verified_at)
    assert "price_drop" not in {r.id for r in item.reasons}
    return True


@pytest.fixture
def lone(data):  # noqa: F811
    """Without a reference price and without another shop, so that only its own past can tell."""
    alone = without_reference(data)
    return Shop(alone.model_copy(update={"allocations": []}))


# ---------- A price that fell ----------


def test_a_price_that_fell_by_forty_percent_is_held_without_any_other_measure(lone):
    assert not held(lone.asks(140))
    assert not held(lone.asks(90, days=1))  # -36%
    lone.before = None
    assert not held(lone.asks(140, days=1))
    item = lone.asks(84, days=1)
    assert held(item) and item.prices.fall.percent == -40
    assert "price_fell_far" in {s.id for s in item.limits}
    assert held(lone.asks(84, days=1))  # reading it twice does not explain it


def test_a_page_that_leaves_its_language_open_is_held_by_its_own_past(lone):
    lone.data = edit_offer(lone.data, language_stated=False, title="Naruto Booster Box")
    lone.asks(140)
    assert held(lone.asks(60, days=1))


def test_a_deposit_is_no_fall_of_the_price(lone):
    lone.asks(140)
    lone.data = edit_offer(lone.data, price_kind="deposit")
    assert not held(lone.asks(20, days=1))
    lone.data = edit_offer(lone.data, price_kind="full")
    assert not held(lone.asks(140, days=1))


def test_a_fall_in_steps_is_one_fall(lone):
    lone.asks(200)
    assert held(lone.asks(110, days=1))
    # The next is small beside the last price, which nobody believed.
    assert held(lone.asks(100, days=1))
    assert not held(lone.asks(190, days=1))


def test_a_file_from_before_tells_where_a_price_came_from(lone):
    lone.asks(140)
    for item in lone.before.items:
        item.prices.stood = None
    assert held(lone.asks(60, days=1))


def test_a_fall_ends_after_two_weeks_at_the_same_price_and_says_so(lone):
    lone.asks(140)
    assert held(lone.asks(70, days=1))
    assert held(lone.asks(70, days=13))
    item = lone.asks(70, days=1)
    assert not held(item) and item.prices.fall.cleared == "time"
    assert "fall_cleared_time" in {s.id for s in item.limits}
    # A further fall is a fall of its own.
    assert held(lone.asks(40, days=1))


def test_a_price_that_goes_on_falling_waits_from_the_start(lone):
    lone.asks(200)
    assert held(lone.asks(110, days=1))
    assert held(lone.asks(60, days=13))
    assert held(lone.asks(60, days=2))


def test_a_mistake_upwards_makes_the_right_price_no_fall(lone):
    lone.asks(140)
    lone.asks(1400, days=1)
    assert not held(lone.asks(140, days=1))


def test_three_other_shops_at_that_price_end_the_doubt(data):  # noqa: F811
    near = Shop(without_reference(data, 60, 66, 70), KNOWN)
    near.asks(140)
    item = near.asks(65, days=1)
    assert not held(item) and item.prices.fall.cleared == "shops"
    far = Shop(without_reference(data, 60, 66), KNOWN)
    far.asks(140)
    assert held(far.asks(65, days=1))


def seen_in_cart(price: float, method="cart") -> Checkout:
    source = {"url": "https://nosolomerch.com/", "checked_at": NOW + DAY}
    source |= {"kind": "retailer_page", "text": "Seen", "text_he": "נראה"}
    fact = {"fact": "item_price", "answer": "yes", "method": method, "source": source}
    fact["price"] = {"amount": price, "currency": "EUR"}
    return Checkout.model_validate(
        {"supplier": KEY[0], "product": KEY[1], "unit": KEY[2], "facts": [fact]}
    )


def test_a_person_who_saw_the_price_ends_the_doubt(lone):
    lone.asks(140)
    assert held(lone.asks(70, days=1))
    lone.data = lone.data.model_copy(update={"checkouts": [seen_in_cart(90)]})
    assert held(lone.asks(70, days=1))  # it was another price
    lone.data = lone.data.model_copy(update={"checkouts": [seen_in_cart(70)]})
    item = lone.asks(70, days=1)
    assert not held(item) and item.prices.fall.cleared == "person"


def test_a_page_is_no_person(lone):
    with pytest.raises(ValueError, match="only a person"):
        seen_in_cart(70, method="page")


def test_the_lowest_measure_decides(data):  # noqa: F811
    # 30% below the official price, and more than half below what all others ask.
    dear = without_reference(data, 230, 240, 250)
    dear = dear.model_copy(update={"msrp": data.msrp})
    item, _ = rank(dear, ratings=KNOWN)
    assert item.premium == -30 and item.prices.per_piece.gap < -40
    assert held(item)
    # The others may ask what they like beside a price that is Bandai's own.
    item, _ = rank(edit_offer(dear, price=euro(140)), ratings=KNOWN)
    assert item.prices.per_piece.gap < -40 and not held(item)


# ---------- A shop that is held ----------


THEME = {"direction": "negative", "text": "It never came.", "text_he": "זה לא הגיע."}


def never_came(data, reports="several", latest="2026-12", cards=None):  # noqa: F811
    theme = ReviewTheme(topic="undelivered", reports=reports, latest=latest, cards=cards, **THEME)
    return complained(data, theme)


def complained(data, *themes, risks=()):  # noqa: F811
    good = reviewed(data)
    record = next(c for c in good.credibility if c.supplier == KEY[0])
    pages = [record.reviews[0].model_copy(update={"themes": [*themes]})]
    return edit(
        good, "credibility", lambda c: c is record, reviews=pages, risks=[*risks], findings=[]
    )


def rated(data):  # noqa: F811
    sites = None
    return credibility_ratings(data, NOW, sites, None)


def test_several_orders_that_never_came_hold_a_shop(data):  # noqa: F811
    item, _ = rank(told := never_came(data), ratings=rated(told))
    assert "sign_waits_for_review" in item.gates and item.tier == "needs_verification"
    for milder in ({"reports": "one"}, {"latest": "2023-01"}, {"cards": False}):
        told = never_came(data, **milder)
        assert "sign_waits_for_review" not in rank(told, ratings=rated(told))[0].gates


def test_orders_that_mostly_go_wrong_are_never_hot(data):  # noqa: F811
    weak = {KEY[0]: Rating(92, "excellent", identity=1.0, researched=True, unkept=True)}
    item, _ = rank(data, ratings=weak)
    assert "fulfilment_weak" in item.gates and item.tier not in ("super_hot", "hot")
    assert not trusted(item) or item.grade not in ("critical", "strong", "exceptional")


def test_complaints_of_other_goods_do_not_make_a_shop_a_risk_for_cards(data):  # noqa: F811
    risk = Risk(
        rule="undelivered_orders", severity=4, kind="third_party_report",
        url="https://reviews.test/", checked_at=NOW, text="Said.", text_he="נאמר.",
    )  # fmt: skip

    def sign(cards):
        theme = ReviewTheme(
            topic="undelivered", reports="several", latest="2026-12", cards=cards, **THEME
        )
        told = complained(data, theme, risks=[risk])
        supplier = next(s for s in told.suppliers if s.id == KEY[0])
        record = next(c for c in told.credibility if c.supplier == KEY[0])
        return any(serious(supplier, record, None, NOW, []))

    assert (sign(True), sign(None), sign(False)) == (True, True, False)


def reads(monkeypatch, pages: dict[str, str]) -> None:
    """What `Days` finds at each address. Any other page is unreachable."""

    class Pages:
        def get(self, url: str) -> str:
            if url in pages:
                return pages[url]
            raise cloud.FetchError("the site answered 503", 503)

    monkeypatch.setattr(test_daily, "Unreachable", Pages)


@pytest.mark.parametrize("signed", [False, True])
def test_a_new_page_at_a_held_shop_is_not_pushed(data, tmp_path, monkeypatch, signed):  # noqa: F811
    """A shop with no offer here yet, so that no gate of an offer can speak of it."""
    menu = next(w for w in data.watch if w.id == "menu-philibert")
    seller = next(s for s in data.suppliers if s.id == "philibert")
    assert not [o for o in data.offers if o.supplier == seller.id]
    # Without what was filed about it, so that only the sign differs.
    small = edit(data, "credibility", lambda c: c.supplier == seller.id, reviews=[], risks=[])
    small = small.model_copy(update={"watch": [menu]})
    days = Days(small, tmp_path)
    sign = "https://reviews.test/" if signed else None
    good = {"philibert": Rating(92, "excellent", identity=1.0, researched=True, sign=sign)}
    links = [f'<a href="/en/p/{n}-thing.html">thing {n}</a>' for n in range(5)]
    pages = {str(menu.url): f"<main>{''.join(links)}</main>"}
    reads(monkeypatch, pages)
    days.check(hours=2, ratings=good)
    box = '<a href="/en/bandai/123456-naruto-card-game-nt-01-booster-box.html">'
    links.append(f"{box}Naruto Card Game NT-01 Booster Box</a>")
    pages[str(menu.url)] = f"<main>{''.join(links)}</main>"
    days.check(hours=2, ratings=good)
    told = [e for e in days.files.outbox.events if "Booster Box" in e.title.en]
    assert told, [e.title.en for e in days.files.outbox.events]
    assert any("push" in e.tags for e in told) is not signed


# ---------- What only one source says ----------


def unconfirmed(data):  # noqa: F811
    """Nobody but one source says that a case holds twelve boxes."""

    def about(p):
        units = [
            u.model_copy(update={"status": "unverified"}) if u.kind == "booster_case" else u
            for u in p.units
        ]
        return p.model_copy(update={"units": units}) if p.id == KEY[1] else p

    return data.model_copy(update={"products": [about(p) for p in data.products]})


def test_an_unconfirmed_count_only_makes_an_offer_look_worse(data):  # noqa: F811
    def gap(boxes, change=lambda d: d):
        cases = edit_offer(
            without_reference(data, 150, 150, 150),
            unit="booster_case",
            title=None,
            price=euro(boxes * 12),
        )
        found = Ranking(change(cases), make_settings(), NOW, rates=RATES, ratings=KNOWN).rank()
        case = next(o for o in found.items if o.supplier == KEY[0] and o.unit == "booster_case")
        return case.prices.per_piece.gap

    assert gap(120) == -20 and gap(180) == 20
    assert gap(120, unconfirmed) is None and gap(180, unconfirmed) == 20
    assert gap(60, unconfirmed) == -60  # too low to be believed, so it may not be left out


def test_an_unconfirmed_count_makes_no_market_for_others(data):  # noqa: F811
    cases = without_reference(data, 1800, 1800, 1800, unit="booster_case")
    assert rank(cases, ratings=KNOWN)[0].prices.per_piece.sellers == len(OTHERS[:3])
    assert rank(unconfirmed(cases), ratings=KNOWN)[0].prices.per_piece.sellers == 0


@pytest.mark.parametrize("price", [100, 105, 130, 150, 170, 200])
def test_not_to_know_the_reference_never_helps(data, price):  # noqa: F811
    offers = without_reference(data, 150, 160, 170)
    asked = edit_offer(offers, price=euro(price))
    known, _ = rank(asked.model_copy(update={"msrp": data.msrp}), ratings=KNOWN)
    unknown, _ = rank(asked, ratings=KNOWN)
    assert unknown.score <= known.score and unknown.tier != "interesting"


# ---------- The price of another package ----------


def test_a_case_that_research_priced_as_one_box_has_no_price(data):  # noqa: F811
    box = next(o for o in data.offers if (o.supplier, o.product, o.unit) == KEY)
    case = box.model_copy(update={"unit": "booster_case", "title": None, "price": box.price})
    both = data.model_copy(update={"offers": [*data.offers, case]})
    ranked = Ranking(both, make_settings(), NOW, rates=RATES, ratings=SURE).rank()
    item = next(o for o in ranked.items if o.id == OFFER.replace("booster_box", "booster_case"))
    assert item.price_minor is None and not item.identity.comparable
    assert "price_low" in [w.id for w in item.identity.warnings]


VAULT = "the-one-piece-vault"


def vault(site, box: str, case: str):  # noqa: F811
    """The prices of a box and its case, each on a page of its own."""
    site.now = max(site.now, NOW + 6 * DAY)  # after what the research has read
    pages = {"shop-the-one-piece-vault": shop_page(box, "PreOrder")}
    run = site.check(
        pages | {"auto-the-one-piece-vault-nt-01-en-booster-case": shop_page(case, "PreOrder")}
    )
    return next(o for o in run.live.offers if (o.supplier, o.unit) == (VAULT, "booster_case"))


def test_a_case_at_the_price_of_its_box_is_refused_as_soon_as_it_is_read(site):  # noqa: F811
    vault(site, "280", "3000")
    assert vault(site, "280", "3000").price_minor == 300000  # another currency than before
    told = vault(site, "280", "280")
    assert (told.price_minor, told.too_low) == (None, 92)


def test_a_wrong_price_of_a_box_leaves_the_past_of_its_case(site):  # noqa: F811
    vault(site, "280", "3000")
    vault(site, "280", "3000")
    box, case = (
        next(h for h in site.live.history if (h.supplier, h.unit) == (VAULT, unit))
        for unit in ("booster_box", "booster_case")
    )
    wrong = {"price_minor": 84000, "at": site.now - DAY}
    box.points.append(box.points[-1].model_copy(update=wrong))
    before = [p.price_minor for p in case.points]
    site.check({}, hours=1)
    [case] = [h for h in site.live.history if (h.supplier, h.unit) == (VAULT, "booster_case")]
    assert [p.price_minor for p in case.points] == before


def test_the_words_of_a_price_decide_before_the_name_of_the_product(read):  # noqa: F811
    named = "Naruto Card Game NT-01 Booster Box (24 Packs)"
    both = product(offer("140", name="Booster Box"), offer("6", name="Booster Pack"), name=named)
    assert read(page(both)).price_minor == 14000
    alone = product(offer("140", name="Display"), offer("6", name="Single pack"), name=named)
    assert read(page(alone)).price_minor == 14000


def test_a_page_of_another_package_is_not_read(read):  # noqa: F811
    old = "https://shop.test/products/naruto-nt-01-booster-case"
    box = page(product(offer("140"), name="Naruto Card Game NT-01 Booster Box"))
    with pytest.raises(Unreadable, match="another package"):
        read(box, unit="booster_case", asked=old, address="https://shop.test/products/nt-01-box")
    # Without a name in the data the address tells.
    bare = page(product(offer("6"), name="Naruto Card Game NT-01"))
    with pytest.raises(Unreadable, match="another package"):
        read(bare, asked=old, address="https://shop.test/products/naruto-nt-01-booster-pack")
    # A new address of the same package, and one that always had the shorter name.
    moved = page(product(offer("1700"), name="Naruto Card Game NT-01 Booster Case"))
    assert read(moved, unit="booster_case", asked=old, address=f"{old}-12").price_minor == 170000


# ---------- Deals and events ----------


def test_a_price_that_is_held_is_in_no_deal_and_no_median(data, tmp_path):  # noqa: F811
    def built(price):
        found = Ranking(
            edit_offer(data, price=euro(price)), make_settings(), NOW, rates=RATES, ratings=SURE
        ).rank()
        file = market.build(found, {}, data, RATES, NOW)
        groups = [g for g in file.groups if g.product == KEY[1] and g.unit == KEY[2]]
        return [d.offer for d in file.deals], groups[0].low_over

    deals, low = built(105)
    assert OFFER in deals and low == -30
    deals, low = built(30)
    assert OFFER not in deals and low > -40


# ---------- Rates, holds and pages ----------


def test_one_wrong_rate_costs_only_itself():
    known = {**MAIN, "PLN": 1.05, "SGD": 0.35}
    for wrong in ({"PLN": 3.15}, {"PLN": 0}, {}):
        state = State(rates=known, rates_on=START.date() - DAY, rates_from="frankfurter.dev")
        told = {**MAIN, "SGD": 0.352, **wrong}
        found = rates(state, told, "2026-12-24")
        assert (found["PLN"], found["SGD"]) == (1.05, 0.352)
    state = State(rates=known, rates_on=START.date() - DAY, rates_from="frankfurter.dev")
    assert rates(state, {**known, "PLN": 1.1}, "2026-12-24")["PLN"] == 1.1


@pytest.mark.parametrize("name", MAIN)
def test_the_first_table_is_checked_for_each_main_currency(name):
    assert rates(State(), {**MAIN, name: 1 / MAIN[name]}, "2026-12-24") == {}


def test_a_price_that_drifts_after_a_jump_is_not_held_for_ever(site):  # noqa: F811
    nosolo(site, "140", hours=200)
    assert nosolo(site, "80")[1] == 14000
    assert nosolo(site, "82")[1] == 8200


def test_a_test_of_the_reader_never_becomes_the_page(site):  # noqa: F811
    site.check(official_page(), hours=24)
    site.check(official_page(), hours=24)
    [before] = [s for w, s in site.state.sources.items() if w == NEWS]
    known = [*before.known]
    asks = "<main><p>Please verify you are a human</p><p>captcha required</p></main>"
    for _ in range(9):
        site.check({NEWS: asks}, hours=24)
    source = site.state.sources[NEWS]
    assert source.last_error and {*known} <= {*source.known}
    for _ in range(2):
        run = site.check(official_page(), hours=24)
        assert not [i for i in run.found if i.source == NEWS]
