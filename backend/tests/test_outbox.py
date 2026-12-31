"""What reaches the owner's bot: one event for one thing, kept until it is sent, never twice."""

import json
from collections import Counter
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from pinned import pinned
from test_alerts import MESSAGE
from test_cloud import DISCORD, shop_page
from test_daily import NOW, OFFER, Days, edit_offer, make_settings

from ntintel import alerts, cards, cloud, daily, discord, health, outbox, rules
from ntintel.alerts import AlertError
from ntintel.cards import Cards
from ntintel.cloud import Pass
from ntintel.dataset import ImportDuty, MinimumOrder, Money, ShippingRate, read_dataset
from ntintel.fetch import FetchError, Unchanged
from ntintel.games import GAME
from ntintel.history import Change
from ntintel.hot import DANGERS, SHOP_DANGERS
from ntintel.items import Item, Text
from ntintel.opportunities import Rating
from ntintel.outbox import MOST_AT_ONCE, OF_A_SHOP, Event, Outbox, build, never_told, trusted
from ntintel.review import Review

HOUR = timedelta(hours=1)
WORDS = Text(en="Box is back", he="הבוקס חזר")


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def event(**about) -> Event:
    card = {"price": {"minor": about.pop("price", 10_000), "currency": "EUR"}}
    values = {"id": "a", "key": OFFER, "at": NOW, "category": "restock", "priority": 2}
    return Event(**values | {"title": WORDS, "url": "https://shop.test", "card": card} | about)


def item(**about) -> Item:
    values = {"id": "n", "kind": "new_listing", "title": WORDS, "url": "https://shop.test/x"}
    values |= {"source": "shop", "status": "unverified", "priority": 2, "found_at": NOW}
    return Item(**values | about)


def make(found, changes=(), ranked=(), earlier=None):
    return build(
        found,
        changes,
        ranked,
        earlier,
        card=lambda o: {"price": {"minor": o.price_minor, "currency": o.currency}},
        shops={"turol": {"id": "turol"}},
        label=lambda o: WORDS,
        page=lambda o: "https://site.test",
        now=NOW,
    )


def test_an_event_is_kept_three_days_and_never_added_twice():
    box = Outbox(generated_at=NOW)
    assert box.add([event()], 24 * HOUR, NOW) == 0
    assert box.add([event()], 24 * HOUR, NOW) == 1
    assert [e.id for e in box.events] == ["a"]
    box.add([], 24 * HOUR, NOW + timedelta(days=2))
    assert len(box.events) == 1
    box.add([], 24 * 5 * HOUR, NOW + timedelta(days=4))  # a longer rest needs a longer memory
    assert len(box.events) == 1
    box.add([], 24 * HOUR, NOW + timedelta(days=4))
    assert box.events == []


def test_a_shop_that_is_scored_days_after_it_was_added_is_still_told_once():
    """The owner asked for this on 25 December."""
    kept = [
        event(id="added", key="new_supplier:turol", ref="turol"),
        event(id="scored", key="credible:other"),
        event(id="pushed", key="offer:x", tags=["push"]),
    ]
    box = Outbox(generated_at=NOW)
    box.add([*kept, event(id="plain", key="offer:y")], 24 * HOUR, NOW)
    box.add([], 24 * HOUR, NOW + timedelta(days=5))
    assert {e.id for e in box.events} == {"added", "scored", "pushed"}
    assert never_told(box.events) == {"turol"}
    box.add([], 24 * HOUR, NOW + timedelta(days=8))
    assert box.events == []


@pytest.mark.parametrize(
    ("later", "hours", "told"),
    [
        ({}, 1, False),  # stock that comes and goes
        ({}, 5, True),
        ({"price": 9_000}, 1, True),  # cheaper than what was told
        ({"key": "offer:other"}, 1, True),
        ({"category": "good_price"}, 1, True),
    ],
)
def test_the_same_news_is_not_repeated_until_something_differs(later, hours, told):
    box = Outbox(generated_at=NOW, events=[event()])
    at = NOW + hours * HOUR
    box.add([event(id="b", at=at, **later)], 24 * HOUR, at)
    assert (len(box.events) == 2) is told


def test_everything_about_one_offer_in_one_pass_is_one_event(days, data):
    days.check(hours=1)
    ranked = days.files.opportunities
    offer = next(o for o in ranked.items if o.id == OFFER)
    about = {"supplier": offer.supplier, "product": offer.product, "unit": offer.unit}
    moved = Change(
        id="c", at=NOW, record="opportunity", ref=OFFER, field="quantity", before="4", after="24",
        title=WORDS, url="https://shop.test",
    )  # fmt: skip
    found = [
        item(id="1", kind="price_down", **about),
        item(id="2", kind="good_price", ref=OFFER, priority=1, **about),
    ]
    [one] = make(found, [moved], ranked.items)
    assert (one.id, one.key, one.category, one.priority) == ("2", OFFER, "good_price", 1)
    assert [(c.field, c.before, c.after) for c in one.changes] == [("quantity", "4", "24")]
    # A change that was no news of its own still reaches whoever follows the offer.
    [quiet] = make([], [moved], ranked.items)
    assert (quiet.category, quiet.ref) == ("update", OFFER)


def test_a_sealed_case_is_told_as_one():
    [case] = make([item(unit="booster_case", supplier="turol", wholesale=True)])
    assert (case.category, case.tags) == ("sealed_case", ["sealed_case", "wholesale"])
    assert (case.supplier, case.card, case.critical) == ({"id": "turol"}, None, False)


GOOD = {
    "brints": Rating(89, "excellent", identity=1.0, researched=True),
    "skyfox": Rating(84, "good", identity=1.0, researched=True),
}
SOLD_AT = {"brints": ("booster_case", "SGD"), "skyfox": ("booster_box", "CAD")}


def sell(data, shop, amount, state="preorder", **fields):
    unit, currency = SOLD_AT[shop]
    fields |= {"state": state, "price": Money(amount=amount, currency=currency)}
    fields.setdefault("checked_at", NOW)
    offers = [
        o.model_copy(update=fields) if (o.supplier, o.unit) == (shop, unit) else o
        for o in data.offers
    ]
    # No page is read here, so that only the change counts.
    return data.model_copy(update={"offers": offers, "watch": []})


def pushes(days, shop) -> list[Event]:
    about = [(e, (e.card or {}).get("supplier") or e.supplier) for e in days.files.outbox.events]
    return [e for e, of in about if "push" in e.tags and of and of["id"] == shop]


