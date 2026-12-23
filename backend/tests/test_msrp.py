import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter

from ntintel.connectors import Unreadable
from ntintel.dataset import Dataset, MsrpRecord, find_problems, read_dataset
from ntintel.msrp import parse_price, premium, read_official_prices, within_premium

SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
SAMPLE = json.loads((SAMPLES / "premium_cases.json").read_text("utf-8"))
EN = "https://www.naruto-cardgame.com/en/products/"


@pytest.fixture(scope="module")
def data() -> Dataset:
    return read_dataset()


@pytest.fixture(scope="module")
def priced(data) -> Dataset:
    records = TypeAdapter(list[MsrpRecord]).validate_python(SAMPLE["records"])
    return data.model_copy(update={"msrp": records})


@pytest.mark.parametrize("case", SAMPLE["cases"], ids=lambda c: c["name"])
def test_same_premium_as_the_site(priced, case):
    price = case["price"]
    per = 1 if price and price["currency"] == "JPY" else 100
    percent = premium(
        priced,
        case["product"],
        case["unit"],
        round(price["amount"] * per) if price else None,
        price["currency"] if price else None,
        case["country"],
        SAMPLE["rates"],
        tax_included=case["tax_included"],
    )
    expected = case["percent"]
    assert percent == (None if expected is None else pytest.approx(expected, abs=1e-3))


def test_no_booster_or_deck_has_an_official_price_yet(data):
    """Fails on the day research records one: then review the pages that explain its absence."""
    priced = {r.product.rsplit("-", 1)[0] for r in data.msrp if r.price}
    assert priced == {"pcc-00", "playmat-001", "playmat-arriving"}


@pytest.mark.parametrize(
    ("percent", "limit", "passes"),
    [
        (24.9, 25, True),
        (25, 25, False),
        (0.4, 0, True),
        (1, 0, False),
        (0, -0.5, False),
        (-5, -0.5, True),
        (None, 100, False),
    ],
)
def test_limits(percent, limit, passes):
    assert within_premium(percent, limit) is passes


@pytest.mark.parametrize(
    ("text", "price"),
    [
        ("COMING SOON", None),
        ("20 USD", (2000, "USD", None)),
        ("$35 (+tax)", (3500, "USD", False)),
        ("￥3,850(税込)", (3850, "JPY", True)),
        ("¥ 3,850(税込)", (3850, "JPY", True)),
        ("1パック 220円(税込)", (220, "JPY", True)),
        ("$4.99 per pack", (499, "USD", None)),
        ("HK$40", (4000, "HKD", None)),
        ("1,234.50 EUR", (123450, "EUR", None)),
    ],
)
def test_official_price_texts(text, price):
    assert parse_price(text) == price


@pytest.mark.parametrize("text", ["$4.99 / $119.76", "4.99", "40 zł"])
def test_unclear_official_price_is_reported_not_guessed(text):
    with pytest.raises(Unreadable):
        parse_price(text)


def card(path: str, price: str | None) -> str:
    row = f"<dl><dt>MSRP</dt> <dd>{price}</dd></dl>" if price else ""
    return f'<a class="cardBox" href="{path}"><div class="cardTitle">Item</div>{row}</a>'


def read(data, *cards: str):
    return read_official_prices(f"<main>{''.join(cards)}</main>", EN, data)


def test_reads_only_the_prices_that_are_printed(data):
    [found] = read(
        data,
        card("/en/products/boosters/nt01.php", "COMING SOON"),
        card("/en/products/accessories/playmat001.php", "40 USD"),
    )
    assert (found.product, found.region, found.unit) == ("playmat-001-en", "global", "accessory")
    assert (found.amount_minor, found.currency, found.tax_included) == (4000, "USD", None)


def test_booster_price_needs_a_stated_unit(data):
    path = "/en/products/boosters/nt01.php"
    assert read(data, card(path, "$4.99"))[0].unit is None
    assert read(data, card(path, "$4.99 per pack"))[0].unit == "booster_pack"
    assert read(data, card(path, "$119.76 / BOX"))[0].unit == "booster_box"


def test_all_coming_soon_differs_from_a_missing_list(data):
    assert read(data, card("/en/products/boosters/nt01.php", "COMING SOON")) == []
    assert read(data, card("/asia-en/products/boosters/nt01.php", None)) == []
    with pytest.raises(Unreadable):
        read_official_prices("<main><p>New design</p></main>", EN, data)


def changed(data: Dataset, product: str, **changes) -> list[str]:
    raw = data.model_dump()
    next(r for r in raw["msrp"] if r["product"] == product).update(changes)
    return find_problems(Dataset.model_validate(raw))


def test_official_price_must_come_from_bandai(data):
    shop = {"url": "https://shop.example/", "checked_at": "2026-12-23T12:00:00Z"}
    problems = changed(data, "pcc-00-en", source={**shop, "kind": "retailer_page"})
    assert problems == ["msrp pcc-00-en/global/premium: needs Bandai's own page as its source"]


def test_price_and_state_must_agree(data):
    problems = changed(data, "nt-01-en", price={"amount": 4.99, "currency": "USD"})
    assert "msrp nt-01-en/global/booster_pack: state and price disagree" in problems
    assert "product nt-01-en: msrp disagrees with msrp.json" in problems
