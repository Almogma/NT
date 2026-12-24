import json
from datetime import UTC, date, datetime
from pathlib import Path

import pytest

from ntintel.allocation import LIMITS, allocation, allocation_of, terms_of
from ntintel.dataset import (
    AllocationTerms,
    Credibility,
    Dataset,
    Supplier,
    find_problems,
    read_dataset,
)

SAMPLES = Path(__file__).parents[2] / "frontend" / "src" / "samples"
SAMPLE = json.loads((SAMPLES / "allocation_cases.json").read_text("utf-8"))
SOURCE = {
    "url": "https://cardotaku.com/terms",
    "checked_at": "2026-12-20T12:00:00Z",
    "kind": "retailer_page",
    "text": "Invented",
    "text_he": "מומצא",
    "quote": None,
}
ROW = {
    "supplier": "cardotaku",
    "products": None,
    "basis": None,
    "guaranteed": None,
    "reducible": None,
    "refund_if_cut": None,
    "cancellation": None,
    "deposit": None,
}


@pytest.fixture(scope="module")
def data() -> Dataset:
    return read_dataset()


@pytest.mark.parametrize("case", SAMPLE["cases"], ids=lambda c: c["name"])
def test_shared_cases(data, case):
    store = data.suppliers[0].model_dump() | {"status": case["status"], "risks": case["risks"]}
    result = allocation(
        case["state"],
        date.fromisoformat(case["released_on"]) if case["released_on"] else None,
        AllocationTerms.model_validate(case["terms"]) if case["terms"] else None,
        Supplier.model_validate(store),
        Credibility.model_validate(case["record"]) if case["record"] else None,
        date.fromisoformat(SAMPLE["today"]),
    )
    assert {key: getattr(result, key) for key in case["expected"]} == case["expected"]
    assert [r.id for r in result.reasons] == case["reasons"]


def problems(data: Dataset, *rows: dict) -> list[str]:
    changed = data.model_copy(
        update={"allocations": [AllocationTerms.model_validate(ROW | r) for r in rows]}
    )
    found = find_problems(changed, datetime(2027, 1, 1, tzinfo=UTC))
    return [p for p in found if p.startswith("allocation ")]


def answer(value: str, **source) -> dict:
    return {"value": value, "source": SOURCE | source}


def test_only_the_distributor_can_confirm_for_the_distributor(data):
    wrong = "allocation cardotaku: only the distributor or Bandai can confirm that"
    confirmed = "distributor_confirmed"
    own = answer(confirmed, kind="third_party_report")
    outside = answer(
        confirmed, kind="official_statement", url="https://www.naruto-cardgame.com/en/retailers/"
    )
    assert problems(data, {"basis": answer(confirmed)}) == [wrong]
    assert problems(data, {"basis": own}) == [wrong]
    assert problems(data, {"basis": outside}) == []


def test_a_row_says_something_once_about_a_known_store(data):
    fine = {"deposit": answer("no")}
    assert problems(data, {}) == ["allocation cardotaku: holds no answer"]
    assert problems(data, fine, fine) == ["allocation cardotaku: listed twice"]
    assert problems(data, fine | {"supplier": "nobody"}) == ["allocation nobody: unknown supplier"]
    assert problems(data, fine | {"products": ["nothing"]}) == [
        "allocation cardotaku: unknown product nothing"
    ]
    untranslated = {"deposit": answer("no", text_he=None)}
    assert problems(data, untranslated) == ["allocation cardotaku: an answer has no Hebrew text"]


def test_a_guarantee_cannot_rest_on_nothing(data):
    row = {"basis": answer("unconfirmed"), "guaranteed": answer("yes")}
    assert problems(data, row) == ["allocation cardotaku: guaranteed, yet nothing is confirmed"]


def test_a_row_for_the_product_comes_before_the_general_one():
    general = AllocationTerms.model_validate(ROW | {"deposit": answer("no")})
    exact = general.model_copy(update={"products": ["nt-01-en"]})
    assert terms_of([general, exact], "cardotaku", "nt-01-en") is exact
    assert terms_of([general, exact], "cardotaku", "st-01-en") is general
    assert terms_of([exact], "cardotaku", "st-01-en") is None


def test_every_class_has_a_value_and_more_proof_is_worth_more():
    values = list(LIMITS["base"].values())
    assert values == sorted(values, reverse=True)


def test_reads_an_offer_from_the_dataset(data):
    row = AllocationTerms.model_validate(ROW | {"basis": answer("retailer_confirmed")})
    known = data.model_copy(update={"allocations": [row], "credibility": []})
    result = allocation_of(known, "cardotaku", "nt-01-en", "preorder", date(2026, 12, 24))
    assert (result.kind, result.confidence) == ("retailer_confirmed", 65)
    assert result.reasons[0].url == SOURCE["url"]
    assert result.reasons[0].checked_at == datetime(2026, 12, 20, 12, tzinfo=UTC)
    nobody = allocation_of(known, "nobody", "nothing", "preorder", date(2026, 12, 24))
    assert (nobody.kind, nobody.confidence) == ("unconfirmed", None)