def shop_news(days, hours=1, ratings=GOOD) -> list[str]:
    run = days.check(hours=hours, ratings=ratings)
    return [i.title.en.split(":")[0] for i in run.found if i.kind in ("case_offer", "box_offer")]


@pytest.mark.parametrize(
    ("shop", "opened", "cheaper"),
    [("brints", "sealed_case", "sealed_case"), ("skyfox", "new_preorder", "price_drop")],
)
def test_a_box_or_case_at_a_credible_shop_is_told(days, data, shop, opened, cheaper):
    days.data = sell(data, shop, 4000, "sold_out")
    assert shop_news(days) == []
    days.data = sell(data, shop, 4000)
    assert shop_news(days) == ["Pre-order open again"]
    assert shop_news(days) == []
    days.data = sell(data, shop, 3990)  # no more than a rounding
    assert shop_news(days) == []
    days.data = sell(data, shop, 3900)
    assert shop_news(days) == ["Got cheaper"]
    pushed = pushes(days, shop)
    assert [e.category for e in pushed] == [opened, cheaper]
    assert all(e.card and "trusted" in e.tags for e in pushed)
    # Stock that comes and goes is told again only after some hours, unless it is cheaper.
    days.data = sell(data, shop, 3900, "sold_out")
    assert shop_news(days) == []
    days.data = sell(data, shop, 3900)
    assert shop_news(days) == []
    days.data = sell(data, shop, 3900, "sold_out")
    assert shop_news(days, hours=4) == []
    days.data = sell(data, shop, 3900)
    assert shop_news(days) == ["Pre-order open again"]


@pytest.mark.parametrize("shop", ["brints", "skyfox"])
def test_an_unrated_shop_is_told_of_only_once_it_is_credible(days, data, shop):
    days.data = sell(data, shop, 4000, "sold_out")
    days.check(hours=1)
    days.data = sell(data, shop, 4000)
    assert shop_news(days, ratings={}) == []
    assert pushes(days, shop) == []
    assert "At a shop now found credible" in shop_news(days)


@pytest.mark.parametrize(
    ("state", "said"), [("in_stock", "in stock"), ("preorder", "open for pre-order")]
)
def test_a_shop_that_gets_its_score_after_it_was_added_is_told_once(days, state, said):
    days.check()
    shown = next(o for o in days.files.opportunities.items if o.unit == "starter_deck")
    good = {"credibility": 87, "gates": [], "state": state, "route": "unknown"}
    offer = shown.model_copy(update=good)
    shop = {"id": offer.supplier, "name": "Shop", "credibility": 87}
    new = event(
        id="n", key=f"new_supplier:supplier:{offer.supplier}", category="update",
        ref=offer.supplier, card=None, supplier=shop | {"credibility": None},
    )  # fmt: skip

    def said_of(offer, queue):
        return build(
            [], [], [offer], None, card=lambda o: {}, shops={offer.supplier: shop},
            label=lambda o: WORDS, page=lambda o: "https://site.test", now=NOW, queue=queue,
        )  # fmt: skip

    [told] = said_of(offer, [new])
    assert (told.key, told.tags) == (f"credible:{offer.supplier}", ["push", "trusted"])
    assert [a.title.en for a in told.also] == [f"Box is back: {said} · English"]
    assert said_of(offer, [new, told]) == []
    assert said_of(offer, []) == []
    closed = ({"state": "sold_out"}, {"state": "unknown"}, {"state": "announced"})
    for silent in ({"route": "none"}, {"credibility": 69}, {"unit": None}, *closed):
        assert said_of(offer.model_copy(update=silent), [new]) == []


@pytest.mark.parametrize("state", ["in_stock", "preorder", "sold_out", "announced", "unknown"])
def test_only_what_can_be_ordered_is_told(days, state):
    """The owner asked for this on 29 December, after sold out offers came as new ones."""
    days.check()
    shown = next(o for o in days.files.opportunities.items if o.unit == "booster_box")
    good = {"credibility": 89, "gates": [], "state": state, "route": "direct"}
    offer = shown.model_copy(update=good)
    about = {"supplier": offer.supplier, "product": offer.product, "unit": offer.unit}
    for kind in ("new_listing", "price_down", "good_price", "deadline"):
        [made] = make([item(kind=kind, **about)], ranked=[offer])
        assert ("push" in made.tags) is (state in ("in_stock", "preorder"))


@pytest.mark.parametrize("before", ["sold_out", "announced", "unknown"])
def test_a_deck_that_was_first_seen_closed_is_told_when_it_opens(days, data, before):
    deck = next(o for o in data.offers if o.unit == "starter_deck" and o.supplier)
    good = {deck.supplier: Rating(89, "excellent", identity=1.0, researched=True)}

    def become(state):
        about = (deck.supplier, deck.product, deck.unit)
        offers = [
            o.model_copy(update={"state": state}) if (o.supplier, o.product, o.unit) == about else o
            for o in data.offers
        ]
        days.data = data.model_copy(update={"offers": offers, "watch": []})
        days.check(hours=1, ratings=good)
        return [e for e in pushes(days, deck.supplier) if e.card and e.key.endswith(about[2])]

    told = {e.id for e in become(before)}
    new = [e for e in become("preorder") if e.id not in told]
    assert deck.product in {e.card["product"]["id"] for e in new}


def test_a_first_page_at_a_credible_shop_is_told_even_without_its_package():
    def pushed(score: int, **about) -> bool:
        [made] = build(
            [item(supplier="guubuu-hobby", **about)],
            [],
            [],
            None,
            card=lambda o: {},
            shops={"guubuu-hobby": {"id": "guubuu-hobby", "credibility": score}},
            label=lambda o: WORDS,
            page=lambda o: "https://site.test",
            now=NOW,
        )
        return "push" in made.tags

    assert pushed(83, product="nt-01-en") and pushed(83, unit="booster_box")
    assert not pushed(83) and not pushed(69, product="nt-01-en")


def test_each_product_of_a_shop_has_its_own_message_up_to_a_few():
    def news(n: int) -> Event:
        card = {"id": f"o{n}", "supplier": {"id": "oupi"}}
        return event(id=f"e{n}", key=f"o{n}", category="restock", tags=["push"], card=card)

    box = Outbox(generated_at=NOW)
    box.add([news(n) for n in range(5)], timedelta(hours=24), NOW)
    told = [e for e in box.events if "push" in e.tags]
    assert [e.id for e in told] == ["e0", "e1", "e2"]
    assert [len(e.also) for e in told] == [2, 0, 0]


