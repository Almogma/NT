import json
from datetime import timedelta

import pytest

from ntintel import daily, history, shipnews, shipping
from ntintel.agent import read_settings
from ntintel.connectors import Unreadable
from ntintel.dataset import find_problems, read_dataset
from ntintel.opportunities import Rating
from ntintel.review import review
from tests.test_cloud import Site

SHOP = "olli-baba"  # confirmed by its checkout alone
COUNTRIES = f"ships-to-{SHOP}"
RULED = "universe-tcg"  # confirmed by its checkout and by its own pages
RULES = f"ship-page-{RULED}"


def checkout(*countries: str) -> str:
    return json.dumps({"ships_to_countries": countries})


@pytest.fixture
def site() -> Site:
    return Site()


def supplier(run, name: str = SHOP):
    return run.suppliers[name]


def test_the_list_of_countries_answers_only_what_it_settles():
    assert shipping.read_countries(checkout("DE", "IL")) == ["israel:yes", "usa:no"]
    assert shipping.read_countries(checkout("*", "US")) == ["usa:yes"]
    for body in ("<html>", "[]", "{}", checkout()):
        with pytest.raises(Unreadable):
            shipping.read_countries(body)


def test_a_new_answer_counts_once_it_was_read_twice_and_then_the_record_follows(site):
    both = {COUNTRIES: checkout("IL", "US")}
    site.check(both, hours=2)
    run = site.check(both)
    assert supplier(run).shipping.status == "confirmed"
    assert supplier(run).shipping.evidence[-1].checked_at == run.now

    without = {COUNTRIES: checkout("DE", "US")}
    run = site.check(without, hours=2)
    assert supplier(run).shipping.status == "confirmed"  # it may have been a hiccup
    run = site.check(without)
    lost = supplier(run)
    assert (lost.shipping.status, lost.ships_to_israel) == ("no", False)
    assert lost.shipping.usa.answer == "yes"
    [laid] = [x for x in run.live.shipping if x.supplier == SHOP]
    assert laid.israel.status == "no"
    assert not find_problems(run.data, run.now)


def test_a_failed_look_never_changes_an_answer_and_asks_for_another(site):
    both = {COUNTRIES: checkout("IL", "US")}
    site.check(both, hours=2)
    site.check(both)
    for hours in (3, 5, 9):
        run = site.check({}, hours=hours)
    never_read = supplier(run, "lorenzone")
    assert never_read.shipping.evidence and not never_read.shipping.reverify
    assert supplier(run).shipping.status == "confirmed"
    assert supplier(run).shipping.reverify
    run = site.check(both)
    assert not supplier(run).shipping.reverify


def test_a_checkout_that_contradicts_the_shops_own_page_is_a_question_not_an_answer(site):
    # NoSoloMerch says in its terms that it does not ship here.
    name = "nosolomerch"
    before = next(s for s in site.data.suppliers if s.id == name)
    reading = shipping.Reading(
        supplier=name,
        url="https://nosolomerch.com/meta.json",
        israel="yes",
        usa=None,
        read_at=site.now,
    )
    data, laid, differs = shipping.lay(site.data, [reading], {})
    assert next(s for s in data.suppliers if s.id == name) == before
    assert (laid, differs) == ([], [name])


def test_research_that_read_the_page_later_wins(site):
    record = next(s for s in site.data.suppliers if s.id == SHOP)
    reading = shipping.Reading(
        supplier=SHOP,
        url=str(record.shipping.evidence[0].url),
        israel="no",
        usa="no",
        read_at=record.shipping.evidence[0].checked_at - timedelta(days=1),
    )
    data, laid, _ = shipping.lay(site.data, [reading], {})
    assert data.suppliers == site.data.suppliers and not laid


