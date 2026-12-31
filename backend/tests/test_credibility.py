import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest

from ntintel.credibility import RULES, assess, credibility, domain_since
from ntintel.dataset import Credibility, Dataset, Supplier, find_problems, read_dataset

SAMPLES = Path(__file__).parents[2] / "frontend" / "src" / "samples"
SAMPLE = json.loads((SAMPLES / "credibility_cases.json").read_text("utf-8"))
NOW = datetime(2026, 12, 24, tzinfo=UTC)


@pytest.fixture(scope="module")
def data() -> Dataset:
    return read_dataset()


@pytest.mark.parametrize("case", SAMPLE["cases"], ids=lambda c: c["name"])
def test_shared_cases(case):
    result = assess(
        Supplier.model_validate(case["supplier"]),
        Credibility.model_validate(case["record"]) if case["record"] else None,
        date.fromisoformat(SAMPLE["today"]),
        case.get("weights"),
    )
    assert {key: getattr(result, key) for key in case["expected"]} == case["expected"]


def test_the_arithmetic_by_hand():
    """180 five-star reviews: reviews 25 x 0.9, fulfilment 9 of 15 reports, the rest in full."""
    case = next(c for c in SAMPLE["cases"] if c["name"] == "everything is in order")
    assert case["expected"]["coverage"] == round(15 + 25 * 0.9 + 20 + 15 * 0.6 + 10 + 10 + 5)
    assert case["expected"]["score"] == 100


def test_weights_add_up_to_100_and_bands_fall():
    assert sum(RULES["weights"].values()) == 100
    floors = list(RULES["bands"].values())
    assert floors == sorted(floors, reverse=True) and floors[-1] == 0


def test_an_unknown_supplier_is_unrated_and_not_zero(data):
    bare = data.model_copy(update={"credibility": []})
    result = credibility(bare, "rotemz", NOW)
    assert (result.score, result.band, result.checked) == (None, "unrated", False)


def altered(data: Dataset, record: str, /, **changes) -> list[str]:
    raw = data.model_dump()
    next(c for c in raw["credibility"] if c["supplier"] == record).update(changes)
    return find_problems(Dataset.model_validate(raw))


FINDING = {
    "url": "https://cardotaku.com/about",
    "checked_at": "2026-12-23T12:00:00Z",
    "text": "Invented",
    "text_he": "מומצא",
    "direction": "supports",
}


@pytest.mark.parametrize(
    ("finding", "problem"),
    [
        (
            {"topic": "community", "kind": "third_party_report"},
            "the store's own page is called independent",
        ),
        (
            {"topic": "registration", "kind": "supplier_document"},
            "a registration needs the register as its source",
        ),
        (
            {
                "topic": "registration",
                "kind": "official_statement",
                "url": "https://ec.europa.eu/taxation_customs/vies/rest-api/ms/DE/vat/361493111",
            },
            "this VAT register names no holder, so it is neutral",
        ),
        ({"topic": "domain", "kind": "supplier_document"}, "domain needs a date"),
        (
            {"topic": "trading", "kind": "supplier_document", "since": "2030-01-01"},
            "trading starts in the future",
        ),
    ],
)
def test_evidence_must_be_what_it_says(data, finding, problem):
    problems = altered(data, "cardotaku", findings=[{**FINDING, **finding}])
    assert f"credibility cardotaku: {problem}" in problems


def test_a_severe_risk_needs_an_independent_source(data):
    risk = {**FINDING, "kind": "supplier_document", "rule": "fraud", "severity": 5}
    del risk["direction"]
    assert "credibility cardotaku: a severe risk needs an independent source" in altered(
        data, "cardotaku", risks=[risk]
    )


def test_a_record_must_belong_to_a_supplier(data):
    assert "credibility nobody: unknown supplier" in altered(data, "cardotaku", supplier="nobody")


def test_reads_a_registration_date():
    events = [
        {"eventAction": "expiration", "eventDate": "2030-05-10T05:59:25Z"},
        {"eventAction": "registration", "eventDate": "2017-05-10T05:59:25Z"},
    ]
    assert domain_since({"events": events}) == date(2017, 5, 10)
    assert domain_since({}) is None


def test_what_a_directory_quotes_is_judged_by_one_rule(data):
    """These two show Google's reviews and no date of their own. See CREDIBILITY.md."""
    quoted = [
        (record.supplier, page)
        for record in data.credibility
        for page in record.reviews
        if (page.url.host or "").endswith(("keepupcards.com", "chamberofcommerce.com"))
    ]
    assert len(quoted) > 5
    for shop, page in quoted:
        old = page.checked_at - page.as_of > timedelta(days=30)
        assert page.platform == "google" and (old or page.basis == "unsourced"), shop


def test_a_share_nobody_knows_never_helps(data):
    """Left out, it would be better than any share that is known."""
    record = next(c for c in data.credibility if c.supplier == "southern-hobby")
    supplier = next(s for s in data.suppliers if s.id == record.supplier)

    def score(**known):
        pages = [r.model_copy(update=known) for r in record.reviews]
        return assess(supplier, record.model_copy(update={"reviews": pages}), NOW.date()).score

    about = {"rating": 3.0, "scale": 5, "count": 200, "platform": "trustpilot", "basis": None}
    shares = [score(**about, one_star_percent=n) for n in (0, 10, 30, 50)]
    assert shares == sorted(shares, reverse=True)
    assert score(**about, one_star_percent=None) == shares[-1]
