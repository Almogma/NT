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
