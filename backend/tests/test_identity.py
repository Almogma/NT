import json
from pathlib import Path

import pytest

from ntintel.dataset import Dataset, find_problems, valid_barcode
from ntintel.identity import check_offer, identify

SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
SAMPLE = json.loads((SAMPLES / "identity_cases.json").read_text("utf-8"))


@pytest.fixture(scope="module")
def data() -> Dataset:
    raw = {"products": SAMPLE["products"], "msrp": [], "estimates": []}
    return Dataset.model_validate({name: raw.get(name, []) for name in Dataset.model_fields})


def told(findings) -> list[str]:
    return [f.id + (f":{f.value}" if f.value else "") for f in findings]


@pytest.mark.parametrize("case", SAMPLE["cases"], ids=lambda c: c["name"])
def test_same_reading_as_the_site(data, case):
    found = vars(identify(data, **case["listing"]))
    found |= {name: told(found[name]) for name in ("reasons", "warnings")}
    assert found == case["expected"]


def offer(**changes):
    from ntintel.dataset import Offer

    return Offer.model_validate(
        {
            "supplier": "shop",
            "product": "nt-01-en",
            "unit": "booster_box",
            "price": {"amount": 100, "currency": "EUR"},
            "state": "preorder",
            "quantity": None,
            "max_per_customer": None,
            "note": None,
            "url": "https://shop.example/x",
            "checked_at": "2026-12-24T06:00:00Z",
            "status": "unverified",
            **changes,
        }
    )


def test_an_offer_without_a_title_has_no_reading(data):
    assert check_offer(data, offer()) is None


def test_the_address_confirms_an_offer_without_a_title_and_never_speaks_against_it(data):
    said = offer(url="https://shop.test/naruto-card-game-nt-01-booster-box-english.html")
    found = check_offer(data, said)
    assert (found.confidence, found.comparable) == ("likely", True)
    other = offer(url="https://shop.test/naruto-card-game-st-01-starter-deck.html")
    assert check_offer(data, other) is None


def test_the_record_supplies_what_the_title_leaves_out(data):
    found = check_offer(data, offer(title="NARUTO CG NT-01 ENTER: NARUTO UZUMAKI BOOSTER"))
    assert (found.confidence, found.comparable) == ("certain", True)


@pytest.mark.parametrize(
    ("changes", "warning"),
    [
        ({"title": "Naruto Card Game NT-01 Booster Box Japanese"}, "product_mismatch:nt-01-ja"),
        ({"title": "Naruto Card Game NT-01 sealed case ENG"}, "unit_mismatch:booster_case"),
        ({"title": "Naruto Card Game NT-01 Box ENG", "price_kind": "deposit"}, "price_deposit"),
        ({"title": "Kayou Naruto booster box"}, "product_mismatch"),
    ],
)
def test_a_title_that_contradicts_the_record_stops_the_comparison(data, changes, warning):
    found = check_offer(data, offer(**changes))
    assert warning in told(found.warnings)
    assert not found.comparable


def test_barcodes():
    assert valid_barcode("810233920491") and valid_barcode("4582770182514")
    assert not valid_barcode("810233920490") and not valid_barcode("81023392049")


def test_the_dataset_refuses_a_wrong_or_shared_barcode(data):
    raw = data.model_dump()
    first, second = raw["products"][0]["barcodes"]
    second["value"] = first["value"]
    first["unit"] = "crate"
    raw["products"][1]["barcodes"][0]["value"] = "4582770182515"
    problems = "\n".join(find_problems(Dataset.model_validate(raw)))
    assert "barcode 0810233920491: belongs to more than one product or unit" in problems
    assert "names an unknown unit" in problems
    assert "4582770182515 has a wrong check digit" in problems