def test_a_title_without_its_card_says_the_language(days):
    news = item(kind="msrp_published", product="nt-01-en", unit="booster_box", language="ja")
    assert make([news])[0].title.he.endswith(" · יפנית")
    product = {"language": "en", "language_stated": False, "unit": "blister", "code": "OP-18"}
    one = event(card={"product": product, "supplier": {"id": "s"}})
    said = "אנגלית (השפה לא כתובה בחנות)"
    assert outbox.full_title(one).he.endswith(f" · {said}")
    days.check()
    card = days.files.cards.cards[0]
    assert "language_stated" not in card["product"]
    card = card | {"product": card["product"] | product}
    assert said in discord.offer(card, "he", "")["description"]
    assert f"בליסטר OP-18 {said}" in discord._line(card, "he")


def test_a_deck_at_a_credible_shop_is_told_too(days):
    days.check()
    deck = next(o for o in days.files.opportunities.items if o.unit == "starter_deck")
    for score, told in ((70, True), (69, False), (None, False)):
        offer = deck.model_copy(
            update={"credibility": score, "gates": [], "state": "in_stock", "route": "direct"}
        )
        about = {"supplier": offer.supplier, "product": offer.product, "unit": offer.unit}
        [made] = make([item(kind="restock", **about)], ranked=[offer])
        assert (made.category, "push" in made.tags) == ("restock", told)


def test_what_is_too_much_at_once_becomes_one_list(days, data):
    days.data = data.model_copy(update={"watch": []})
    days.check(hours=1)
    shops = {o.supplier for o in days.files.opportunities.items if o.unit == "booster_box"}
    everyone = {s: Rating(90, "excellent", identity=1.0, researched=True) for s in shops if s}
    days.check(hours=1, ratings=everyone)
    events = days.files.outbox.events
    told = [e for e in events if e.at == events[-1].at and "push" in e.tags]
    assert len(told) == MOST_AT_ONCE + 1
    [rest] = [e for e in told if e.key == "rest"]
    assert rest.title.en == f"{len(rest.also)} more updates"
    senders = Counter(e.card["supplier"]["id"] for e in told if e.card)
    assert max(senders.values()) <= OF_A_SHOP
    assert shop_news(days, ratings=everyone) == []


def test_only_official_news_that_matters_is_pushed():
    about = {"supplier": None, "product": None, "unit": None, "status": "verified"}
    for kind, priority, category in (
        ("official_update", 1, "official"),
        ("new_product", 1, "official"),
        ("msrp_published", 1, "official"),
        ("official_update", 2, "update"),
        ("new_product", 2, "new_product"),
    ):
        [told] = make([item(kind=kind, priority=priority, **about)])
        assert (told.category, "push" in told.tags) == (category, priority == 1)


def test_a_pass_writes_the_events_the_cards_and_its_health(days, data):
    ratings = cloud.credibility_ratings(data, NOW, None)
    days.check(hours=1, ratings=ratings)
    days.data = edit_offer(data, price=data.offers[0].price.model_copy(update={"amount": 60}))
    days.check(hours=1, ratings=ratings)
    files = days.files
    [drop] = [e for e in files.outbox.events if e.key == OFFER and e.category == "price_drop"]
    assert drop.card["id"] == OFFER and drop.card["price"]["minor"] == 6000
    cards = Cards.model_validate_json((days.directory / "cards.json").read_text())
    active = [o for o in files.opportunities.items if o.stage in ("pending", "active")]
    credible = {o.id for o in active if (o.credibility or 0) >= 70}
    dealt = {c["id"]: (c["product"]["id"], c["product"]["unit"]) for c in cards.cards}
    assert credible and credible <= dealt.keys() <= {o.id for o in active}
    # Of the others only what gives the bot a reference, for a product that no credible shop sells.
    others = [dealt[i] for i in dealt if i not in credible]
    assert len(others) == len({*others}) < 20
    kinds = {
        (c["product"]["id"], c["product"]["unit"]) for c in cards.cards if c["price"]["reference"]
    }
    assert ("nt-01-en", "booster_box") in kinds and {*others} <= kinds
    assert all(c["verification"]["found_at"].endswith("Z") for c in cards.cards)
    assert len(cards.model_dump_json()) < 260_000  # the Worker reads it in 10 milliseconds
    known = {c["id"]: c for c in cards.suppliers}
    assert known["nosolomerch"]["israel"]
    assert "null" in json.dumps(cards.cards)  # what is not known stays unknown
    assert days.live.health.worker.last_ok_at < days.live.health.worker.next_at


# ---------- Health ----------


def test_a_gap_between_passes_is_told_by_the_first_one_after_it(days):
    days.check(hours=5)
    run = days.check()
    [back] = [i for i in run.found if i.source == "health:monitoring"]
    assert "works again" in back.title.en and back.priority == 1
    [gap] = [i for i in days.live.health.incidents if i.part == "monitoring"]
    assert gap.at < gap.ended_at
    [told] = [e for e in days.files.outbox.events if e.key == "health:monitoring"]
    assert (told.category, told.critical) == ("health", True)


def test_a_reliable_shop_that_is_not_read_for_long_is_told(days, data):
    shops = {w.offer.supplier for w in data.watch if w.offer}
    ratings = {s: Rating(90, "excellent", identity=1.0, researched=True) for s in shops}
    days.check(hours=1, ratings=ratings)
    days.check(hours=1, ratings=ratings)
    awaited = [w for w in days.data.watch if w.id in days.state.quick and w.offer]
    shop = next(w.offer.supplier for w in awaited if w.status_reliable)
    name = next(s.name for s in data.suppliers if s.id == shop)
    pages = [w.id for w in data.watch if w.offer and w.offer.supplier == shop]
    for page, source in days.state.sources.items():  # the others were read, or that is told instead
        source.last_checked_at = days.now - timedelta(hours=13 if page in pages else 1)
    run = days.check(hours=1, ratings=ratings)
    [told] = [i for i in run.found if i.source == "health:unread"]
    assert name in told.title.he and shop in [u.shop for u in days.live.health.unread]
    [event] = [e for e in days.files.outbox.events if e.key == "health:unread"]
    assert event.category == "health" and "push" in event.tags


