"""Warning signs, the seven scores of a supplier, honest health, and the command center's file."""

import json
import re
from datetime import date, timedelta
from pathlib import Path
from typing import get_args

import pytest
from pinned import SAMPLES, pinned
from test_daily import NOW, OFFER, RATED, Days, edit_offer

from ntintel import grade, guard, intel
from ntintel.cloud import gather_intelligence
from ntintel.connectors import OPEN
from ntintel.dataset import Finding, Payment, ReviewTheme, Risk, read_dataset
from ntintel.dimensions import DIMENSIONS, dimensions
from ntintel.health import Channel
from ntintel.history import Change
from ntintel.items import Text
from ntintel.operations import BotDelivery, Collected, Kept, operations
from ntintel.risks import Signal, serious, signals
from ntintel.rules import rules
from ntintel.trust import Flag

SHOP = "nosolomerch"
GRADE = Path(grade.__file__).read_text()
PAGE = {"url": "https://page.test/", "checked_at": NOW, "text": "Said.", "text_he": "נאמר."}


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def shop(data):
    """A shop with nothing on record but one review page that says nothing."""
    supplier = next(s for s in data.suppliers if s.id == SHOP)
    record = next(c for c in data.credibility if c.supplier == SHOP)
    page = record.reviews[0].model_copy(
        update={"rating": 4.5, "scale": 5, "count": 100, "one_star_percent": 4, "themes": []}
    )
    return (
        supplier.model_copy(update={"risks": [], "terms": [], "links": []}),
        record.model_copy(update={"risks": [], "findings": [], "reviews": [page]}),
    )


def risk(rule: str, severity: int, kind="third_party_report") -> Risk:
    return Risk(rule=rule, severity=severity, kind=kind, **PAGE)


def theme(topic: str, reports: str) -> ReviewTheme:
    return ReviewTheme(topic=topic, direction="negative", reports=reports, text="a", text_he="א")


def found(shop, *risks: Risk, themes=(), changes=(), **supplier) -> dict:
    who, record = shop
    page = record.reviews[0].model_copy(update={"themes": [*themes]})
    record = record.model_copy(update={"risks": [*risks], "reviews": [page]})
    who = who.model_copy(update=supplier)
    return {s.id: s for s in signals(who, record, [], changes, None, NOW)}


def test_what_a_sign_proves_depends_on_who_says_it(shop):
    signs = found(
        shop,
        risk("undelivered_orders", 4),
        risk("fraud_report_unconfirmed", 3),
        risk("cancellation_fee", 2, "retailer_page"),
        themes=[theme("delivery", "one")],
    )
    assert {name: s.category for name, s in signs.items() if s.id != "refund_terms_unread"} == {
        "undelivered_orders": "allegation",
        "fraud_report_unconfirmed": "allegation",
        "cancellation_fee": "confirmed_fact",
    }
    assert signs["undelivered_orders"].review and signs["fraud_report_unconfirmed"].review
    assert not signs["cancellation_fee"].review

    several = found(shop, risk("undelivered_orders", 4), themes=[theme("delivery", "several")])
    assert several["undelivered_orders"].category == "verified_complaint"
    # Several buyers who complain of something else confirm nothing.
    other = found(shop, risk("undelivered_orders", 4), themes=[theme("refund", "several")])
    assert other["undelivered_orders"].category == "allegation"


def paid_by(method: str) -> Payment:
    return Payment(method=method, evidence={"kind": "retailer_page", **PAGE})


def test_a_program_only_suspects(shop):
    bank = {"payments": [paid_by("bank_transfer")], "accepts_paypal": None}
    sign = found(shop, **bank)["unprotected_payment"]
    assert (sign.category, sign.review, sign.url) == ("automated_indicator", True, PAGE["url"])
    # Somebody already wrote it down, so it is not told twice.
    known = found(shop, risk("irreversible_payment_only", 3, "retailer_page"), **bank)
    assert "unprotected_payment" not in known
    assert "unprotected_payment" not in found(shop, payments=[paid_by("card")])


def paying(before: str, after: str, days: int = 1) -> Change:
    return Change(
        id="x", at=NOW - timedelta(days=days), record="supplier", ref=SHOP, field="payments",
        before=before, after=after, title=Text(en="", he=""), url="https://page.test/pay",
    )  # fmt: skip


