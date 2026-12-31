import json
from datetime import UTC, datetime
from pathlib import Path

import pytest
from pydantic import TypeAdapter

from ntintel.connectors import Unreadable
from ntintel.dataset import Dataset, Money, MsrpRecord, find_problems
from ntintel.msrp import (
    AskingPrice,
    OfficialPrice,
    OfficialReading,
    estimated_premium,
    estimated_price,
    merge_readings,
    note_reading,
    of_another_edition,
    parse_price,
    premium,
    read_official_prices,
    recalculate,
    within_premium,
)

PRICE_JA = "メーカー希望小売価格 240円(税込)"
SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
SAMPLE = json.loads((SAMPLES / "premium_cases.json").read_text("utf-8"))
CATALOGUE = json.loads((SAMPLES / "msrp_catalogue.json").read_text("utf-8"))
EN = "https://www.naruto-cardgame.com/en/products/"


@pytest.fixture(scope="module")
def data() -> Dataset:
    """A fixed catalogue, so that new research cannot fail these tests."""
    return Dataset.model_validate({name: CATALOGUE.get(name, []) for name in Dataset.model_fields})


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
        ("CA$5", (500, "CAD", None)),
        ("AU$5", (500, "AUD", None)),
        ("A$5", (500, "AUD", None)),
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


def test_reads_a_price_that_is_only_a_line_of_text(data):
    def line(text: str) -> str:
        return f'<a href="./accessories/playmat001.php"><p>Others</p><p>Item</p><p>{text}</p></a>'

    [found] = read(data, line("MSRP $40.00"))
    assert (found.product, found.amount_minor, found.currency) == ("playmat-001-en", 4000, "USD")
    with pytest.raises(Unreadable):  # An edition's price does not move to another currency.
        read(data, line("メーカー希望小売価格 4,730円(税込)"))
    assert parse_price("4,730円(税込)") == (4730, "JPY", True)


def test_the_same_path_on_two_sites_is_two_editions(data):
    """The Japanese One Piece prices were once replaced by those of the English site."""
    raw = data.model_dump(mode="json")
    model = next(r for r in raw["msrp"] if r["product"] == "nt-01-en" and r["region"] == "global")

    def record(product: str, region: str, host: str, price: dict) -> dict:
        source = {**model["source"], "url": f"https://{host}/products/nt01.html"}
        known = {"unit": "booster_pack", "state": "published", "price": price, "source": source}
        return {**model, **known, "product": product, "region": region}

    raw["msrp"] = [
        record("nt-01-en", "global", "en.cards.example", {"amount": 4.99, "currency": "USD"}),
        record("nt-01-ja", "japan", "www.cards.example", {"amount": 240, "currency": "JPY"}),
    ]
    both = Dataset.model_validate(raw)

    def one(host: str, text: str) -> OfficialPrice:
        page = f'<a href="/products/nt01.html"><p>NT-01</p><p>{text}</p></a>'
        [found] = read_official_prices(page, f"https://{host}/products/", both)
        return found

    english, japanese = one("en.cards.example", "MSRP $4.99"), one("www.cards.example", PRICE_JA)
    assert (english.product, english.amount_minor) == ("nt-01-en", 499)
    assert (japanese.product, japanese.amount_minor) == ("nt-01-ja", 240)
    # The list does not say that the price is of a pack, but the product's own page did.
    assert english.unit == japanese.unit == "booster_pack"
    assert one("www.cards.example", PRICE_JA.replace("240", "260")).unit is None
    assert of_another_edition(both.msrp, "nt-01-ja", english.url)
    assert not of_another_edition(both.msrp, "nt-01-ja", japanese.url)
    assert not of_another_edition(both.msrp, "nt-01-ja", "https://www.cards.example/products/x")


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


# ---------- Following a price over time ----------

NT = "nt-01-en"
RATES = {"USD": 0.25}


def day(month: int, number: int = 1) -> datetime:
    return datetime(2027, month, number, tzinfo=UTC)


def pack(minor: int, tax: bool | None = None, product: str = NT) -> OfficialPrice:
    return OfficialPrice(product, "global", "booster_pack", minor, "USD", tax, f"{EN}nt01.php")


def follow(data: Dataset, *steps: tuple[OfficialPrice, datetime]):
    readings: list[OfficialReading] = []
    changes = []
    for price, at in steps:
        readings, change = note_reading(readings, price, data.msrp, at)
        changes.append(change)
    return readings, changes


def nt01(records: list[MsrpRecord]) -> MsrpRecord:
    return next(r for r in records if (r.product, r.region) == (NT, "global"))


def test_every_replaced_price_is_kept(data):
    readings, changes = follow(
        data, (pack(499), day(2)), (pack(499), day(3)), (pack(549), day(4)), (pack(599), day(5))
    )
    assert [c and c.field for c in changes] == ["price", None, "price", "price"]
    assert changes[0].before is None
    assert (changes[2].ref, changes[2].at) == (f"{NT}/global/booster_pack", day(4))
    [reading] = readings
    assert [p.amount_minor for p in reading.history] == [499, 549]

    record = nt01(merge_readings(data.msrp, readings))
    assert record.price.amount == 5.99
    assert [(h.price.amount, h.seen_at, h.replaced_at) for h in record.history] == [
        (4.99, day(2), day(4)),
        (5.49, day(4), day(5)),
    ]
    merged = data.model_copy(update={"msrp": merge_readings(data.msrp, readings)})
    assert [p for p in find_problems(merged, now=day(6)) if p.startswith("msrp")] == []


