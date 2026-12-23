from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from ntintel.dataset import Dataset, find_problems, read_dataset


@pytest.fixture(scope="module")
def data() -> Dataset:
    return read_dataset()


def altered(data: Dataset, name: str, index: int, **changes) -> Dataset:
    raw = data.model_dump()
    raw[name][index].update(changes)
    return Dataset.model_validate(raw)


def test_published_dataset_is_sound(data):
    assert find_problems(data) == []


def test_verified_product_needs_official_source(data):
    index = next(i for i, p in enumerate(data.products) if p.id == "dp-01-en")
    assert find_problems(altered(data, "products", index, status="verified")) == [
        "product dp-01-en: verified without an official source"
    ]


def test_retailer_cannot_be_called_verified(data):
    index = next(i for i, s in enumerate(data.suppliers) if s.id == "turol")
    problems = find_problems(altered(data, "suppliers", index, status="verified_supplier"))
    assert problems == ["supplier turol: verified without an official source"]


def test_offer_must_point_at_known_records(data):
    problems = find_problems(altered(data, "offers", 0, supplier="nobody", unit="pallet"))
    assert "offer nobody/nt-01-en/pallet: unknown supplier" in problems
    assert "offer nobody/nt-01-en/pallet: unknown unit" in problems


def test_check_dates_cannot_be_in_the_future(data):
    assert find_problems(data, now=datetime(2026, 1, 1, tzinfo=UTC))


def test_placeholder_price_of_zero_is_rejected(data):
    with pytest.raises(ValidationError):
        altered(data, "offers", 0, price={"amount": 0, "currency": "EUR"})


def shipping(status: str, *texts: str) -> dict:
    page = {"url": "https://shop.example/shipping", "checked_at": "2026-12-23T12:00:00Z"}
    return {
        "status": status,
        "evidence": [{**page, "kind": "retailer_page", "text": text} for text in texts],
    }


def shipping_problems(data: Dataset, israel: bool | None, record: dict) -> list[str]:
    index = next(i for i, s in enumerate(data.suppliers) if s.id == "turol")
    changed = altered(data, "suppliers", index, ships_to_israel=israel, shipping=record)
    return find_problems(changed)


def test_shipping_status_needs_evidence_about_israel(data):
    assert shipping_problems(data, True, shipping("confirmed", "Ships to Israel.")) == []
    assert shipping_problems(data, True, shipping("confirmed", "Ships worldwide.")) == [
        "supplier turol: the evidence never mentions Israel"
    ]
    assert "supplier turol: shipping status without evidence" in shipping_problems(
        data, True, shipping("confirmed")
    )


def test_worldwide_shipping_does_not_count_as_israel(data):
    record = shipping("international_unconfirmed", "Ships worldwide.")
    assert shipping_problems(data, None, record) == []
    assert shipping_problems(data, True, record) == [
        "supplier turol: ships_to_israel disagrees with its shipping status"
    ]


def test_backlog_does_not_repeat_a_supplier(data):
    raw = data.model_dump()
    entry = {"reason": "r", "reason_he": "r", "next_step": "n", "next_step_he": "n"}
    raw["research_backlog"] = [
        {
            **entry,
            "id": "turol-again",
            "name": "Turol Games",
            "country": "ES",
            "website": "https://turolgames.com",
            "found_at": "2026-12-23T12:00:00Z",
        }
    ]
    assert find_problems(Dataset.model_validate(raw)) == [
        "research_backlog turol-again: already a supplier"
    ]