def test_a_safe_way_to_pay_that_is_gone_is_told_and_a_new_one_is_not(shop):
    bank = {"payments": [paid_by("bank_transfer")], "accepts_paypal": None}
    lost = [paying("card, paypal", "bank_transfer")]
    assert found(shop, changes=lost, **bank)["safe_payment_gone"].value == "card, paypal"
    learned = [paying("bank_transfer", "bank_transfer, crypto")]
    assert "safe_payment_gone" not in found(shop, changes=learned, **bank)
    old = [paying("card", "bank_transfer", days=rules().risks.term_change_days + 1)]
    assert "safe_payment_gone" not in found(shop, changes=old, **bank)


def test_a_young_address(shop):
    who, record = shop

    def since(day: date) -> dict:
        finding = Finding(
            topic="domain", direction="supports", since=day, kind="third_party_report", **PAGE
        )
        about = record.model_copy(update={"findings": [finding]})
        return {s.id: s for s in signals(who, about, [], [], None, NOW)}

    assert "young_domain" in since(NOW.date() - timedelta(days=100))
    assert "young_domain" not in since(NOW.date() - timedelta(days=400))


def scores(shop, *signs) -> dict:
    return {d.id: d for d in dimensions(*shop, [], [*signs], NOW)}


def test_the_seven_scores_never_guess(shop):
    known = scores(shop)
    assert tuple(known) == DIMENSIONS and len(DIMENSIONS) == 7
    # Nothing is offered, so there is no price and no allocation to judge. That is not a zero.
    for name in ("pricing_competitiveness", "allocation_confidence"):
        assert (known[name].score, known[name].confidence) == (None, 0)
    assert known["fulfillment_reliability"].proof[0].url == str(shop[1].reviews[0].url)


def test_a_sign_lowers_only_its_own_scores_and_brings_its_page(shop):
    signs = found(shop, risk("undelivered_orders", 4), themes=[theme("delivery", "several")])
    before, after = scores(shop), scores(shop, signs["undelivered_orders"])
    changed = {name for name in DIMENSIONS if before[name].score != after[name].score}
    assert changed == {"fulfillment_reliability"}
    lost = before["fulfillment_reliability"].score - after["fulfillment_reliability"].score
    assert lost == rules().dimensions.risk_cost["4"]
    assert after["fulfillment_reliability"].proof[0].url == PAGE["url"]
    # What nobody has confirmed counts half.
    alone = found(shop, risk("undelivered_orders", 4))["undelivered_orders"]
    half = scores(shop, alone)["fulfillment_reliability"].score
    assert before["fulfillment_reliability"].score - half == pytest.approx(lost / 2, abs=1)


GOOD = Collected(
    sources=100, failing=5, refused=5, offers=50, offers_read=48, offers_checked=49,
    runs=50, runs_failed=0, passes=47, passes_due=48, waiting_review=3,
)  # fmt: skip
BOT = BotDelivery(at=NOW, sent_24h=9, waiting=0, failed_24h=0)


def state(bot=BOT, discord=False, **changes) -> tuple[str, dict[str, str]]:
    record = operations(GOOD.model_copy(update=changes), bot, discord, NOW)
    return record.state, {s.id: s.state for s in record.steps}


def test_a_history_that_stopped_is_not_healthy():
    def said(hours: int) -> str:
        kept = Kept(last_at=NOW - timedelta(hours=hours), since=NOW, changes=5)
        return operations(GOOD, BOT, False, NOW, kept).state

    assert (said(1), said(7)) == ("ok", "degraded")


def test_healthy_means_that_all_four_steps_work():
    assert state() == ("ok", dict.fromkeys(state()[1], "ok"))
    assert list(state()[1]) == ["collecting", "processing", "validating", "delivering"]


@pytest.mark.parametrize(
    ("changes", "step", "expected"),
    [
        ({"failing": 52, "refused": 51}, "collecting", "degraded"),  # One Piece, 31 December
        ({"failing": 95}, "collecting", "down"),
        ({"offers_read": 20}, "collecting", "degraded"),
        ({"offers_read": 5}, "collecting", "down"),
        ({"runs_failed": 1}, "processing", "degraded"),
        ({"passes": 20}, "processing", "degraded"),
        ({"offers_checked": 30}, "validating", "degraded"),
        ({"bot": None}, "delivering", "unknown"),
        ({"bot": BOT.model_copy(update={"at": NOW - timedelta(hours=3)})}, "delivering", "unknown"),
        ({"bot": BOT.model_copy(update={"failed_24h": 1})}, "delivering", "degraded"),
        ({"discord": True}, "delivering", "degraded"),
    ],
)
def test_one_weak_step_is_enough(changes, step, expected):
    whole, steps = state(**changes)
    assert (whole, steps[step]) == (expected, expected)
    assert [name for name, value in steps.items() if value != "ok"] == [step]