def test_merging_twice_changes_nothing_more(data):
    readings, _ = follow(data, (pack(499), day(2)), (pack(549), day(4)))
    once = merge_readings(data.msrp, readings)
    assert merge_readings(once, readings) == once


def test_tax_wording_alone_is_a_tax_change(data):
    _, changes = follow(data, (pack(499), day(2)), (pack(499, tax=False), day(3)))
    assert (changes[1].field, changes[1].before.tax_included) == ("tax", None)


def test_first_reading_of_a_researched_price_is_no_change(data):
    known = OfficialPrice("playmat-001-en", "global", "accessory", 4000, "USD", None, EN)
    readings, changes = follow(data, (known, day(1)))
    assert changes == [None]
    record = next(r for r in data.msrp if r.product == "playmat-001-en" and r.price)
    assert readings[0].first_seen_at == record.seen_at


def test_a_researched_price_is_the_one_replaced(data):
    dearer = OfficialPrice("playmat-001-en", "global", "accessory", 4500, "USD", None, EN)
    readings, [change] = follow(data, (dearer, day(1)))
    assert change.before.amount_minor == 4000
    record = next(
        r for r in merge_readings(data.msrp, readings) if r.product == "playmat-001-en" and r.price
    )
    assert [h.price.amount for h in record.history] == [40]


def test_older_live_data_without_history_still_loads(data):
    readings, _ = follow(data, (pack(499), day(2)))
    raw = readings[0].model_dump(mode="json")
    del raw["history"]
    assert OfficialReading.model_validate(raw).history == []


def test_premiums_before_and_after_a_change(data):
    readings, changes = follow(data, (pack(500), day(2)), (pack(600), day(4)))
    merged = data.model_copy(update={"msrp": merge_readings(data.msrp, readings)})

    def percent(at):
        return premium(merged, NT, "booster_box", 18000, "USD", "US", RATES, at=at)

    assert [percent(at) for at in (day(1), day(3), day(4), None)] == [None, 50, 25, 25]

    def box(shop: str, minor: int | None, product: str = NT) -> AskingPrice:
        return AskingPrice(shop, product, "booster_box", minor, "USD", "US")

    listings = [box("a", 18000), box("no-price", None), box("other", 18000, "nt-01-ja")]
    [found] = recalculate(merged, changes[1], listings, RATES)
    assert (found.listing.supplier, found.before, found.after) == ("a", 50, 25)
    [first] = recalculate(merged, changes[0], listings, RATES)
    assert (first.before, first.after) == (None, 50)


def test_the_latest_look_at_the_page_wins_over_research(data):
    readings, _ = follow(data, (pack(499), day(2)))
    record = nt01(merge_readings(data.msrp, readings))
    typo = record.model_copy(update={"price": Money(amount=9.99, currency="USD")})
    late = [readings[0].model_copy(update={"checked_at": day(3)})]
    fixed = nt01(merge_readings([typo], late))
    assert (fixed.price.amount, fixed.seen_at) == (4.99, day(3))
    assert [h.price.amount for h in fixed.history] == [9.99]


# ---------- The estimate ----------

ESTIMATES = [
    ("nt-01-en", "booster_pack", 4.82, "USD"),
    ("nt-01-en", "booster_box", 115.64, "USD"),
    ("nt-01-en", "booster_case", 1387.73, "USD"),
    ("nt-01-ja", "booster_pack", 228, "JPY"),
    ("st-01-en", "starter_deck", 13.79, "USD"),
    ("st-03-ja", "starter_deck", 1139, "JPY"),
]


@pytest.mark.parametrize(("product", "unit", "amount", "currency"), ESTIMATES)
def test_estimate_is_the_launch_price_plus_the_markup(data, product, unit, amount, currency):
    found = estimated_price(data, product, unit)
    assert (found.price.amount, found.price.currency) == (amount, currency)
    assert found.url


@pytest.mark.parametrize(
    ("product", "unit"),
    [
        ("nt-01-ja", "booster_box"),  # its packaging is not published
        ("st-01-en", "starter_display"),  # stated by one source only
        ("dp-01-en", "double_pack"),
        ("pcc-00-en", "premium"),  # has an official price
    ],
)
def test_no_estimate_without_a_sound_basis(data, product, unit):
    assert estimated_price(data, product, unit) is None


def test_an_official_price_ends_the_estimate(priced):
    assert estimated_price(priced, NT, "booster_box") is None
    assert estimated_premium(priced, NT, "booster_box", 12000, "USD", RATES) is None


def test_the_estimate_never_counts_as_an_official_price(data):
    assert premium(data, NT, "booster_box", 12000, "USD", "US", RATES) is None
    over = estimated_premium(data, NT, "booster_box", 23128, "USD", RATES)
    assert over == pytest.approx(100, abs=1e-3)


@pytest.mark.parametrize("kind", ["deposit", "interest"])
def test_a_deposit_is_never_measured(priced, data, kind):
    assert premium(priced, NT, "booster_box", 12000, "USD", "US", RATES, price_kind=kind) is None
    assert estimated_premium(data, NT, "booster_box", 9999, "USD", RATES, price_kind=kind) is None
