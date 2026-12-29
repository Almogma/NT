"""Short-pass fairness, HTTP cooldown and public source identity."""

from datetime import timedelta

import pytest
from test_radar_priority import MINUTE, NOW, check, listing

from ntintel import cloud
from ntintel.cloud import Pass, State
from ntintel.dataset import read_dataset
from ntintel.fetch import FetchError


@pytest.fixture(scope="module")
def dataset():
    return read_dataset()


def test_only_one_overdue_slot_per_store_and_platform_quarter(dataset, monkeypatch):
    monkeypatch.setattr(cloud, "QUICK_PAGES", 4)
    urgent = [listing("first", "box"), listing("first", "case"), listing("first", "deck")]
    urgent.append(listing("other"))
    delayed = [listing("first", "old"), listing("first", "older"), listing("other", "old")]
    run = check(dataset, urgent + delayed)
    for page, age in zip(delayed, [25, 35, 20], strict=True):
        run.state.sources[page.id].last_attempt_at = NOW - age * MINUTE
    assert set(w.id for w in run._due_quickly()) == {w.id for w in urgent}
    run.sentinel = True
    pages = run._due_quickly()
    assert len(pages) == 4
    assert pages[0] == delayed[1]
    assert urgent[0] in pages and urgent[1] in pages and urgent[3] in pages
    run.state.sources[delayed[1].id].next_run_at = NOW + 5 * MINUTE
    assert run._due_quickly()[0] == delayed[0]


@pytest.mark.parametrize("folder", ["shop", "products"])
def test_store_retry_after_survives_publishing_and_early_passes(dataset, folder):
    class Busy:
        def get(self, url):
            raise FetchError("Too many requests", 429, retry_after=3600)

    first, second = [listing("busy", name, folder) for name in ("a", "b")]
    run = check(dataset, [first, second])
    run.sentinel = True
    run.fetcher = Busy()
    run.run()
    assert run.read == [first]
    state = State.model_validate_json(run.state.model_dump_json())
    before = NOW + timedelta(minutes=59)
    other = Pass(run.data, run.live, state, None, before, sentinel=True)
    assert other._due() == []
    assert other._due_quickly() == []
    other.now += MINUTE
    assert first in other._due_quickly() and second in other._due()
    assert "host_retry_at" not in State().model_dump()


@pytest.mark.parametrize("asked, waits", [(None, None), (60, MINUTE)])
def test_a_shopify_refusal_costs_no_more_than_the_shop_asked(dataset, asked, waits):
    class Busy:
        def get(self, url):
            raise FetchError("Too many requests", 429, retry_after=asked)

    page = listing("busy", folder="products")
    run = check(dataset, [page])
    run.sentinel = True
    run.fetcher = Busy()
    run.run()
    until = run.state.host_retry_at.get("busy.example")
    assert until == (waits and NOW + waits)


def test_public_identity_includes_false_reliability_and_excludes_non_products(dataset):
    box = listing("first", reliable=False)
    private = listing("hidden", publish=False)
    shop = listing("other").model_copy(update={"offer": None, "connector": "shop_page"})
    run = check(dataset, [box, private, shop])
    run._publish()
    product, menu = run.live.model_dump()["sources"]
    assert product["offer"] == box.offer.model_dump()
    assert product["status_reliable"] is False
    assert "offer" not in menu and "status_reliable" not in menu
    legacy = {k: v for k, v in product.items() if k not in {"offer", "status_reliable"}}
    assert cloud.SourceHealth.model_validate(legacy).model_dump() == legacy


def test_a_refusal_by_shopify_does_not_cost_a_page_its_turn(dataset, monkeypatch):
    monkeypatch.setattr(cloud, "QUICK_PAGES", 4)
    urgent = [listing(f"shop{n}", folder="products") for n in range(4)]
    refused = listing("refused", folder="products")
    broken = listing("broken", folder="products")
    run = check(dataset, [*urgent, refused, broken])
    run.sentinel = True
    for page, status in ((refused, 429), (broken, 500)):
        source = run.state.sources[page.id]
        source.last_attempt_at = NOW - 200 * MINUTE
        source.last_status, source.failures, source.last_error = status, 3, "failed"
        source.next_run_at = NOW + 20 * MINUTE
    pages = run._due_quickly()
    assert pages[0] == refused
    assert broken not in pages
    assert len(pages) == 4
