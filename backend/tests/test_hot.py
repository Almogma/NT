"""What makes an offer hot, one missing check at a time, and what is told about it."""

from datetime import timedelta

import pytest
from pinned import pinned
from test_daily import NOW, OFFER, RATES, Days, edit_offer, make_settings

from ntintel import alerts, opportunities
from ntintel.agent import Thresholds
from ntintel.alerts import Settings, fits
from ntintel.cloud import credibility_ratings
from ntintel.dataset import AllocationTerms, Checkout, Money, ReviewTheme, Term, read_dataset
from ntintel.opportunities import Opportunities, Ranking, Rating
from ntintel.sites import Sites

SURE = {"nosolomerch": Rating(92, "excellent", identity=1.0, researched=True)}
MSRP = 150  # near what the other shops ask, or a price below it would be too low
TITLE = "Naruto Card Game Booster Box NT-01 English"


def edit(data, name: str, match, **fields):
    rows = [r.model_copy(update=fields) if match(r) else r for r in getattr(data, name)]
    return data.model_copy(update={name: rows})


def shop(data, **fields):
    return edit(data, "suppliers", lambda s: s.id == "nosolomerch", **fields)


def ship(data, status: str, **fields):
    supplier = next(s for s in data.suppliers if s.id == "nosolomerch")
    proof = supplier.claims[0].model_copy(update={"checked_at": NOW - timedelta(days=1)})
    about = {"status": status, "evidence": [proof]}
    return shop(data, shipping=supplier.shipping.model_copy(update=about), **fields)


def official(data, amount: float | None, **update):
    """Bandai publishes prices by the pack. Here it does so for the box."""
    [pack] = [r for r in data.msrp if (r.product, r.region) == ("nt-01-en", "global")]
    price = Money(amount=amount, currency="EUR") if amount else None
    others = [r for r in data.msrp if r is not pack]
    box = pack.model_copy(update={"unit": "booster_box", "price": price})
    return data.model_copy(update={"msrp": [*others, box], **update})


def with_terms(data):
    supplier = next(s for s in data.suppliers if s.id == "nosolomerch")
    refund = Term(**supplier.claims[0].model_dump(), topic="refund")
    return shop(data, terms=[refund])


def reviewed(data, rating: float = 4.8, count: int = 300):
    record = next(c for c in data.credibility if c.supplier == "nosolomerch")
    page = record.reviews[0].model_copy(
        update={"rating": rating, "scale": 5, "count": count, "themes": []}
    )
    return edit(data, "credibility", lambda c: c is record, reviews=[page])


@pytest.fixture(scope="module")
def data():
    """The real dataset, with one shop made perfect: 30% below an official price of EUR 150."""
    data = edit_offer(
        pinned(read_dataset()),
        price=Money(amount=105, currency="EUR"),
        state="preorder",
        quantity=24,
        title=TITLE,
        checked_at=NOW - timedelta(hours=2),
    )
    data = allocated(data, "retailer_confirmed")
    return with_terms(ship(reviewed(official(data, MSRP)), "confirmed", accepts_paypal=True))


def rank(data, now=NOW, limits: dict | None = None, **about):
    settings = make_settings()
    settings.thresholds = Thresholds(**(limits or {}))
    about = {"rates": RATES, "ratings": SURE, **about}
    found = Ranking(data, settings, now, **about).rank()
    return next(o for o in found.items if o.id == OFFER), found


def ids(said) -> set[str]:
    return {s.id for s in said}


def test_everything_proven_makes_an_offer_super_hot(data):
    item, ranked = rank(data)
    assert (item.tier, item.gates, item.route) == ("super_hot", [], "direct")
    assert all(c.passed for c in item.checks) and len(item.checks) == 11
    assert item.score >= 90
    assert {"below_msrp", "ships_to_israel", "good_reviews", "credible"} <= ids(item.reasons)
    assert "shipping_cost_unknown" in ids(item.limits)
    assert (item.premium, item.prices.multiplier) == (-30.0, 0.7)
    assert ranked.counts["super_hot"] == 1
    assert ranked.items[0] is item


