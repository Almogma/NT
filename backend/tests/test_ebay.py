"""The eBay connector against a stand-in for its API. No key and no real request is used."""

import json
from datetime import timedelta
from urllib.parse import parse_qs

import httpx
import pytest
from pinned import pinned
from test_daily import NOW

from ntintel import ebay
from ntintel.dataset import read_dataset

ENV = {"EBAY_CLIENT_ID": "name-of-app", "EBAY_CLIENT_SECRET": "very-secret"}
BOX = {
    "itemId": "v1|1|0",
    "title": "Naruto Card Game Booster Box NT-01 English Sealed",
    "itemWebUrl": "https://www.ebay.com/itm/1?hash=abc&_skw=naruto",
    "price": {"value": "129.90", "currency": "USD"},
    "condition": "New",
    "itemLocation": {"country": "US", "postalCode": "100**"},
    "shippingOptions": [{"shippingCost": {"value": "31.00", "currency": "USD"}}],
    "seller": {"username": "some_person", "feedbackPercentage": "99.1"},
}


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


class Shop:
    """Answers like the API, and remembers what it was asked."""

    def __init__(self, rows=(BOX,), token=200, search=200) -> None:
        self.rows, self.token, self.search, self.asked = rows, token, search, []
        self.client = httpx.Client(transport=httpx.MockTransport(self.answer))

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.asked.append(request)
        assert request.url.host == "api.ebay.com"
        if request.method == "POST":
            return httpx.Response(self.token, json={"access_token": "a-token"})
        return httpx.Response(self.search, json={"itemSummaries": list(self.rows)})


def read(tmp_path, data, shop, now=NOW, env=ENV):
    return ebay.update(tmp_path, data, shop.client, env, now)


def test_without_keys_nothing_is_asked_and_nothing_is_kept(tmp_path, data):
    shop = Shop()
    read(tmp_path, data, shop)
    shop.asked.clear()
    assert read(tmp_path, data, shop, env={"EBAY_CLIENT_ID": "x"}) is None
    assert not shop.asked
    assert not (tmp_path / "ebay.json").exists()


def test_a_listing_is_recognised_and_nothing_of_its_seller_is_kept(tmp_path, data):
    [item] = read(tmp_path, data, Shop()).items
    assert (item.product, item.unit, item.language) == ("nt-01-en", "booster_box", "en")
    assert (item.price, item.currency, item.shipping) == ("129.90", "USD", "31.00")
    assert item.ships_to_israel is True
    assert item.url == "https://www.ebay.com/itm/1"
    text = (tmp_path / "ebay.json").read_text()
    for private in ("some_person", "99.1", "100**", "very-secret", "name-of-app", "a-token"):
        assert private not in text


def test_shipping_to_israel_is_claimed_only_by_the_search_that_asked_for_it(tmp_path, data):
    shop = Shop()

    def answer(request):
        shop.asked.append(request)
        if request.method == "POST":
            return httpx.Response(200, json={"access_token": "t"})
        asked = parse_qs(request.url.query.decode()).get("filter")
        return httpx.Response(200, json={"itemSummaries": [] if asked else [BOX]})

    shop.client = httpx.Client(transport=httpx.MockTransport(answer))
    [item] = read(tmp_path, data, shop).items
    assert (item.ships_to_israel, item.shipping) == (None, None)


@pytest.mark.parametrize(
    "change",
    [
        {"title": "Naruto Kayou Tier 4 Booster Box"},
        {"title": "One Piece Card Game OP-01 Booster Box"},
        {"itemWebUrl": "https://ebay.com.evil.test/itm/1"},
        {"itemWebUrl": "javascript:alert(1)"},
        {"price": None},
        {"price": {"value": "cheap", "currency": "USD"}},
    ],
)
def test_other_games_and_broken_rows_are_left_out(tmp_path, data, change):
    assert read(tmp_path, data, Shop([BOX | change])).items == []


def test_it_is_read_about_every_three_hours(tmp_path, data):
    shop = Shop()
    read(tmp_path, data, shop)
    calls = len(shop.asked)
    assert calls * 9 < 5000 / 10  # far below what eBay allows in a day
    read(tmp_path, data, shop, NOW + timedelta(hours=1))
    assert len(shop.asked) == calls
    read(tmp_path, data, shop, NOW + timedelta(hours=3))
    assert len(shop.asked) == calls * 2


@pytest.mark.parametrize(
    ("answers", "problem"),
    [
        ({"token": 401}, "keys_refused"),
        ({"search": 403}, "not_approved"),
        ({"search": 429}, "limit"),
        ({"search": 500}, "unreachable"),
    ],
)
def test_a_refusal_is_named_and_old_listings_go_after_six_hours(tmp_path, data, answers, problem):
    read(tmp_path, data, Shop())
    broken = Shop(**answers)
    soon = read(tmp_path, data, broken, NOW + timedelta(hours=5))
    assert (soon.problem, soon.read_at, len(soon.items)) == (problem, NOW, 1)
    late = read(tmp_path, data, broken, NOW + timedelta(hours=6, minutes=1))
    assert (late.read_at, late.items) == (None, [])
    assert json.loads((tmp_path / "ebay.json").read_text())["items"] == []


def test_a_pause_does_not_keep_old_listings(tmp_path, data):
    read(tmp_path, data, Shop())
    ebay.forget(tmp_path, NOW + timedelta(hours=1))
    assert (tmp_path / "ebay.json").exists()
    ebay.forget(tmp_path, NOW + timedelta(hours=7))
    assert not (tmp_path / "ebay.json").exists()


def test_the_log_never_holds_a_key(tmp_path, data, caplog):
    def fail(request):
        raise httpx.ConnectError(f"no way to {request.headers['authorization']}")

    shop = Shop()
    shop.client = httpx.Client(transport=httpx.MockTransport(fail))
    assert read(tmp_path, data, shop).problem == "unreachable"
    assert "Basic" not in caplog.text
