import json
from datetime import datetime, timedelta

import pytest
from pydantic import ValidationError

from ntintel.checkout import checkout_of
from ntintel.dataset import (
    DATA_DIR,
    Checkout,
    CheckoutFact,
    IsraelRate,
    find_problems,
    read_dataset,
)
from ntintel.research import compare

SAMPLE = json.loads((DATA_DIR.parent / "frontend/src/samples/checkout_cases.json").read_text())
NOW = datetime.fromisoformat(SAMPLE["now"])
PRICE = {"amount": 9, "currency": "EUR"}


@pytest.fixture(scope="module")
def data():
    return read_dataset()


def ago(days):
    return NOW - timedelta(days=days)


def source(days):
    return {
        "url": "https://shop.example/",
        "checked_at": ago(days),
        "kind": "retailer_page",
        "text": "Israel",
        "text_he": "ישראל",
    }


def reading(facts):
    return Checkout(
        supplier="shop",
        product="nt-01-en",
        unit="booster_box",
        facts=[
            {
                "fact": f["fact"],
                "answer": f["answer"],
                "method": f["method"],
                "quantity": f.get("quantity"),
                "price": PRICE if f.get("price") else None,
                "reason": None if f["answer"] else "by_hand",
                "source": source(f["days"]),
            }
            for f in facts
        ],
    )


@pytest.mark.parametrize("case", SAMPLE["cases"], ids=lambda c: c["name"])
def test_the_levels_agree_with_the_site(case, data):
    told, offer, expected = case["supplier"], case["offer"], case["expected"]
    rate = IsraelRate(price=PRICE, source={k: source(1)[k] for k in ("url", "checked_at", "kind")})
    shipping = data.suppliers[0].shipping.model_copy(
        update={
            "status": told["status"],
            "evidence": []
            if told["status"] == "not_investigated"
            else [CheckoutFact.model_fields["source"].annotation(**source(told["days"]))],
            "israel_rate": rate if told["israel_rate"] else None,
        }
    )
    supplier = data.suppliers[0].model_copy(
        update={"country": told["country"], "shipping": shipping}
    )
    result = checkout_of(
        supplier,
        reading(case["facts"]) if case["facts"] else None,
        state=offer["state"],
        seen_at=ago(offer["days"]),
        limit=offer["max_per_customer"],
        now=NOW,
    )
    read = expected["read_days"]
    assert result.model_dump() == {
        "stage": expected["stage"],
        "marks": expected["marks"],
        "shipping": expected["shipping"],
        "read_at": None if read is None else ago(read),
    }


def fact(**changes):
    row = {"fact": "add_to_cart", "answer": "yes", "method": "cart", "source": source(1)}
    return CheckoutFact(**(row | changes))


@pytest.mark.parametrize(
    "changes",
    [
        {"answer": None, "method": None},  # unknown without a reason
        {"reason": "barred"},  # known, with a reason for not knowing
        {"method": None},
        {"quantity": 3},
        {"price": PRICE},
        {"fact": "max_quantity"},  # a limit without its number
        {"address": "Sample street 1"},  # nowhere to put anything personal
    ],
)
def test_a_fact_must_make_sense(changes):
    fact()
    with pytest.raises(ValidationError):
        fact(**changes)


def test_a_reading_needs_its_offer_and_both_languages(data):
    good = data.checkouts[0]
    found = find_problems(data.model_copy(update={"checkouts": [good, good]}))
    assert [p for p in found if "listed twice" in p]
    lost = good.model_copy(update={"unit": "pallet"})
    assert find_problems(data.model_copy(update={"checkouts": [lost]})) == [
        f"checkout {good.supplier}/{good.product}/pallet: no such offer"
    ]
    bare = fact(fact="ships_to_israel", source=source(1) | {"text": "Ships.", "text_he": None})
    wrong = good.model_copy(update={"facts": [bare, bare]})
    label = f"checkout {good.supplier}/{good.product}/{good.unit}"
    assert set(find_problems(data.model_copy(update={"checkouts": [wrong]}))) == {
        f"{label}: a fact is listed twice",
        f"{label}: ships_to_israel has no Hebrew text",
        f"{label}: ships_to_israel never mentions Israel",
    }


def test_the_research_cannot_claim_to_have_seen_a_cart(data):
    record = data.checkouts[0]
    seen = record.model_copy(update={"facts": [fact()]})
    with_cart = data.model_copy(update={"checkouts": [seen, *data.checkouts[1:]]})
    label = f"{record.supplier}/{record.product}/{record.unit} add_to_cart"
    refusal = f"checkouts: {label} was read by a person, and only a person may change it"
    assert refusal in compare(data, with_cart).refusals
    assert refusal in compare(with_cart, data).refusals
    assert compare(data, data).refusals == []