def test_a_part_that_fails_is_told_once_and_so_is_its_return():
    record = health.begin(None, NOW)
    assert health.follow(record, {"official": False}, NOW) == []
    [(incident, over)] = health.follow(record, {"official": True}, NOW)
    assert not over and incident.ended_at is None
    later = health.begin(record, NOW + HOUR)
    assert health.follow(later, {"official": True}, NOW + HOUR) == []
    [(incident, over)] = health.follow(later, {"official": False}, NOW + 2 * HOUR)
    assert over and incident.ended_at == NOW + 2 * HOUR
    assert len(later.incidents) == 1


def test_only_an_urgent_page_that_can_be_read_asks_for_an_early_pass(days, data):
    run = days.check(hours=1)
    watch = next(w for w in data.watch if w.offer and w.offer.supplier == "nosolomerch")
    ranked = days.files.opportunities
    next(o for o in ranked.items if o.id == OFFER).tier = "hot"
    review = Review(run, days.files, make_settings(), {})
    source, due = run.state.sources[watch.id], NOW + timedelta(minutes=5)
    others = [s for name, s in run.state.sources.items() if name != watch.id]
    for other in others:
        other.failures = 1
    source.failures, source.next_run_at = 0, due
    review._set_pace(ranked)
    assert run.live.health.due_at == due
    source.failures = 1
    review._set_pace(ranked)
    assert run.live.health.due_at is None


@pytest.mark.parametrize(("score", "waits"), [(74, None), (75, 0.75)])
def test_what_is_sold_out_at_a_good_shop_is_read_in_every_pass(days, data, score, waits):
    run = days.check(hours=1)
    watch = next(w for w in data.watch if w.offer and w.offer.supplier == "nosolomerch")
    ranked = days.files.opportunities
    for offer in ranked.items:
        offer.credibility = None
    box = next(o for o in ranked.items if o.id == OFFER)
    box.state, box.credibility, box.gates, box.tier = "sold_out", score, [], "not_attractive"
    source = run.state.sources[watch.id]
    source.failures, source.next_run_at = 0, NOW + timedelta(minutes=5)
    Review(run, days.files, make_settings(), {})._set_pace(ranked)
    assert run.state.pace.get(watch.id) == waits
    assert run.live.health.due_at is None  # it needs no pass of its own


class Answers:
    """Every page is as it was, except those that refuse."""

    def __init__(self, refuse=False) -> None:
        self.asked, self.refuse = [], refuse

    def get(self, url: str) -> str:
        self.asked.append(url)
        if self.refuse:
            raise FetchError("the site answered 429", 429)
        raise Unchanged


def test_boxes_of_a_game_with_other_wishes_are_read_often_at_shops_of_their_own(
    days, data, monkeypatch
):
    monkeypatch.setattr(outbox, "TOLD", outbox.BLISTERS)
    monkeypatch.setattr(outbox, "WANTED", outbox.BLISTERS)
    shops = {w.offer.supplier for w in data.watch if w.offer}
    ratings = {s: Rating(90, "excellent", identity=1.0, researched=True) for s in shops}
    days.check(hours=1, ratings=ratings)
    quick = [w for w in data.watch if w.id in days.state.quick and w.offer]
    assert quick and {w.offer.unit for w in quick} <= {"booster_box", "booster_case"}
    assert not any(cloud._shares_a_limit(w) for w in quick)


def test_a_short_pass_reads_only_what_is_awaited(days, data):
    days.check(hours=1)
    shops = {w.offer.supplier for w in data.watch if w.offer}
    ratings = {s: Rating(90, "excellent", identity=1.0, researched=True) for s in shops}
    days.check(hours=1, ratings=ratings)
    before, state, ran = days.files.health.worker, days.state, days.live.ran_at
    assert state.quick
    watches = {w.id: w for w in data.watch}
    for source in state.sources.values():
        source.failures, source.next_run_at = 0, days.now + timedelta(minutes=30)
    for name in state.quick:
        state.sources[name].next_run_at = days.now

    def go(answers, now):
        run = Pass(data, days.live, state, answers, now, dict, patience=1, quick=True)
        run.run()
        Review(run, days.files, make_settings(), ratings).run(False)
        return run

    # Pages that were added since the last whole pass, of a shop's offer and of its shipping.
    added = [next(w.id for w in data.watch if w.id in state.sources and w.offer)]
    added += [next(w.id for w in data.watch if w.id in state.sources and w.supplier)]
    for name in added:
        del state.sources[name]
    site = Answers()
    run = go(site, days.now)
    assert not {str(watches[n].url) for n in added} & set(site.asked)
    assert not state.sources.keys() & set(added)
    assert 0 < len(site.asked) <= 2 * cloud.QUICK_PAGES
    assert max(Counter(httpx.URL(u).host for u in site.asked).values()) <= cloud.QUICK_OF_A_SHOP
    assert set(site.asked) <= {str(watches[n].url) for n in state.quick}
    # It neither shows that the whole passes come, nor hides that they stopped.
    assert (run.live.ran_at, days.files.health.worker) == (ran, before)
    first = next(w for w in run.read if w.kind == "retailer")
    source = state.sources[first.id]
    # Shopify counts all requests from GitHub together, so its shops are asked less often.
    soon = 5 if cloud._shares_a_limit(first) else 3
    assert run.minutes(first) == soon
    assert source.next_run_at == days.now + timedelta(minutes=soon)
    # A shop that refuses is asked less and less, and its page goes back to its own pace.
    waits, now = [], days.now
    for _ in range(6):
        now = max(now, source.next_run_at)
        for name in state.quick:
            state.sources[name].next_run_at = now + 10 * HOUR
        source.next_run_at = now
        state.quick_at = now
        state.quick = [first.id]
        go(Answers(refuse=True), now)
        waits.append((source.next_run_at - now) / timedelta(minutes=1))
    assert waits[0] == 2 * soon and waits == sorted(waits)
    assert waits[-1] <= 2 * first.every_minutes
    # When the short passes stop, a page says its usual interval again.
    late = Pass(data, days.live, state, Answers(), now + 2 * HOUR, dict)
    assert late.minutes(first) > 10