def test_a_changed_rule_is_handed_to_research_and_its_text_is_kept_nowhere(site):
    def page(rule):
        return {RULES: f"<main><p>We ship from our warehouse in Spain.</p><p>{rule}</p></main>"}

    site.check(page("Delivery to Israel costs €20."), hours=2)
    site.check(page("Delivery to Israel costs €20."))
    site.check(page("Delivery to Israel costs €35."), hours=2)
    run = site.check(page("Delivery to Israel costs €35."))
    found = [p for p in run.live.problems if p.kind == "shipping_page_changed"]
    assert [p.record for p in found] == [RULED]
    assert run.state.sources[RULES].changed == ["israel", "cost"]
    assert "€35" not in run.live.model_dump_json() + run.state.model_dump_json()
    assert supplier(run, RULED).shipping.status == "confirmed"


def test_rules_that_name_no_place_are_a_starting_point_and_not_a_failure():
    assert shipping.read_page("<main><p>Vos commandes : expédition en 1 jour.</p></main>") == []
    [mark] = shipping.read_page("<main><p>Versandkostenpauschale von 5,99 Euro</p></main>")
    assert mark.startswith("cost:")
    with pytest.raises(Unreadable):
        shipping.read_page("<main><p>Page not found</p></main>")


def change(field, before, after):
    return history.Change(
        id="x",
        at="2026-12-24T08:00:00Z",
        record="supplier",
        ref=SHOP,
        field=field,
        before=before,
        after=after,
        title={"en": "Shop", "he": "Shop"},
        url="https://example.com/",
    )


@pytest.mark.parametrize(
    ("field", "before", "after", "kind"),
    [
        ("israel", "no", "confirmed", "ships_israel_new"),
        ("israel", "confirmed", "no", "shipping_lost"),
        ("israel", "no", "inquiry", None),
        ("shipmycards", None, "policy", "shipmycards_confirmed"),
        ("shipmycards", "policy", "restricted", "shipping_lost"),
        ("shipmycards", None, "unsupported", "shipping_lost"),
        ("usa", "unsupported", "verified", "shipmycards_confirmed"),
        ("usa", None, "verified", "shipmycards_confirmed"),
        ("arizona", "unsupported", "policy", "route_new"),
        ("arizona", None, "policy", None),  # we learned it, the shop did not change
        ("usa", "policy", "verified", None),
        ("usa", "verified", None, None),
        ("israel_rate", "EUR 25.00", "EUR 20.00", "shipping_cheaper"),
        ("israel_rate", "EUR 20.00", "EUR 25.00", None),
        ("israel_rate", "EUR 25.00", "USD 20.00", None),
        ("origin", "JP", "JP, US (Reno)", "route_new"),
        ("origin", "JP", "US (Reno)", "origin_changed"),
        ("origin", None, "JP", None),
    ],
)
def test_what_is_news(field, before, after, kind):
    found = change(field, before, after)
    assert shipnews.kind_of(found, {}) == kind
    if kind:
        title = shipnews.title(found, kind, {})
        assert "None" not in title.en + title.he


def test_lost_shipping_is_told_ranked_and_kept_in_the_history(site, tmp_path):
    files = daily.Files.load(tmp_path)
    settings = read_settings()
    name = next(o.supplier for o in site.data.offers if o.supplier == "avacyn-tcg")
    ratings = {name: Rating(score=80, label="trusted")}

    def turn(*countries, hours=30):
        run = site.check({f"ships-to-{name}": checkout(*countries)}, hours=hours)
        review(run, files, settings, ratings)
        return run

    turn("IL", "US", hours=2)
    turn("IL", "US")
    turn("US", hours=2)
    run = turn("US")
    [told] = [i for i in run.found if i.kind == "shipping_lost"]
    assert (told.supplier, told.title.en) == (
        name,
        f"{supplier(run, name).name} no longer ships to Israel",
    )
    logged = next(c for c in files.changes.items if c.ref == name and c.field == "israel")
    assert (logged.before, logged.after, logged.method) == ("confirmed", "no", "monitoring")
    offers = [o for o in files.opportunities.items if o.supplier == name]
    assert offers and all(o.ships_to_israel == "no" for o in offers)
    assert all("shipping_lost" in {w.id for w in o.limits} for o in offers)
    assert not [i for i in run.found if i.kind == "record_changed"]

    turn("IL", "US", hours=2)
    run = turn("IL", "US")
    [told] = [i for i in run.found if i.kind == "ships_israel_new"]
    assert "now ships to Israel" in told.title.en
    reasons = [{r.id for r in o.reasons} for o in files.opportunities.items if o.supplier == name]
    assert all("ships_israel_new" in r for r in reasons)