@pytest.fixture
def after(data, tmp_path):
    """Two passes: the shop's price fell by a third and its orders reopened between them."""
    days = Days(edit_offer(data, state="sold_out"), tmp_path)
    days.check(hours=20, ratings=RATED)
    lower = next(o for o in data.offers if o.supplier == SHOP).price.model_copy(
        update={"amount": 100}
    )
    days.data = edit_offer(data, price=lower, state="preorder", checked_at=days.now)
    run = days.check(ratings=RATED)
    return days, run


def test_an_event_carries_everything_the_owner_asked_for(after):
    days, run = after
    gather_intelligence(run, days.files, days.directory)
    days.files.store()
    record = json.loads((days.directory / "intel.json").read_text())
    events = {(e["offer"], e["kind"]): e for e in record["events"] if e.get("offer") == OFFER}
    assert {kind for _, kind in events} == {"preorder_opened", "price_drop"}
    event = events[OFFER, "price_drop"]
    needed = {
        "kind", "product", "supplier", "country", "detected_at", "verified_at", "price_minor",
        "currency", "confidence", "evidence", "url", "next",
    }  # fmt: skip
    assert needed <= set(event) and event["percent"] == -28.6
    assert record["counts"]["price_drops_24h"] == 1
    assert record["operations"]["state"] in ("degraded", "down")  # no page answered in this test
    profiles = json.loads((days.directory / "profiles.json").read_text())
    assert len(profiles["suppliers"]) == len(days.data.suppliers)


def test_a_price_that_fell_too_far_waits_for_a_person_and_is_no_news(data, tmp_path):
    days = Days(edit_offer(data, state="sold_out"), tmp_path)
    days.check(hours=20, ratings=RATED)
    price = next(o for o in data.offers if o.supplier == SHOP).price
    lower = price.model_copy(update={"amount": price.amount * 0.55})
    days.data = edit_offer(data, price=lower, state="preorder", checked_at=days.now)
    run = days.check(ratings=RATED)
    assert not {i.kind for i in run.found} & {"good_price", "opportunity", "price_drop"}
    gather_intelligence(run, days.files, days.directory)
    record = days.files.intel
    assert {e.kind for e in record.events if e.offer == OFFER} == {"preorder_opened"}
    assert [r.because for r in record.reviews if r.offer == OFFER and r.kind == "price"] == [
        ["price_too_low"]
    ]


def test_nothing_private_or_unknown_reaches_the_files(after):
    days, run = after
    gather_intelligence(run, days.files, days.directory)
    text = days.files.intel.model_dump_json(exclude_none=True)
    assert ":null" not in text and "@" not in text


def test_an_interest_list_is_never_an_order(after):
    days, run = after
    gather_intelligence(run, days.files, days.directory)
    items = {o.id: o for o in days.files.opportunities.items}
    for row in days.files.intel.allocations:
        if items[row.offer].state == "interest_list":
            assert row.status == "registration_of_interest"
        if row.status in ("supplier_confirmed", "guaranteed"):
            assert (
                items[row.offer].allocation.kind
                in (
                    "distributor_confirmed",
                    "retailer_confirmed",
                )
                or row.guaranteed == "yes"
            )


def test_the_bots_own_count_replaces_a_zero(after):
    days, run = after
    memory = guard.Watchdog(checked_at=run.now, delivery=BOT.model_copy(update={"at": run.now}))
    (days.directory / guard.FILE).write_text(memory.model_dump_json())
    run.live.health.delivery = [
        Channel(channel="telegram", sent_24h=0, failed_24h=0, last_error=None)
    ]
    gather_intelligence(run, days.files, days.directory)
    assert run.live.health.delivery[0].sent_24h == 9
    [step] = [s for s in days.files.intel.operations.steps if s.id == "delivering"]
    assert (step.state, step.measures[0].value) == ("ok", 9)


def test_research_that_learns_is_not_a_shop_that_changes():
    def kind(field: str, before: str | None, after: str | None, method="research", known=None):
        change = paying(before, after).model_copy(update={"field": field, "method": method})
        return intel._kind(change, known)

    assert kind("payments", "card", "card, paypal") is None
    assert kind("israel", "not_investigated", "confirmed") == "shipping_learned"
    assert kind("israel", "no", "confirmed", "monitoring") == "shipping_policy"
    assert kind("credibility", "84", "86") is None
    assert kind("credibility", "68", "72") == "credibility"


