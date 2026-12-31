from datetime import UTC, datetime

import pytest
from pydantic import HttpUrl, ValidationError

from ntintel.dataset import (
    Dataset,
    Destination,
    EuropeDelivery,
    excluded_hosts,
    find_problems,
    read_dataset,
)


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


def test_account_facts_need_their_sources(data):
    index = next(i for i, a in enumerate(data.accounts) if a.supplier == "lorenzone")
    assert find_problems(altered(data, "accounts", index, paid_membership=None)) == [
        "account lorenzone: a paid benefit needs the price of the membership"
    ]
    assert find_problems(altered(data, "accounts", index, automation="unchecked")) == [
        "account lorenzone: its stance on automated reading needs a source"
    ]
    assert find_problems(altered(data, "accounts", index, supplier="nobody")) == [
        "account nobody: unknown supplier"
    ]


def test_accounts_have_no_place_for_private_details(data):
    with pytest.raises(ValidationError):
        altered(data, "accounts", 0, password="secret")


def test_offer_must_point_at_known_records(data):
    problems = find_problems(altered(data, "offers", 0, supplier="nobody", unit="pallet"))
    assert "offer nobody/nt-01-en/pallet: unknown supplier" in problems
    assert "offer nobody/nt-01-en/pallet: unknown unit" in problems


def test_check_dates_cannot_be_in_the_future(data):
    assert find_problems(data, now=datetime(2026, 1, 1, tzinfo=UTC))


def test_placeholder_price_of_zero_is_rejected(data):
    with pytest.raises(ValidationError):
        altered(data, "offers", 0, price={"amount": 0, "currency": "EUR"})


def test_one_rule_of_a_kind_holds_on_every_day(data):
    rules = [r.model_dump() for r in data.import_rules]
    vat = next(r for r in rules if r["topic"] == "vat")

    def problems(*changed: dict) -> list[str]:
        others = [r for r in rules if r["topic"] != "vat"]
        return find_problems(
            Dataset.model_validate(data.model_dump() | {"import_rules": [*others, *changed]})
        )

    later = vat | {"id": "vat-next", "valid_from": "2030-01-01"}
    assert problems(vat | {"valid_to": "2029-12-31"}, later) == []
    assert problems(vat, later) == ["import rule vat: 2 hold on 2030-01-01"]
    assert problems(vat | {"valid_to": "2029-06-30"}, later) == [
        "import rule vat: 0 hold on 2029-07-01"
    ]
    assert problems(vat | {"valid_from": "2027-01-01", "valid_to": "2020-01-01"})[0] == (
        f"import rule {vat['id']}: ends before it starts"
    )


def test_a_rule_about_parcels_together_says_how_many_hours(data):
    index = next(i for i, r in enumerate(data.import_rules) if r.topic == "one_shipment")
    assert find_problems(altered(data, "import_rules", index, hours=None)) == [
        f"import rule {data.import_rules[index].id}: has no value"
    ]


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


def test_only_a_confirmed_official_channel_can_verify_a_post(data):
    index = next(i for i, p in enumerate(data.posts) if p.id == "distributor-info")
    assert find_problems(altered(data, "posts", index, status="verified")) == [
        "post distributor-info: verified without an official source"
    ]


def test_same_post_cannot_be_recorded_twice(data):
    raw = data.model_dump()
    first = raw["posts"][0]
    raw["posts"].append({**first, "id": "copy"})
    assert find_problems(Dataset.model_validate(raw)) == [f"post copy: same post as {first['id']}"]


def test_post_must_point_at_known_records(data):
    problems = find_problems(altered(data, "posts", 0, channel="nowhere", products=["nt-99"]))
    label = f"post {data.posts[0].id}"
    assert f"{label}: unknown channel" in problems
    assert f"{label}: unknown product nt-99" in problems


def test_post_quote_stays_short(data):
    with pytest.raises(ValidationError):
        altered(data, "posts", 0, original="x" * 301)


def test_channel_cannot_be_listed_twice(data):
    raw = data.model_dump()
    raw["channels"].append({**raw["channels"][0], "id": "copy"})
    assert any("listed twice" in p for p in find_problems(Dataset.model_validate(raw)))


