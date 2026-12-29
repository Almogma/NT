"""Direct public monitoring is scoped to a specific supplier, product, unit and page."""

import pytest
from pydantic import HttpUrl

from ntintel.dataset import followed, read_dataset
from ntintel.watch_coverage import report, undecided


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


def test_what_else_a_shop_sells_is_followed_by_itself(sample):
    watch, offer = sample.watch[0], sample.offers[0]
    other = offer.model_copy(update={"product": "st-09-en", "url": HttpUrl(f"{offer.url}-deck")})
    both = sample.model_copy(update={"offers": [offer, other]})
    [added] = followed(both)
    assert (added.url, added.offer.product) == (other.url, "st-09-en")
    assert added.terms_note == watch.terms_note and added.status_reliable
    assert followed(both.model_copy(update={"watch": [watch, added]})) == []


@pytest.mark.parametrize("settings", [{"allowed": False}, {"publish": False}, {"offer": None}])
def test_nothing_is_followed_where_the_shop_may_not_be_read(sample, settings):
    offer = sample.offers[0].model_copy(update={"url": HttpUrl(f"{sample.offers[0].url}-deck")})
    watch = sample.watch[0].model_copy(update=settings)
    assert followed(sample.model_copy(update={"watch": [watch], "offers": [offer]})) == []


def test_a_page_of_several_products_or_another_site_is_left_out(sample):
    offer = sample.offers[0]
    url = HttpUrl(f"{offer.url}-all")
    two = [offer.model_copy(update={"product": p, "url": url}) for p in ("st-08-en", "st-09-en")]
    away = offer.model_copy(update={"url": HttpUrl("https://example.org/deck")})
    assert followed(sample.model_copy(update={"offers": [*two, away]})) == []


def test_an_unproven_shop_stays_unproven(sample):
    watch = sample.watch[0].model_copy(update={"status_reliable": False})
    offer = sample.offers[0].model_copy(update={"url": HttpUrl(f"{sample.offers[0].url}-deck")})
    [added] = followed(sample.model_copy(update={"watch": [watch], "offers": [offer]}))
    assert not added.status_reliable


def test_a_reliable_shop_without_a_decision_is_named():
    data = read_dataset()
    shop = next(s.id for s in data.suppliers if s.id == "anime-world-gr")
    assert shop not in undecided(data)
    unread = [w for w in data.watch if not w.offer or w.offer.supplier != shop]
    assert shop in undecided(data.model_copy(update={"watch": unread}))
