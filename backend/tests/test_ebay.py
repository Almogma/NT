"""The eBay connector against a stand-in for its API. No key and no real request is used."""

import json
from datetime import timedelta
from urllib.parse import parse_qs

import httpx
import pytest
from pinned import pinned
from test_daily import NOW

from ntintel import ebay
from ntintel.dataset import DATA_DIR, Barcode, read_dataset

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


class GitHub:
    """The release, and every text that was ever sent to be published."""

    def __init__(self) -> None:
        self.release, self.published, self.sent = None, [], []
        self.client = httpx.Client(transport=httpx.MockTransport(self.answer))

    def answer(self, request: httpx.Request) -> httpx.Response:
        base = "/repos/o/r/releases"
        about = json.loads(request.content or b"{}")
        if "body" in about:
            self.sent.append(about["body"])
        match request.method, request.url.path.removeprefix(base):
            case "GET", "/tags/ebay-listings":
                return httpx.Response(200 if self.release else 404, json=self.release or {})
            case "POST", "":
                self.release = {"id": 7, "body": about["body"]}
                self.published.append(about["body"])
                return httpx.Response(201, json=self.release)
            case "PATCH", "/7":
                self.release["body"] = about["body"]
                return httpx.Response(200, json=self.release)
            case "DELETE", "/7":
                self.release = None
                return httpx.Response(204)
        raise AssertionError(request.url)


@pytest.fixture
def github():
    return GitHub()


def read(github, data, shop, now=NOW, env=ENV, paused=False):
    board = ebay.Board(github.client, "o/r", "github-token")
    return ebay.update(board, data, shop.client, env, now, paused)


def test_without_keys_nothing_is_asked_and_nothing_is_kept(github, data):
    shop = Shop()
    read(github, data, shop)
    shop.asked.clear()
    assert read(github, data, shop, env={"EBAY_CLIENT_ID": "x"}) is None
    assert not shop.asked
    assert github.release is None


def test_a_listing_is_recognised_and_nothing_of_its_seller_is_kept(github, data):
    [item] = read(github, data, Shop()).items
    assert (item.product, item.unit, item.language) == ("nt-01-en", "booster_box", "en")
    assert (item.price, item.currency, item.shipping) == ("129.90", "USD", "31.00")
    assert item.ships_to_israel is True
    assert item.url == "https://www.ebay.com/itm/1"
    text = "".join(github.sent)
    for private in ("some_person", "99.1", "100**", "very-secret", "name-of-app", "a-token"):
        assert private not in text


def test_shipping_to_israel_is_claimed_only_by_the_search_that_asked_for_it(github, data):
    shop = Shop()

    def answer(request):
        shop.asked.append(request)
        if request.method == "POST":
            return httpx.Response(200, json={"access_token": "t"})
        asked = parse_qs(request.url.query.decode()).get("filter")
        return httpx.Response(200, json={"itemSummaries": [] if asked else [BOX]})

    shop.client = httpx.Client(transport=httpx.MockTransport(answer))
    [item] = read(github, data, shop).items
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
def test_other_games_and_broken_rows_are_left_out(github, data, change):
    assert read(github, data, Shop([BOX | change])).items == []


def test_a_box_is_also_found_by_its_barcode(github, data):
    """Its name in another language says too little without the code."""
    row = BOX | {"title": "Bandai Display ENTER: Naruto Uzumaki, 24 Booster, neu"}

    class ByCode(Shop):
        def answer(self, request):
            answer = super().answer(request)
            asked = parse_qs(request.url.query.decode())
            assert not ("gtin" in asked and "q" in asked)  # eBay refuses both together
            by_code = asked.get("gtin") == ["810233920491"]
            if request.method == "GET" and not by_code:
                return httpx.Response(200, json={})
            return answer

    kinds = [("booster_box", "810233920491"), ("booster_pack", "810233920484")]
    codes = [
        Barcode(unit=u, value=v, type="upc", status="verified", sources=data.products[0].sources)
        for u, v in kinds
    ]
    data = data.model_copy(
        update={
            "products": [
                p.model_copy(update={"barcodes": codes if p.id == "nt-01-en" else []})
                for p in data.products
            ]
        }
    )
    assert ebay.barcodes(data) == ["810233920491"]  # no single packs
    [item] = read(github, data, ByCode([row])).items
    assert (item.product, item.unit, item.ships_to_israel) == ("nt-01-en", "booster_box", True)


def test_what_the_words_found_stays_when_a_barcode_fails(github, data):
    class NoCodes(Shop):
        def answer(self, request):
            if b"gtin" in request.url.query:
                return httpx.Response(400, json={})
            return super().answer(request)

    record = read(github, data, NoCodes())
    assert record.problem is None and len(record.items) == 1


def test_it_is_read_about_every_three_hours(github, data):
    shop = Shop()
    read(github, data, shop)
    calls = len(shop.asked)
    assert calls * 9 < 5000 / 10  # far below what eBay allows in a day
    read(github, data, shop, NOW + timedelta(hours=1))
    assert len(shop.asked) == calls
    read(github, data, shop, NOW + timedelta(hours=3))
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
def test_a_refusal_is_named_and_old_listings_go_after_six_hours(github, data, answers, problem):
    read(github, data, Shop())
    broken = Shop(**answers)
    soon = read(github, data, broken, NOW + timedelta(hours=5))
    assert (soon.problem, soon.read_at, len(soon.items)) == (problem, NOW, 1)
    late = read(github, data, broken, NOW + timedelta(hours=6, minutes=1))
    assert (late.read_at, late.items) == (None, [])
    assert json.loads(github.release["body"])["items"] == []


def test_a_pause_does_not_keep_old_listings(github, data):
    shop = Shop()
    read(github, data, shop)
    calls = len(shop.asked)
    assert len(read(github, data, shop, NOW + timedelta(hours=5), paused=True).items) == 1
    assert read(github, data, shop, NOW + timedelta(hours=7), paused=True).items == []
    assert "itm" not in github.release["body"]
    assert len(shop.asked) == calls


def test_the_event_of_a_new_release_repeats_no_listing(github, data):
    read(github, data, Shop())
    assert github.published == [""]


def test_a_new_reading_replaces_the_old_one(github, data):
    read(github, data, Shop())
    other = BOX | {"itemId": "2", "itemWebUrl": "https://www.ebay.com/itm/2"}
    read(github, data, Shop([other]), NOW + timedelta(hours=3))
    assert "itm/2" in github.release["body"]
    assert "itm/1" not in github.release["body"]


def test_a_long_answer_still_fits_and_is_whole(github, data):
    rows = [
        BOX | {"itemId": str(n), "title": BOX["title"] + " x" * 60, "condition": "New " * 60}
        for n in range(400)
    ]
    read(github, data, Shop(rows))
    assert len(github.release["body"]) <= ebay.MAX_TEXT
    assert ebay.Ebay.model_validate_json(github.release["body"]).items


def test_the_monitoring_itself_never_sees_ebay():
    root = DATA_DIR.parent
    script = (root / ".github/workflows/monitor.yml").read_text()
    assert script.count("secrets.EBAY_CLIENT_SECRET") == 1
    assert "ebay" not in (root / "backend/ntintel/cloud.py").read_text().lower()


def test_the_log_never_holds_a_key(github, data, caplog):
    def fail(request):
        raise httpx.ConnectError(f"no way to {request.headers['authorization']}")

    shop = Shop()
    shop.client = httpx.Client(transport=httpx.MockTransport(fail))
    assert read(github, data, shop).problem == "unreachable"
    assert "Basic" not in caplog.text