@pytest.mark.parametrize(
    ("changes", "problem"),
    [
        ({"time_zone": None}, "hours need a known time zone"),
        ({"time_zone": "Asia/Konoha"}, "hours need a known time zone"),
        ({"opens_at": "2027-01-09T00:30:00+09:00"}, "opens on another day than it starts"),
        ({"closes_at": "2027-01-18T00:30:00+09:00"}, "closes on another day than it ends"),
        ({"opens_at": None, "closes_at": None}, "a time zone without hours"),
    ],
)
def test_hours_fall_on_the_days_of_their_event(data, changes, problem):
    index = next(i for i, e in enumerate(data.events) if e.id == "jp-general-1")
    assert find_problems(altered(data, "events", index, **changes)) == [
        f"event jp-general-1: {problem}"
    ]


def test_a_forwarder_fee_needs_an_amount_unless_it_only_gives_free_days():
    data = read_dataset()
    forwarder = next(f for f in data.forwarders if f.id == "shipmycards")
    fee = forwarder.tariff[0].model_copy(update={"amount": None})
    broken = forwarder.model_copy(update={"tariff": [fee]})
    problems = find_problems(data.model_copy(update={"forwarders": [broken]}))
    assert "forwarder shipmycards: incoming fee is incomplete" in problems


def test_an_import_rule_needs_the_value_its_topic_is_about():
    data = read_dataset()
    vat = next(r for r in data.import_rules if r.topic == "vat")
    broken = vat.model_copy(update={"percent": None})
    problems = find_problems(data.model_copy(update={"import_rules": [broken]}))
    assert "import rule vat: has no value" in problems


@pytest.mark.parametrize("place", ["arizona", "shipmycards"])
def test_delivery_in_the_usa_is_no_evidence_for_a_narrower_destination(place):
    data = read_dataset()
    supplier = next(s for s in data.suppliers if s.shipping.usa and s.shipping.usa.answer == "yes")
    record = Destination(status="policy", evidence=supplier.shipping.usa.evidence)
    shipping = supplier.shipping.model_copy(update={place: record})
    broken = supplier.model_copy(update={"shipping": shipping})
    others = [broken if s is supplier else s for s in data.suppliers]
    problems = find_problems(data.model_copy(update={"suppliers": others}))
    assert f"supplier {supplier.id}: the evidence for {place} never mentions it" in problems


@pytest.mark.parametrize(
    ("said", "answer", "netherlands", "problem"),
    [
        ("Ships worldwide.", "yes", None, "the evidence for Europe never names it"),
        ("Ships to the whole EU.", "yes", "yes", "the evidence never names the Netherlands"),
        ("Italy only.", "no", None, None),
        ("All 27 EU countries, the Netherlands included.", "yes", "yes", None),
        ("The Netherlands only.", "no", "yes", "a shop that delivers to the Netherlands"),
    ],
)
def test_an_answer_about_europe_rests_on_a_page_that_names_it(
    data, said, answer, netherlands, problem
):
    supplier = next(s for s in data.suppliers if s.shipping.usa)
    claim = supplier.shipping.usa.evidence[0].model_copy(update={"text": said})
    europe = EuropeDelivery(answer=answer, netherlands=netherlands, evidence=[claim])
    shipping = supplier.shipping.model_copy(update={"europe": europe})
    changed = supplier.model_copy(update={"shipping": shipping})
    others = [changed if s is supplier else s for s in data.suppliers]
    found = [
        p
        for p in find_problems(data.model_copy(update={"suppliers": others}))
        if p.startswith(f"supplier {supplier.id}:")
    ]
    assert [problem in p for p in found] == ([True] if problem else [])


@pytest.mark.parametrize("name", ["suppliers", "research_backlog"])
def test_a_shop_the_owner_left_out_cannot_return(data, name):
    host = min(excluded_hosts())
    row = getattr(data, name)[0]
    back = row.model_copy(update={"website": HttpUrl(f"https://store.{host}/shop")})
    problems = find_problems(data.model_copy(update={name: [back, *getattr(data, name)[1:]]}))
    assert any("the owner left this shop out" in p for p in problems)


def test_postage_belongs_to_a_warehouse_and_goes_up_with_the_weight():
    data = read_dataset()
    redbox = next(f for f in data.forwarders if f.id == "redbox-parcel")
    [first, *_] = redbox.postage
    wrong = first.model_copy(update={"warehouse": "JP", "steps": first.steps[::-1]})
    broken = redbox.model_copy(update={"postage": [wrong]})
    problems = find_problems(data.model_copy(update={"forwarders": [broken]}))
    assert "forwarder redbox-parcel: postage from a warehouse it does not have" in problems
    assert "forwarder redbox-parcel: postage steps are not in order" in problems