UNSURE = Rating(92, "excellent", identity=None, researched=True)
BREAKS = {
    "identity_unverified": lambda d: (d, {"ratings": {"nosolomerch": UNSURE}}, "interesting"),
    "supplier_low": lambda d: (d, {"ratings": {"nosolomerch": Rating(40, "x")}}, "check"),
    "supplier_unrated": lambda d: (d, {"ratings": {}}, "check"),
    "few_reviews": lambda d: (reviewed(d, count=4), {}, "interesting"),
    "weak_reviews": lambda d: (reviewed(d, rating=3.1), {}, "interesting"),
    "not_orderable": lambda d: (edit_offer(d, state="announced"), {}, "standard"),
    "state_unknown": lambda d: (edit_offer(d, state="unknown"), {}, "check"),
    "no_price": lambda d: (edit_offer(d, price=None), {}, "standard"),
    "no_msrp": lambda d: (official(d, None, estimates=[]), {}, "standard"),
    "not_attractive": lambda d: (official(d, 90), {}, "interesting"),
    "israel_no": lambda d: (ship(d, "no"), {}, "interesting"),
    "israel_unconfirmed": lambda d: (ship(d, "international_unconfirmed"), {}, "interesting"),
    "israel_old_proof": lambda d: (d, {"now": NOW + timedelta(days=30)}, "check"),
    "supplier_high_risk": lambda d: (shop(d, status="high_risk"), {}, "check"),
    "not_recent": lambda d: (d, {"now": NOW + timedelta(hours=40)}, "interesting"),
    "stale": lambda d: (d, {"now": NOW + timedelta(days=9)}, "check"),
}


@pytest.mark.parametrize("gate", BREAKS)
def test_one_missing_check_is_enough_and_is_named(data, gate):
    broken, about, tier = BREAKS[gate](data)
    item, _ = rank(broken, **about)
    assert gate in item.gates
    assert item.tier == ("needs_verification" if tier == "check" else tier)
    # The offer is excellent otherwise, so only the check can have stopped it.
    assert item.tier not in opportunities.HOT


@pytest.mark.parametrize("gate", ["terms_unread", "small_unit"])
def test_some_checks_bar_only_the_highest_class(data, gate):
    if gate == "terms_unread":
        item, ranked = rank(shop(data, terms=[]))
    else:
        ref = OFFER
        single = edit(
            data,
            "offers",
            lambda o: OFFER == f"offer:{o.supplier}/{o.product}/{o.unit}",
            unit="premium",
        )
        settings = make_settings()
        ranked = Ranking(single, settings, NOW, rates=RATES, ratings=SURE).rank()
        item = next(o for o in ranked.items if o.id == ref.replace("booster_box", "premium"))
        assert gate in item.gates and item.tier != "super_hot"
        return
    assert (item.tier, item.gates) == ("hot", [gate])
    assert gate not in {b.gate for b in ranked.blockers}


def test_a_low_price_does_not_make_up_for_an_unknown_seller(data):
    item, _ = rank(edit_offer(data, price=Money(amount=98, currency="EUR")), ratings={})
    assert (item.tier, item.promising) == ("needs_verification", True)


def test_cheaper_than_inflated_sellers_is_not_cheap(data):
    dear = official(data, 40)  # 75% above Bandai's price, and still below every other seller
    item, _ = rank(dear)
    assert item.market_gap < 0
    assert (item.tier in opportunities.HOT, "not_attractive" in item.gates) == (False, True)
    assert "above_msrp" in ids(item.limits)


@pytest.mark.parametrize("country", ["ES", "US"])
def test_a_warehouse_is_never_called_shipping_to_israel(data, country):
    """A shop anywhere that ships to the USA reaches it, by the owner's rule."""
    known = next(s for s in data.suppliers if s.id == "nosolomerch").shipping
    usa = known.usa.model_copy(update={"answer": "yes"}) if country == "ES" else None
    data = shop(data, shipping=known.model_copy(update={"usa": usa}))
    abroad = ship(data, "no", country=country)
    item, _ = rank(abroad)
    assert (item.tier, item.route) == ("hot_forwarding", "us_forwarding")
    assert "forwarding_only" in ids(item.limits)
    assert "ships_to_israel" not in ids(item.reasons)
    assert next(c for c in item.checks if c.id == "israel").passed is False


