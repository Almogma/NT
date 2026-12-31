"""The bot's answers about shops, and the shops it was asked about."""

import json
from datetime import UTC, datetime, timedelta

import pytest
from test_sites import World

from ntintel import asked, research
from ntintel.agent import read_settings
from ntintel.asked import Asked, AskedFile
from ntintel.credibility import Assessment, Category
from ntintel.dataset import Risk, read_dataset
from ntintel.sites import LIMITS

NOW = datetime(2026, 12, 30, 12, 0, tzinfo=UTC)
YOUNG = {
    "https://rdap.org/domain/fresh.example": {
        "events": [{"eventAction": "registration", "eventDate": "2026-12-01T00:00:00Z"}]
    }
}


@pytest.fixture(scope="module")
def data():
    return read_dataset()


@pytest.fixture
def shop(data):
    """A plain shop, so that each test adds one thing."""
    found = next(s for s in data.suppliers if s.website and s.status == "needs_verification")
    return found.model_copy(update={"risks": [], "payments": [], "accepts_paypal": True})


def scored(score, orders=0.9):
    return Assessment(score, 80, "credible", 0, {"fulfilment": Category(orders, 0.5)}, True)


def risk(shop, rule, severity):
    claim = shop.claims[0].model_dump(include={"url", "checked_at", "kind", "text", "text_he"})
    return Risk(**claim, rule=rule, severity=severity)


TODAY = NOW.date()


def advice(shop, score, risks=(), **more):
    shop = shop.model_copy(update={"risks": [risk(shop, *r) for r in risks], **more})
    return asked.advise(shop, None, scored(score), TODAY)


def test_the_advice_follows_the_evidence(shop):
    # Without a record of reviews even a good score rests on little.
    assert advice(shop, 90) == ("careful", ["few_reviews"])
    assert advice(shop, 55)[0] == "no"
    assert advice(shop, 65) == ("careful", ["middling_score", "few_reviews"])
    assert advice(shop, None) == ("unknown", [])
    assert advice(shop, None, [("undelivered_orders", 4)])[0] == "no"
    assert advice(shop, 90, status="high_risk")[0] == "no"
    assert advice(shop, None, [("irreversible_payment_only", 2)]) == ("unknown", ["no_protection"])
    assert advice(shop, 90, accepts_paypal=None)[1] == ["few_reviews", "payment_unknown"]
    assert advice(shop, 90, [("preorders_cancelled", 2)])[1] == ["few_reviews", "preorders"]
    assert asked.advise(shop, None, scored(90), TODAY, blocked=True)[0] == "no"
    assert "orders_unknown" in asked.advise(shop, None, scored(90, None), TODAY)[1]


def test_no_shop_is_recommended_against_its_score_or_risks(data):
    rows = asked.answers(data, None, NOW)
    assert len({r.id for r in rows}) == len(rows) > 100
    for row in rows:
        if row.advice in ("ok", "careful"):
            assert row.score is not None and row.score >= 60
        if "orders_unknown" in row.because:
            assert row.advice != "ok"
        if row.advice == "no":
            assert {*row.because} <= {"no_protection"}
        if row.score is None:
            assert row.advice in ("unknown", "no")
        assert len(row.warnings) <= asked.WARNINGS
        assert row.site == row.site.strip("/") and "://" not in row.site


def test_an_unknown_shop_waits_with_a_first_look_at_its_website(data, tmp_path):
    outside = World(pages=YOUNG)
    hosts = ["www.Fresh.example", "fresh.example", "not a host", "$(id).example", "--x.example"]
    found = asked.update(tmp_path, hosts, data, outside, NOW)
    [row] = found.asked
    assert row.host == "fresh.example" and row.checked_at == NOW
    failed = {c.id for c in row.checks if c.result == "failed"}
    assert failed == {"domain_age"} and LIMITS["domain_years"] > 1
    # No page of the shop is opened.
    assert not [u for u in outside.calls if u.startswith(("https://fresh", "https://www.fresh"))]

    later = asked.update(tmp_path, [], data, outside, NOW + timedelta(hours=1))
    assert later.asked == found.asked
    assert asked.update(tmp_path, [], data, outside, NOW + timedelta(days=46)).asked == []


def test_a_shop_with_an_answer_does_not_wait(data, tmp_path):
    rows = asked.answers(data, None, NOW)
    known = next(r.site for r in rows if r.advice == "careful" and "/" not in r.site)
    unrated = next(r.site for r in rows if r.advice == "unknown" and "/" not in r.site)
    hosts = [known, unrated, "shop.collectorsemporium.com"]
    found = asked.update(tmp_path, hosts, data, World(), NOW)
    assert [(a.host, a.checked_at) for a in found.asked] == [(unrated, None)]
    assert found.left_out[0].text_he != found.left_out[0].text


def test_a_run_ends_in_time(data):
    file = AskedFile(shops=[Asked(host=f"n{i}.example", asked_at=NOW) for i in range(3)])
    ticks = iter([0, 1, 2, asked.SECONDS + 1])
    rows = asked.look(file, set(), set(), World(), NOW, lambda: next(ticks)).shops
    assert [bool(r.checked_at) for r in rows] == [True, True, False]


def test_the_research_gets_them_first(data):
    file = AskedFile(
        shops=[
            Asked(host="fresh.example", asked_at=NOW),
            Asked(host="ebay.com", asked_at=NOW),
        ]
    )
    text = research.due(data, read_settings(), None, [], NOW, asked_about=file)
    part = text.split("Shops the owner asked the bot about (2 in all)\n")[1].split("\n\n")[0]
    assert "fresh.example (asked on 2026-12-30) not recorded" in part
    assert "DO NOT OPEN" in part


def test_the_files_can_be_read_again(data, tmp_path):
    asked.update(tmp_path, ["fresh.example"], data, World(), NOW)
    shops = json.loads((tmp_path / "shops.json").read_text("utf-8"))
    assert {"shops", "left_out", "asked", "generated_at"} <= shops.keys()
    assert asked.load(tmp_path).shops[0].host == "fresh.example"