def test_what_a_shop_says_about_forwarders_wins_over_shipping_to_the_usa(site):
    refuses = next(s for s in site.data.suppliers if s.id == "blue-mist-collectibles")
    assert refuses.country == "US" and not shipping.reaches_warehouse(refuses)
    told = {SHOP: "unsupported"}
    assert shipnews.kind_of(change("usa", None, "verified"), told) is None
    assert shipnews.kind_of(change("usa", "unsupported", "verified"), told) == "route_new"
    abroad = next(s for s in site.data.suppliers if s.id == SHOP)
    assert abroad.country != "US" and shipping.reaches_warehouse(abroad)
    found = change("usa", "unsupported", "verified")
    assert "and so to ShipMyCards" in shipnews.title(found, "shipmycards_confirmed", {}).en


def test_two_shops_with_news_in_one_week_are_both_told_of():
    here = change("israel", None, "confirmed")
    there = change("usa", None, "confirmed").model_copy(update={"ref": "another"})
    found = shipnews.recent([here, there], here.at + timedelta(days=1), {})
    assert {shop: [line.id for _, line in lines] for shop, lines in found.items()} == {
        SHOP: ["ships_israel_new"],
        "another": ["shipmycards_confirmed"],
    }


def test_whether_a_dutch_address_can_receive_is_said_only_with_a_reason():
    evidence = {"text": "x", "url": "https://shop.test/", "checked_at": "2026-12-30T10:00:00Z"}
    plain = next(s for s in read_dataset().suppliers if s.id == SHOP)

    def ask(country="FR", **more):
        base = {"shipmycards": None, "europe": None, "rates": []}
        record = plain.model_dump() | {"country": country}
        record["shipping"] = record["shipping"] | base | more
        return shipping.reaches_netherlands(type(plain)(**record))

    europe = {"answer": "yes", "evidence": [evidence | {"kind": "retailer_page"}]}
    refuses = {"status": "restricted", "evidence": europe["evidence"]}
    listed = {"to": "NL", "price": None, "from": None, "up_to": None, "up_to_kg": None}
    listed |= {"url": "https://shop.test/", "checked_at": evidence["checked_at"]}
    listed |= {"kind": "retailer_page"}
    assert ask() is None and ask(country="NL") is True
    assert ask(europe=europe) is None  # Europe is named, and no country in it
    assert ask(europe=europe | {"netherlands": "yes"}) is True
    assert ask(europe=europe | {"netherlands": "no"}) is False
    assert ask(europe=europe | {"answer": "no"}) is False
    assert ask(rates=[listed]) is True
    assert ask(country="NL", shipmycards=refuses) is False


def test_the_price_to_israel_depends_on_the_value_of_the_order():
    plain = next(s for s in read_dataset().suppliers if s.id == SHOP)
    about = {"url": "https://shop.test/", "checked_at": "2026-12-30T10:00:00Z"}
    about |= {"kind": "retailer_page", "to": "IL", "up_to_kg": None}

    def euro(amount):
        return {"amount": amount, "currency": "EUR"}

    rates = [
        about | {"price": euro(20), "from": None, "up_to": euro(100)},
        about | {"price": None, "from": euro(101), "up_to": euro(500)},
    ]
    record = plain.model_dump()
    record["shipping"] |= {"rates": rates}
    shop = type(plain)(**record)

    def price(goods):
        return shipping.israel_price(shop, goods, lambda m: m.amount * 4)

    assert (price(300), price(1200), price(4000)) == (80, 0, None)