def test_when_shopify_answers_every_awaited_page_is_read(days, data):
    days.check(hours=1)
    state, shops = days.state, [w for w in data.watch if w.id in days.state.sources]
    shops = [w for w in shops if w.offer and "/products/" in str(w.url)]
    shops = [*{w.url.host: w for w in shops}.values()]
    state.quick = [w.id for w in shops[:4]]
    for source in state.sources.values():
        source.next_run_at = days.now + 9 * HOUR
    for name in state.quick:
        source = state.sources[name]
        source.last_status, source.failures = 429, 5
        source.last_attempt_at = days.now - timedelta(minutes=3)

    def go(refuse, patience):
        site = Answers(refuse)
        args = (data, days.live, state, site, days.now, dict)
        Pass(*args, patience=patience, quick=True).run()
        return len(site.asked)

    assert go(refuse=False, patience=1) == 0  # they refused a moment ago
    for name in state.quick:
        state.sources[name].last_attempt_at = days.now - timedelta(minutes=5)
    assert go(refuse=True, patience=1) == 1  # the machine is refused, whatever the page
    assert go(refuse=False, patience=0) == 0  # and the next game knows it already
    for name in state.quick:
        state.sources[name].last_attempt_at = days.now - timedelta(minutes=5)
    pages = {w.url for w in shops[:4]}
    assert go(refuse=False, patience=1) == len(pages)


def test_shopify_takes_no_turn_from_shops_with_a_server_of_their_own(days, data, monkeypatch):
    days.check(hours=1)
    monkeypatch.setattr(cloud, "QUICK_PAGES", 2)
    seen = {w.url.host: w for w in data.watch if w.offer and w.id in days.state.sources}
    shopify = [w.id for w in seen.values() if cloud._shares_a_limit(w)][:4]
    own = [w for w in seen.values() if not cloud._shares_a_limit(w)][:2]
    days.state.quick = [*shopify, *(w.id for w in own)]
    for name in days.state.quick:
        days.state.sources[name].next_run_at = days.now
    site = Answers()
    Pass(data, days.live, days.state, site, days.now, dict, quick=True).run()
    awaited = [url for url in site.asked if not url.endswith("/sitemap.xml")]  # those come after
    assert {str(w.url) for w in own} <= {*awaited} and len(awaited) == 4
    assert site.asked[: len(awaited)] == awaited


def test_slow_shops_cannot_cost_a_short_pass_its_news(days, data, monkeypatch):
    """quick.yml ends a pass that takes too long, and then nothing it read is published."""
    days.check(hours=1)
    own = [w for w in data.watch if w.offer and w.id in days.state.sources]
    own = [w for w in own if not cloud._shares_a_limit(w)]
    host = next(h for h, n in Counter(w.url.host for w in own).items() if n > 1)
    own_pages = {w.url for w in own if w.url.host == host}
    days.state.quick = [w.id for w in own if w.url.host == host]
    days.state.quick += [w.id for w in own if w.url.host != host][:6]
    clock = [0.0]
    monkeypatch.setattr(cloud.time, "monotonic", lambda: clock[0])

    class Slow:
        def __init__(self, seconds, down=""):
            self.asked, self.seconds, self.down = [], seconds, down

        def get(self, url):
            self.asked.append(httpx.URL(url).host)
            clock[0] += self.seconds
            if self.asked[-1] == self.down:
                raise FetchError("could not reach the site (ConnectTimeout)")
            raise Unchanged

    def go(site):
        for source in days.state.sources.values():
            source.next_run_at, source.last_status, source.failures = days.now, 200, 0
        Pass(data, days.live, days.state, site, days.now, dict, quick=True).run()
        return site.asked

    assert len(go(Slow(cloud.QUICK_SECONDS / 2 + 1))) == 2
    assert go(Slow(0)).count(host) == min(len(own_pages), cloud.QUICK_OF_A_SHOP)
    assert go(Slow(0, down=host)).count(host) == 1  # its other page would only wait again


BOX = "shop-oupi"


@pytest.mark.parametrize(("offset", "category"), [(30, "new_preorder"), (-30, "restock")])
def test_reopening_reaches_the_phone_from_one_short_pass(days, data, offset, category):
    """From the shop's page to the message in Discord and the event that the bot sends."""
    days.now += timedelta(hours=6)  # after a reader last saw the page
    watch = next(w for w in data.watch if w.id == BOX)
    product = next(p for p in data.products if p.id == watch.offer.product)
    release = days.now.date() + timedelta(days=offset)
    index = data.products.index(product)
    data.products[index] = product.model_copy(update={"release_date": release})
    ratings = {"oupi": Rating(90, "excellent", identity=1.0, researched=True)}

    def go(availability):
        class Shop:
            def get(self, url):
                if url == str(watch.url):
                    return shop_page("140", availability)
                raise Unchanged

        run = Pass(data, days.live, days.state, Shop(), days.now, dict, quick=bool(days.live))
        days.state.quick = [BOX]
        for source in days.state.sources.values():
            source.next_run_at = days.now
        run.run()
        Review(run, days.files, make_settings(), ratings).run(False)
        days.live, days.now = run.live, days.now + timedelta(minutes=5)
        calls = []

        def answer(request):
            calls.append(json.loads(request.content))
            return httpx.Response(204)

        client = httpx.Client(transport=httpx.MockTransport(answer))
        cloud.notify(run, DISCORD, client, test=False, problems=[], queue=days.files.outbox.events)
        pushed = [e for e in days.files.outbox.events if e.at == run.now and "push" in e.tags]
        return calls, [e for e in pushed if e.key == "offer:oupi/nt-01-en/booster_box"]

    go("OutOfStock")
    assert go("OutOfStock") == ([], [])
    [message], [event] = go("InStock")
    assert event.category == category and event.card["supplier"]["credibility"] == 90
    [shown] = [e for e in message["embeds"] if str(watch.url) in json.dumps(e)]
    said = discord.WORDS["he"]["reopened" if category == "new_preorder" else "restock"]
    assert said in shown["title"] and shown["title"].count("/") == 0


# ---------- Every channel ----------


def push(id="a", **about) -> Event:
    return event(id=id, key=id, tags=["push"], card=None, category="official", **about)