def test_an_estimate_can_make_an_offer_hot_but_never_super_hot(data):
    # EUR 90 beside One Piece's launch price and 15%, about $116.
    unpriced = official(edit_offer(data, price=Money(amount=90, currency="EUR")), None)
    item, _ = rank(unpriced)
    assert (item.tier, item.gates, item.score >= 90) == ("hot", ["msrp_estimated"], True)
    assert (item.premium, item.prices.estimate_premium) == (None, -15.9)
    assert {"below_estimate"} == {i for i in ids(item.reasons) if "msrp" in i or "estim" in i}
    assert "msrp_estimated" in ids(item.limits)
    assert rank(unpriced, limits={"estimate_allows": "super_hot"})[0].tier == "super_hot"
    refused = rank(unpriced, limits={"estimate_allows": "interesting"})[0]
    assert (refused.tier, "no_msrp" in refused.gates) == ("interesting", True)
    assert rank(data)[0].prices.estimate is None  # Bandai's own price always comes first


def test_an_earlier_price_is_kept_and_another_currency_is_no_change(data):
    dearer = edit_offer(data, price=Money(amount=150, currency="EUR"))
    before = rank(dearer)[1]
    item, ranked = rank(data, before=before)
    assert (item.prices.previous.minor, item.prices.previous.percent) == (15000, -30.0)
    assert "price_drop" in ids(item.reasons)
    later, _ = rank(data, NOW + timedelta(hours=1), before=ranked)
    assert later.prices.previous == item.prices.previous
    assert later.prices.lowest_minor == 10500
    dollars = edit_offer(data, price=Money(amount=100, currency="USD"))
    assert rank(dollars, before=ranked)[0].prices.previous is None


def test_a_file_from_before_the_new_classes_can_be_read(data):
    old = rank(data)[1].model_dump(mode="json")
    for item in old["items"]:
        for name in ("checks", "reasons", "limits", "prices", "route"):
            del item[name]
        item["tier"] = "watch"
        item["factors"] = [{"id": "market", "weight": 5, "earned": 1}]
    before = Opportunities.model_validate(old)
    assert {o.tier for o in before.items} == {"standard"}
    assert rank(data, before=before)[0].tier == "super_hot"


# ---------- Messages ----------


@pytest.fixture
def days(data, tmp_path):
    days = Days(data, tmp_path)
    # A shop without a monitored page: what counts here is what research writes.
    days.data = data.model_copy(update={"watch": []})
    return days


def told(run) -> list[tuple[str, str]]:
    return [(i.kind, i.tier) for i in run.found if i.kind in ("opportunity", "opportunity_lost")]


def fresh(days, data):
    days.data = edit_offer(data, checked_at=days.now).model_copy(update={"watch": []})


def test_a_hot_offer_is_told_once_with_its_reasons_and_its_end_too(days, data):
    closed = edit_offer(data, state="sold_out")
    fresh(days, closed)
    days.check(hours=1, ratings=SURE)
    fresh(days, data)
    run = days.check(hours=1, ratings=SURE)
    assert told(run) == [("opportunity", "super_hot")]
    [news] = [i for i in run.found if i.kind == "opportunity"]
    assert news.url.startswith("https://almogma.github.io/NT/#/opportunities?id=offer%3A")
    for words in ("105.00", "30%", "92", "לישראל: מאושר", "עלות המשלוח: לא ידועה"):
        assert words in news.details.he
    change = next(c for c in days.files.changes.items if c.field == "tier")
    assert (change.after, change.importance) == ("super_hot", "critical")

    fresh(days, closed)
    run = days.check(hours=1, ratings=SURE)
    assert told(run) == [("opportunity_lost", "expired")]
    change = next(c for c in days.files.changes.items if c.field == "tier")
    assert (change.because, change.importance) == (["not_orderable"], "high")
    # Back and gone again within a day: nothing more to say.
    for state in (data, closed):
        fresh(days, state)
        assert told(days.check(hours=1, ratings=SURE)) == []
    days.now += timedelta(hours=24)
    fresh(days, data)
    assert told(days.check(ratings=SURE)) == [("opportunity", "super_hot")]


