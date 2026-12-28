"""Direct public monitoring is scoped to a specific supplier, product, unit and page."""

import pytest

from ntintel.dataset import read_dataset
from ntintel.watch_coverage import report


@pytest.fixture(scope="module")
def sample():
    data = read_dataset()
    watch = next(w for w in data.watch if w.offer and w.allowed and w.publish and w.status_reliable)
    ref = watch.offer
    offer = next(
        o
        for o in data.offers
        if (o.supplier, o.product, o.unit, o.url)
        == (ref.supplier, ref.product, ref.unit, watch.url)
    )
    return data.model_copy(update={"watch": [watch], "offers": [offer]})


@pytest.mark.parametrize(
    ("settings", "expected"),
    [
        ({"allowed": False}, "blocked"),
        ({"publish": False}, "private_only"),
        ({"status_reliable": False}, "price_only"),
        ({"allowed": False, "publish": False}, "blocked"),
    ],
)
def test_unusable_stock_checks_have_a_reason(sample, settings, expected):
    watch = sample.watch[0].model_copy(update=settings)
    result = report(sample.model_copy(update={"watch": [watch]}))
    assert result["coverage"] == {expected: 1}
    assert result["gaps"][0]["coverage"] == expected
    assert result["suppliers_with_stock_checks"] == 0


@pytest.mark.parametrize("field", ["supplier", "product", "unit", "url"])
def test_a_similar_watch_is_not_coverage(sample, field):
    ref = sample.watch[0].offer
    changes = (
        {"offer": ref.model_copy(update={field: "other"})}
        if field != "url"
        else {"url": "https://example.org/other"}
    )
    result = report(
        sample.model_copy(update={"watch": [sample.watch[0].model_copy(update=changes)]})
    )
    assert result["coverage"] == {"unmapped": 1}


def test_multiple_watches_count_once_and_suppliers_without_offers_are_visible(sample):
    watch = sample.watch[0]
    other = watch.model_copy(update={"id": "other", "status_reliable": False})
    result = report(sample.model_copy(update={"watch": [other, watch]}))
    assert result["gaps"] == []
    assert result["coverage"] == {"stock": 1}
    assert result["suppliers_with_offers"] == result["suppliers_with_stock_checks"] == 1
    assert len(result["suppliers"]) == len(sample.suppliers)
    assert sum(s["stock"] for s in result["suppliers"]) == 1