def test_what_is_marked_is_sent_once_and_waits_when_the_channel_is_down(days):
    run, calls, status = days.check(), [], [500]

    def answer(request):
        calls.append(json.loads(request.content))
        return httpx.Response(status[0])

    client = httpx.Client(transport=httpx.MockTransport(answer))
    queue = [push(also=[{"title": WORDS, "url": "https://shop.test/2"}]), event(id="b")]

    def send(queue):
        problems = []
        cloud.notify(run, DISCORD, client, test=False, problems=problems, queue=queue)
        return problems

    run.now = NOW
    assert send(queue) == ["discord: the service answered 500"]
    run.now, status[0], calls[:] = NOW + HOUR, 204, []
    assert send(queue) == [] and send(queue) == []
    [body] = calls
    [embed] = body["embeds"]
    assert "הבוקס חזר" in embed["title"] and "https://shop.test/2" in json.dumps(embed)


def test_what_waited_is_sent_only_if_it_still_holds(days, data):
    run, calls = days.check(hours=1, ratings=GOOD), []

    def answer(request):
        calls.append(json.loads(request.content))
        return httpx.Response(200, json={"id": "77"})

    client = httpx.Client(transport=httpx.MockTransport(answer))
    base = next(o for o in days.files.opportunities.items if o.supplier and o.unit)
    fine = base.model_copy(
        update={"id": "open", "state": "preorder", "credibility": 90, "gates": []}
        | {"verified_at": NOW}
    )
    offers = [
        fine,
        fine.model_copy(update={"id": "closed", "state": "unknown"}),
        fine.model_copy(update={"id": "weak", "credibility": 69}),
    ]
    about = {"url": "https://site.test/#/opportunities?id=closed", "title": WORDS}
    shop = {"id": "x"}
    queue = [
        *(
            push(id, ref=id, supplier=shop, also=[about])
            for id in ("open", "closed", "weak", "gone")
        ),
        push("old", supplier=shop).model_copy(update={"at": NOW - 13 * HOUR}),
        push("official").model_copy(update={"at": NOW - 13 * HOUR}),
    ]
    for e in queue[:4]:
        e.card = {"id": e.ref}
    kept = outbox.still_true(queue, offers, NOW)
    assert [e.id for e in kept] == ["open", "official"] and kept[0].also == []
    assert [e.id for e in outbox.still_true(queue, None, NOW)] == [
        *("open", "closed", "weak", "gone"),
        "official",
    ]

    run.now, run.state.deliveries = NOW + HOUR, []
    run.state.pending["discord"] = ["closed", "old", "lost", "official"]
    cloud.notify(run, DISCORD, client, test=False, problems=[], queue=queue, offers=offers)
    [body] = calls
    assert len(body["embeds"]) == 1 and run.state.pending["discord"] == []
    noted = [(d.result, d.items, d.ids) for d in run.state.deliveries]
    assert noted == [("dead", 3, []), ("sent", 1, ["77"])]


def test_a_burst_never_pushes_out_what_the_owner_must_hear():
    box = Outbox(generated_at=NOW)
    waiting = [push(f"p{n}") for n in range(3)]
    box.add([*waiting, *(event(id=f"q{n}", key=f"q{n}") for n in range(300))], 24 * HOUR, NOW)
    later = NOW + HOUR
    many = [
        event(id=f"n{n}", key=f"n{n}", at=later, tags=["push"], card={"supplier": {"id": f"s{n}"}})
        for n in range(1000)
    ]
    box.add(many, 24 * HOUR, later)
    ids = [e.id for e in box.events]
    pushed = [e for e in box.events if "push" in e.tags]
    assert len(ids) == outbox.MOST and len(pushed) == 3 + MOST_AT_ONCE + 1
    assert ids[:3] == ["p0", "p1", "p2"] and not any(id.startswith("q") for id in ids)
    assert len(pushed[-1].also) == 1000 - MOST_AT_ONCE
    text = discord.event(pushed[-1], "en")["description"]
    assert "and 986 more" in text and "#/changes" in text and len(text) < 4096


@pytest.mark.parametrize(
    ("hour", "last", "due"),
    [
        (5, None, False),
        (6, None, True),  # 08:00 in Israel
        (8, 6, False),
        (9, 6, True),
        (21, 18, True),
        (23, 18, False),  # 01:00 in Israel
    ],
)
def test_the_round_up_comes_every_three_hours_by_day(hour, last, due):
    day = datetime(2026, 12, 24, tzinfo=UTC)
    sent = day.replace(hour=last, minute=20) if last else None
    assert cloud.round_due(day.replace(hour=hour), sent) == due


def test_the_round_up_tells_what_changed_what_is_open_and_what_is_awaited(days, data):
    days.data = sell(data, "skyfox", 4000, "sold_out", checked_at=NOW)
    days.check(hours=1, ratings=GOOD)
    days.data = sell(data, "skyfox", 4000, checked_at=NOW)
    run, bodies = days.check(hours=1, ratings=GOOD), []

    def answer(request):
        bodies.append(json.loads(request.content))
        return httpx.Response(204)

    client = httpx.Client(transport=httpx.MockTransport(answer))
    assert not cloud.send_roundup(run, days.files, GOOD, {}, client)  # no channel
    run.now = NOW.replace(hour=12)
    run.state.round = cloud.Round(sent_at=NOW - HOUR, read=5)
    assert cloud.send_roundup(run, days.files, GOOD, DISCORD, client)
    assert not cloud.send_roundup(run, days.files, GOOD, DISCORD, client)
    [text] = [b["embeds"][0]["description"] for b in bodies]
    assert "🆕 מה חדש" in text and "🟢 פתוח עכשיו" in text and "Skyfox" in text
    assert "One Piece" in text and "אין כרגע בליסטר" in text
    quiet = discord.Roundup(NOW, NOW, 9, 2, [], [], [], [], 0)
    said = discord.roundup(quiet, "en")["description"]
    assert "9 pages" in said and "Nothing new" in said


def test_a_round_up_that_may_have_arrived_is_not_sent_again(days, no_waiting):
    run, calls = days.check(), []

    def answer(request):
        calls.append(request)
        raise httpx.ReadTimeout("late")

    client = httpx.Client(transport=httpx.MockTransport(answer))
    run.now = NOW.replace(hour=12)
    run.state.round = cloud.Round(sent_at=NOW - HOUR)
    with pytest.raises(AlertError):
        cloud.send_roundup(run, days.files, {}, DISCORD, client)
    assert not cloud.send_roundup(run, days.files, {}, DISCORD, client)
    assert len(calls) == 2