def test_an_offer_nobody_verifies_loses_its_class_by_itself(days, data):
    fresh(days, data)
    days.check(hours=40, ratings=SURE)
    days.check(ratings=SURE)
    item = next(o for o in days.files.opportunities.items if o.id == OFFER)
    assert item.tier == "interesting"
    assert item.tier_changed.because == ["not_recent"]


def test_rules_may_ask_for_what_the_ranking_knows(days, data):
    fresh(days, edit_offer(data, state="sold_out"))
    days.check(hours=1, ratings=SURE)
    fresh(days, data)
    run = days.check(hours=1, ratings=SURE)
    [news] = [i for i in run.found if i.kind == "opportunity"]

    def fits(**rule) -> bool:
        return alerts.fits(news, alerts.Rule(**rule), "telegram", lambda: RATES)

    assert fits(tiers=["super_hot"], min_credibility=90, min_reviews=100, min_rating=4.5)
    assert fits(ships_to_israel=True, paypal=True, min_quantity=24)
    assert not fits(tiers=["hot"])
    assert not fits(min_credibility=95)
    assert not fits(min_quantity=25)
    news.reviews = None
    assert not fits(min_reviews=1)
    body = alerts.compose([news], "en", {}).body
    assert "Ships to Israel: confirmed" in body


def test_limits_must_rise():
    with pytest.raises(ValueError, match="rise"):
        Thresholds(hot=95, super_hot=90)


def test_an_unsafe_website_keeps_its_offers_out_of_hot(data):
    def ratings(check: str):
        seen = {"id": check, "result": "failed", "text": "-", "text_he": "-", "checked_at": NOW}
        record = {"result": "failed", "listed": False, "checked_at": NOW, "conditions": []}
        record |= {"url": None, "checks": [seen | {"url": "https://example.com/proof"}]}
        sites = Sites(generated_at=NOW, suppliers={"nosolomerch": record})
        return credibility_ratings(data, NOW, sites)["nosolomerch"]

    warned = ratings("phishing_lists")
    assert warned.severe == "https://example.com/proof"
    rated = Rating(92, "excellent", identity=1.0, researched=True, severe=warned.severe)
    item, _ = rank(data, ratings={"nosolomerch": rated})
    assert (item.tier, item.gates) == ("needs_verification", ["supplier_high_risk"])
    # A young address calls for care and proves nothing against a shop.
    assert ratings("domain_age").severe is None


# ---------- What a person saw in the cart ----------


def cart(data, *facts: tuple[str, str], supplier: str = "nosolomerch", at=NOW):
    seen = {
        "url": "https://nosolomerch.com/cart",
        "checked_at": at,
        "kind": "retailer_page",
        "text": "Seen in the cart.",
        "text_he": "נראה בעגלה.",
    }
    record = Checkout.model_validate(
        {
            "supplier": supplier,
            "product": "nt-01-en",
            "unit": "booster_box",
            "facts": [
                {"fact": name, "answer": answer, "method": "cart", "source": seen}
                for name, answer in facts
            ],
        }
    )
    return data.model_copy(update={"checkouts": [record]})


def test_a_cart_nobody_tried_is_said_and_lowers_nothing(data):
    item, _ = rank(data)
    assert item.purchase.stage == "available"
    assert "checkout_unverified" in ids(item.limits)
    checked, _ = rank(cart(data, ("add_to_cart", "yes"), ("ships_to_israel", "yes")))
    assert checked.purchase.stage == "shipping"
    assert "shipping_verified" in ids(checked.reasons)
    assert "checkout_unverified" not in ids(checked.limits)
    assert (item.tier, item.score) == (checked.tier, checked.score) == ("super_hot", item.score)


def test_a_cart_that_refuses_is_not_open_for_orders(data):
    item, _ = rank(cart(data, ("add_to_cart", "no")))
    assert "not_orderable" in item.gates
    assert item.tier == "standard"
    assert "cart_refused" in ids(item.limits)