def test_the_samples_of_the_site_have_this_shape():
    for name, model in {"intel": intel.Intel, "profiles": intel.Profiles}.items():
        text = (SAMPLES / f"{name}.json").read_text()
        kept = model.model_validate_json(text).model_dump_json(exclude_none=True)
        assert json.loads(kept) == json.loads(text)


def test_the_site_has_words_for_every_code_it_can_get():
    words = (SAMPLES.parent / "messages/intel.ts").read_text()
    codes = {
        "event.kind": get_args(intel.EventKind),
        "event.step": get_args(intel.NextStep),
        "review.kind": get_args(intel.ReviewKind),
        "grade": grade.GRADES,
        "why": [*grade.UNPROVEN, *grade.DANGER, *re.findall(r'append\(\s*"(\w+)"', GRADE)],
        "dim": DIMENSIONS,
        "signal.kind": get_args(Signal.model_fields["category"].annotation),
    }
    said = [f'"{group}.{code}":' for group, all in codes.items() for code in all]
    assert [key for key in said if key not in words] == []


def moved(field: str, before: str | None, after: str | None, **about) -> Change:
    values = {"record": "opportunity", "ref": OFFER, "field": field}
    return paying(before or "", after or "").model_copy(
        update=values | {"before": before, "after": after} | about
    )


def test_a_page_that_is_read_again_opened_nothing():
    kind = intel._kind
    # Six hours without a word on the stock, and then the same as before.
    first = moved("state", "preorder", "unknown", id="a", at=NOW - timedelta(hours=7))
    again = moved("state", "unknown", "preorder", id="b", at=NOW)
    known = intel._known_before([again, first])
    assert known["b"] == "preorder" and kind(again, known["b"]) is None
    closed = moved("state", "sold_out", "unknown", id="a", at=NOW - timedelta(hours=7))
    known = intel._known_before([again, closed])
    assert kind(again, known["b"]) == "preorder_opened"
    assert kind(again, "unknown") is None  # nobody ever knew
    assert kind(moved("added", None, "sold_out"), None) is None
    assert kind(moved("added", None, "preorder"), None) == "new_listing"


def test_the_numbers_count_only_what_was_read_and_can_be_bought(after):
    days, run = after
    gather_intelligence(run, days.files, days.directory)
    counts, items = days.files.intel.counts, days.files.opportunities.items
    ready = [
        o
        for o in items
        if o.origin == "offer" and o.state in OPEN and o.tier != "expired"
        if o.grade != "high_risk"
    ]
    now = [o for o in ready if run.now - o.verified_at <= timedelta(hours=24)]
    assert counts.offers_open == len(now) == counts.preorders + counts.in_stock
    assert counts.offers_unread == len(ready) - len(now)
    assert counts.stores_open == counts.suppliers_active == len({o.supplier for o in now})
    assert counts.suppliers_verified == 0  # nothing passed the strict rule: no site was checked
    assert counts.suppliers_credible > 0


def test_an_old_claim_from_a_new_address_is_a_sign(shop):
    who, record = shop

    def said(trading: date, kind: str) -> dict:
        about = {"direction": "supports", **PAGE}
        findings = [
            Finding(topic="trading", since=trading, kind=kind, **about),
            Finding(
                topic="domain",
                since=NOW.date() - timedelta(days=200),
                kind="third_party_report",
                **about,
            ),
        ]
        record_ = record.model_copy(update={"findings": findings})
        return {s.id for s in signals(who, record_, [], [], None, NOW)}

    assert "age_not_shown" in said(date(2010, 1, 1), "retailer_page")
    assert "age_not_shown" not in said(date(2010, 1, 1), "third_party_report")
    assert "age_not_shown" not in said(NOW.date() - timedelta(days=300), "retailer_page")


def test_sudden_changes_of_the_reviews_reach_the_signs(shop):
    flag = Flag(kind="review_burst", before="10", after="90", url="https://page.test/")
    signs = {s.id: s for s in signals(*shop, [], [], None, NOW, [flag])}
    assert signs["review_burst"].category == "automated_indicator"
    assert serious(*shop, None, NOW, [flag]) == ("https://page.test/", None)
    assert serious(*shop, None, NOW) == (None, None)


def test_a_score_on_a_scrap_of_evidence_is_not_shown(shop):
    who, record = shop
    one = theme("delivery", "one").model_copy(update={"direction": "positive"})
    page = record.reviews[0].model_copy(update={"themes": [one], "count": 3})
    thin = scores((who, record.model_copy(update={"reviews": [page]})))["fulfillment_reliability"]
    assert thin.confidence < rules().dimensions.min_confidence and thin.score is None