def test_another_game_adds_only_what_was_asked_for(days, tmp_path, monkeypatch):
    days.check()
    other = daily.Files.load(tmp_path / "one-piece")
    other.outbox = Outbox(generated_at=NOW, events=[push("p", game="one-piece"), event(id="q")])
    main = days.files.cards
    cards = [
        {
            "id": str(n),
            "game": "one-piece",
            "product": {"unit": unit},
            "supplier": {"credibility": c},
        }
        for n, (unit, c) in enumerate([("blister", 70), ("blister", 69), ("booster_box", 99)])
    ]
    other.cards = main.model_copy(update={"cards": cards})
    monkeypatch.setattr(cloud, "GAME", replace(GAME, id="one-piece"))
    monkeypatch.setattr(outbox, "WANTED", outbox.BLISTERS)
    for _ in range(2):
        cloud.share_with_bot(other, days.directory, NOW)
        both = daily.Files.load(days.directory)
        assert [c["id"] for c in both.cards.cards if c["game"] == "one-piece"] == ["0"]
        assert len(both.cards.cards) == len(main.cards) + 1
        [told] = [e for e in both.outbox.events if e.game == "one-piece"]
        assert told.id == "p" and {*told.tags} == {"push", "one_piece"}


def test_a_card_carries_what_the_price_to_the_door_needs_and_nothing_empty(days, data):
    skyfox = next(s for s in data.suppliers if s.id == "skyfox")
    about = {"url": "https://shop.test/", "checked_at": NOW, "kind": "retailer_page"}
    free = {"to": "NL", "price": None, "from": {"amount": 150, "currency": "EUR"}}
    rate = ShippingRate(**about | free | {"up_to": None, "up_to_kg": None})
    least = MinimumOrder(**about, text="Orders from 5 boxes.", boxes=5)
    duty = ImportDuty(**about, text="Duties are in the price.", paid="included")
    known = skyfox.model_copy(
        update={
            "shipping": skyfox.shipping.model_copy(
                update={"rates": [rate], "minimum_order": least, "usa_duty": duty}
            )
        }
    )
    shops = [known if s.id == "skyfox" else s for s in data.suppliers]
    days.data = sell(data.model_copy(update={"suppliers": shops}), "skyfox", 4000)
    days.check(ratings=GOOD)
    cards = days.files.cards.cards
    mine = next(c for c in cards if c["supplier"]["id"] == "skyfox")
    said = [{"to": "NL", "from": {"amount": 150.0, "currency": "EUR"}}]
    assert mine["shipping"]["rates"] == said and mine["shipping"]["netherlands"] is True
    assert mine["shipping"]["minimum"] == {"boxes": 5}
    assert mine["shipping"]["usa_duty"] == "included"
    assert mine["product"]["holds"][-1]["contains"] == "booster_pack"
    others = [c["shipping"] for c in cards if c is not mine]
    assert all(s.get("minimum") != {} for s in others)
    assert all(s.get("usa_duty", 0) is not None for s in others)
    assert all(s.get("rates") != [] and s.get("netherlands", 0) is not None for s in others)


def test_the_test_message_shows_a_real_offer_of_a_credible_shop(days):
    run = days.check(ratings=GOOD)
    shown = cloud._example(run, days.files, GOOD)
    offers = {o.id: o for o in days.files.opportunities.items}
    assert shown and offers[shown["id"]].state in ("preorder", "in_stock")
    assert outbox.trusted(offers[shown["id"]])
    for offer in offers.values():
        offer.credibility = 69
    assert cloud._example(run, days.files, GOOD) is None


def test_nothing_is_said_of_what_was_not_measured():
    assert health.latency([None, NOW], NOW) is None
    ages = [NOW - timedelta(minutes=m) for m in (10, 20, 30)]
    assert health.latency(ages, NOW).median == 20


# ---------- Sending ----------


def service(*answers):
    left = list(answers)

    def answer(_request):
        status, body = left.pop(0)
        return httpx.Response(status, json=body)

    return httpx.Client(transport=httpx.MockTransport(answer)), left


def test_a_busy_service_is_asked_again_after_the_time_it_names(no_waiting):
    client, left = service((429, {"parameters": {"retry_after": 11}}), (502, {}), (200, {}))
    alerts.configured(DISCORD, client)["discord"](MESSAGE)
    assert (left, no_waiting) == ([], [11.0, alerts.WAITS[1]])


@pytest.mark.parametrize(
    ("answers", "asked"),
    [([(400, {})], 1), ([(429, {"retry_after": 600})], 1), ([(503, {})] * 3, 3)],
)
def test_a_refusal_or_a_long_wait_is_left_for_the_next_pass(no_waiting, answers, asked):
    client, left = service(*answers)
    with pytest.raises(AlertError):
        alerts.configured(DISCORD, client)["discord"](MESSAGE)
    assert not left and len(no_waiting) == asked - 1


@pytest.mark.parametrize(
    ("reviews", "orders", "said"),
    [
        (None, None, "No customer reviews were found"),
        (900, 0, "No reviews of online orders were found"),
        (900, 3, "Few reviews of online orders were found: 3"),
        (900, 40, None),
    ],
)
def test_news_of_a_shop_says_that_nobody_reviewed_it(days, reviews, orders, said):
    days.check()
    shown = next(o for o in days.files.opportunities.items if o.unit == "starter_deck")
    offer = shown.model_copy(
        update={"credibility": 74, "gates": [], "state": "preorder", "route": "direct"}
    )
    shop = {"id": offer.supplier, "name": "Shop", "credibility": 74}
    shop |= {"reviews": reviews, "order_reviews": orders}
    about = {"kind": "new_supplier", "supplier": offer.supplier, "id": "s"}
    fresh = item(**about, title=Text(en="New shop: Shop", he="חנות חדשה: Shop"))
    waits = event(id="q", key=f"new_supplier:supplier:{offer.supplier}", ref=offer.supplier)
    for found, queue in (([fresh], []), ([], [waits])):
        [told] = build(
            found, [], [offer], None, card=lambda o: {}, shops={offer.supplier: shop},
            label=lambda o: WORDS, page=lambda o: "https://site.test", now=NOW, queue=queue,
        )  # fmt: skip
        assert "push" in told.tags
        if said:
            assert told.title.en.endswith(f". {said}") and "ביקורות" in told.title.he
        else:
            assert "review" not in told.title.en