def test_within_a_class_the_offer_that_was_tried_comes_first(data):
    twins = {}
    for name in ("suppliers", "offers", "credibility", "allocations"):
        field = "id" if name == "suppliers" else "supplier"
        rows = getattr(data, name)
        same = [r for r in rows if getattr(r, field) == "nosolomerch"]
        twins[name] = [*rows, *(r.model_copy(update={field: "twin"}) for r in same)]
    both = data.model_copy(update=twins)
    ratings = SURE | {"twin": Rating(80, "good", identity=1.0, researched=True)}
    twin = "offer:twin/nt-01-en/booster_box"

    def order(data) -> list[str]:
        _, found = rank(data, ratings=ratings)
        return [o.id for o in found.items if o.id in (OFFER, twin)]

    assert order(both) == [OFFER, twin]
    assert order(cart(both, ("add_to_cart", "yes"), supplier="twin")) == [twin, OFFER]


def test_what_the_cart_showed_is_kept_as_evidence(days, data):
    days.data = cart(data, ("add_to_cart", "yes"))
    days.check(hours=1)
    facts = days.files.evidence.records["opportunity", OFFER].facts
    [reading] = facts["checkout/add_to_cart"]
    assert (reading.value, reading.seen_in, reading.method) == ("yes", "cart", "research")


# ---------- Whether the goods will come ----------


def allocated(data, basis: str, **answers: str):
    source = {
        "url": "https://nosolomerch.com/terms",
        "checked_at": NOW,
        "kind": "official_statement",
        "text": "What the store says.",
        "text_he": "מה שהחנות אומרת.",
    }
    said = {"basis": basis, **answers}
    names = ("basis", "guaranteed", "reducible", "refund_if_cut", "cancellation", "deposit")
    row = AllocationTerms.model_validate(
        {"supplier": "nosolomerch", "products": None}
        | {n: {"value": said[n], "source": source} if n in said else None for n in names}
    )
    return data.model_copy(update={"allocations": [row]})


def complained(data, reports: str):
    record = next(c for c in data.credibility if c.supplier == "nosolomerch")
    theme = ReviewTheme(
        topic="preorder",
        direction="negative",
        reports=reports,
        cards=True,
        latest=f"{NOW:%Y-%m}",
        text="Orders were cancelled.",
        text_he="הזמנות בוטלו.",
    )
    page = record.reviews[0].model_copy(update={"themes": [theme]})
    return edit(data, "credibility", lambda c: c is record, reviews=[page])


def test_an_advertised_number_is_not_an_allocation(data):
    listed = edit_offer(data.model_copy(update={"allocations": []}), state="in_stock")
    item, _ = rank(listed)  # 24 "in stock", half a year before the release
    assert (item.tier, item.gates) == ("needs_verification", ["stock_before_release"])
    parts = {f.id: f.earned for f in item.factors}
    assert (item.quantity, parts["quantity"]) == (24, None)
    assert "quantity" not in ids(item.reasons)
    assert "stock_before_release" in ids(item.limits)

    sure, _ = rank(allocated(edit_offer(data, state="preorder"), "retailer_confirmed"))
    assert {f.id: f.earned for f in sure.factors}["quantity"] == 5
    assert {"allocation_confirmed", "quantity"} <= ids(sure.reasons)
    assert sure.credibility == item.credibility  # the two are never mixed


def test_an_unconfirmed_allocation_is_said_and_is_never_hot(data):
    item, _ = rank(allocated(data, "depends_on_distributor", reducible="yes"))
    assert (item.tier, item.gates) == ("interesting", ["allocation_low"])
    assert {"allocation_unconfirmed", "allocation_terms"} <= ids(item.limits)


def test_only_several_broken_preorders_keep_an_offer_from_being_hot(data):
    one, _ = rank(complained(data, "one"))
    assert one.tier in opportunities.HOT
    assert "preorders_broken" in ids(one.limits)
    several, _ = rank(complained(data, "several"))
    assert several.tier == "needs_verification"
    assert "preorders_broken" in several.gates
    assert ids(several.limits) >= {"preorders_broken"}