@pytest.mark.parametrize("gate", sorted(DANGERS))
def test_what_is_dangerous_is_never_pushed(days, gate):
    days.check()
    shown = next(o for o in days.files.opportunities.items if o.unit == "booster_box")
    good = {"credibility": 90, "state": "in_stock", "route": "direct", "gates": []}
    assert trusted(shown.model_copy(update=good))
    assert not trusted(shown.model_copy(update=good | {"gates": [gate]}))


@pytest.mark.parametrize(("hours", "open_"), [(23, True), (25, False), (24 * 7, False)])
def test_a_list_of_what_can_be_ordered_names_only_what_was_read_within_a_day(days, hours, open_):
    run = days.check(hours=1, ratings=GOOD)
    base = next(o for o in days.files.opportunities.items if o.supplier and o.unit in outbox.WANTED)
    about = {"state": "preorder", "credibility": 90, "gates": [], "route": "direct"}
    about |= {"identity": None, "verified_at": NOW - hours * HOUR}
    offer = base.model_copy(update=about)
    line = {"title": WORDS, "url": f"https://site.test/#/opportunities?id={offer.id}"}
    waits = [
        push("offer", ref=offer.id).model_copy(update={"card": {"id": offer.id}}),
        push("shop", ref=offer.supplier, supplier={"id": offer.supplier}),
        push("rest", also=[line]).model_copy(update={"key": "rest"}),
    ]
    waits[1].category = "new_supplier"
    assert outbox.can_order(offer, NOW) is open_
    assert len(outbox.still_true(waits, [offer], NOW)) == (3 if open_ else 0)
    opened = item(kind="box_offer", ref=offer.id, supplier=offer.supplier, unit=offer.unit)
    shops = {offer.supplier: {"id": offer.supplier, "credibility": 90}}
    asked = ("new_preorder", [opened], offer, shops, [], NOW)
    assert outbox.wanted(*asked) is open_
    days.files.opportunities.items = [offer]
    days.files.outbox.events = waits[:1]
    days.files.outbox.events[0].card = {"id": offer.id, "supplier": {"id": "x"}}
    found = cloud._news_since(days.files, NOW - HOUR, NOW)
    assert bool(found) is open_
    assert bool(cloud._at_credible_shops(days.files, outbox.WANTED, run.now)[0]) is open_


def test_a_line_of_a_list_says_that_the_price_is_only_a_deposit(days):
    days.check(hours=1, ratings=GOOD)
    card = next(c for c in days.files.cards.cards if c["price"]["ils"])
    for kind, said in (("deposit", True), ("full", False)):
        shown = card | {"price": card["price"] | {"kind": kind}}
        assert ("deposit only" in discord._line(shown, "en")) is said
        assert ("מקדמה בלבד" in discord._line(shown, "he", ships=True)) is said


def by_other_rules(monkeypatch) -> None:
    monkeypatch.setattr("ntintel.review.rules.marks", lambda: "others")


@pytest.mark.parametrize("known", [True, False])
def test_what_only_our_own_rules_moved_is_kept_and_is_news_to_nobody(
    days, data, monkeypatch, known
):
    days.data = sell(data, "skyfox", 4000)
    days.check(hours=1, ratings=dict.fromkeys(GOOD, Rating(60, "fair", identity=1.0)))
    if known:
        by_other_rules(monkeypatch)
    else:  # files of a version that did not write its rules down
        days.state.rules, days.state.records = None, {}
    said = len(days.files.outbox.events)
    run = days.check(hours=1, ratings=GOOD)
    [score] = [c for c in days.files.changes.items if (c.ref, c.field) == ("skyfox", "credibility")]
    assert (score.before, score.after, score.rules) == ("60", "84", True)
    assert (score.importance, score.method) == ("low", "calculation")
    tiers = [c for c in days.files.changes.items if c.field == "tier"]
    assert tiers and all(c.rules and c.method == "calculation" for c in tiers)
    assert {i.kind for i in run.found} <= {"daily_report"}
    assert {e.category for e in days.files.outbox.events[said:]} <= {"digest"}
    assert not any(o.tier_changed for o in days.files.opportunities.items)
    # From the next pass on, what happens is news again.
    assert days.check(hours=1, ratings=GOOD).found == []
    days.data = sell(data, "skyfox", 3000)
    assert "Got cheaper" in shop_news(days)


def test_what_happened_in_the_same_pass_as_new_rules_is_still_told(days, data, monkeypatch):
    days.data = sell(data, "skyfox", 4000, "sold_out")
    days.check(hours=1, ratings=GOOD)
    by_other_rules(monkeypatch)
    days.data = sell(data, "skyfox", 4000)
    assert shop_news(days) == ["Pre-order open again"]
    assert [e.category for e in pushes(days, "skyfox")] == ["new_preorder"]


def test_a_shop_that_our_own_rules_made_credible_is_not_told_later_either(days, data, monkeypatch):
    days.data = sell(data, "skyfox", 4000)
    days.check(hours=1, ratings={})
    now = days.files.outbox.generated_at
    shop = next(o.supplier for o in days.files.opportunities.items if o.supplier == "skyfox")
    added = event(id="n", key=f"new_supplier:{shop}", ref=shop, at=now, card=None)
    days.files.outbox.events.append(added)
    by_other_rules(monkeypatch)
    for _ in range(2):
        days.check(hours=1, ratings=GOOD)
        assert not [e for e in days.files.outbox.events if e.key.startswith("credible:")]
    assert days.state.raised == [shop]


def test_a_change_of_a_rule_or_of_a_weight_is_noticed(monkeypatch):
    before = rules.marks()
    assert rules.marks.__wrapped__() == before
    monkeypatch.setattr(rules, "VERSION", rules.VERSION + 1)
    assert rules.marks.__wrapped__() != before
    monkeypatch.undo()
    monkeypatch.setattr(rules, "CODE", rules.CODE[1:])
    assert rules.marks.__wrapped__() != before


def test_a_card_says_what_holds_the_offer_back(days):
    """R3-2: the bot told a follower of a price that nobody should believe yet as a bargain."""
    days.check()
    items = days.files.opportunities.items
    deck = cards.Deck(days.data, {}, {}, items[0].verified_at, {})
    for gate in cards.HOLDS:
        held = items[0].model_copy(update={"gates": ["israel_no", gate]})
        assert deck.card(held)["held"] == gate
    assert "held" not in deck.card(items[0].model_copy(update={"gates": ["israel_no"]}))
    assert {*cards.HOLDS} == SHOP_DANGERS | {"price_too_low"}