def test_what_a_store_says_of_its_allocation_is_kept_as_evidence(days, data):
    days.data = allocated(data, "expected")
    days.check(hours=1)
    facts = days.files.evidence.records["supplier", "nosolomerch"].facts
    assert facts["allocation_terms/basis"][0].url == "https://nosolomerch.com/terms"


# ---------- Whether the price is that of the product ----------


def test_a_deposit_is_never_measured_as_a_price(data):
    item, _ = rank(edit_offer(data, price_kind="deposit", price=Money(amount=9, currency="EUR")))
    assert item.gates == ["not_comparable"]
    assert item.tier not in opportunities.HOT
    assert (item.premium, item.prices.msrp, item.prices.landed) == (None, None, None)
    assert "price_is_deposit" in ids(item.limits)
    assert not {"below_msrp", "lowest_credible"} & ids(item.reasons)


def test_a_title_of_another_package_is_not_compared(data):
    fits, _ = rank(edit_offer(data, title=TITLE))
    assert (fits.tier, fits.identity.comparable) == ("super_hot", True)
    other, _ = rank(edit_offer(data, title="Naruto Card Game Booster Case NT-01 English"))
    assert other.gates == ["not_comparable"]
    assert "unit_mismatch" in ids(other.identity.warnings)
    assert "listing_mismatch" in ids(other.limits)


def test_a_price_far_too_low_is_doubted_aloud(data):
    item, _ = rank(edit_offer(data, title=TITLE, price=Money(amount=20, currency="EUR")))
    assert "price_low" in ids(item.identity.warnings)
    assert "listing_unclear" in ids(item.limits)


def test_other_sellers_are_not_compared_with_a_deposit(data):
    shops = [o for o in data.offers if (o.product, o.unit) == ("nt-01-en", "booster_box")]
    paid = [o for o in shops if o.price and o.supplier != "nosolomerch"]
    before, _ = rank(data)
    cheap = {"price": Money(amount=1, currency="EUR"), "price_kind": "deposit"}
    changed, _ = rank(edit(data, "offers", lambda o: o in paid, **cheap))
    assert before.market_gap is not None
    assert changed.market_gap is None


def test_a_good_price_at_a_credible_shop_is_told_once_until_it_gets_better(days, data):
    def good(state) -> list[str]:
        fresh(days, state)
        run = days.check(hours=1, ratings=SURE)
        return [i.details.he for i in run.found if i.kind == "good_price"]

    # Too few reviews to be hot, whatever the price.
    few = reviewed(data, count=4)
    assert good(edit_offer(few, state="sold_out")) == []
    [text] = good(few)
    assert "30% מתחת למחיר הייחוס" in text and "nosolomerch.com" in text
    assert good(few) == []
    assert len(good(edit_offer(few, price=Money(amount=98, currency="EUR")))) == 1
    assert good(few) == []  # dearer again
    assert good(edit_offer(few, state="sold_out")) == []
    assert len(good(few)) == 1  # it came back


@pytest.mark.parametrize(
    "change",
    [
        lambda d: edit_offer(d, price=Money(amount=175, currency="EUR")),  # like the others
        lambda d: ship(d, "no"),
        lambda d: edit_offer(d, state="announced"),
        lambda d: edit_offer(d, unit="starter_deck"),
        lambda d: edit_offer(d, checked_at=NOW - timedelta(hours=7)),
    ],
)
def test_what_is_not_a_good_price(days, data, change):
    few = reviewed(data, count=4)
    fresh(days, edit_offer(few, state="sold_out"))
    days.check(hours=0, ratings=SURE)
    fresh(days, few)
    days.data = change(days.data)
    run = days.check(ratings=SURE)
    assert "good_price" not in {i.kind for i in run.found}


def test_without_rules_only_good_offers_are_sent(days, data):
    few = reviewed(data, count=4)
    fresh(days, edit_offer(few, state="sold_out"))
    days.check(hours=1, ratings=SURE)
    fresh(days, few)
    run = days.check(hours=1, ratings=SURE)
    rules = Settings().rules
    sent = {i.kind for i in run.found if any(fits(i, r, "telegram", dict) for r in rules)}
    assert sent <= {"opportunity", "good_price", "case_offer", "box_offer"} and "good_price" in sent
