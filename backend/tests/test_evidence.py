"""The evidence behind each fact, on the real dataset."""

import json
from datetime import timedelta

import pytest
from pinned import pinned
from test_daily import NOW, OFFER, SAMPLES, Days, edit_offer
from test_lifecycle import edit_supplier

from ntintel import evidence, runs
from ntintel.dataset import Money, Term, read_dataset
from ntintel.evidence import EXCERPT, Seen, Subject, Vault, file_name, fingerprint, may_quote
from ntintel.items import Text


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def term(text: str, at, **fields) -> Term:
    return Term(
        **{
            "topic": "cancellation",
            "text": text,
            "text_he": f"{text} (עברית)",
            "url": "https://nosolomerch.com/terms",
            "checked_at": at,
            "kind": "official_statement",
            **fields,
        }
    )


def subject(*seen: Seen) -> Subject:
    return Subject("event", "e", Text(en="E", he="E"), "https://a.test", facts={"start": [*seen]})


def keep(vault: Vault, *seen: Seen, log=None, run=None, now=NOW, barred=()):
    vault.update([subject(*seen)], log or runs.Runs(), run, now, barred)
    return vault.records["event", "e"].facts["start"]


def test_a_new_price_keeps_the_evidence_of_the_old_one(days, data):
    days.check(hours=1)
    later = NOW + timedelta(hours=2)
    days.data = edit_offer(data, price=Money(amount=175, currency="EUR"), checked_at=later)
    days.check(hours=2)
    new, old = days.files.evidence.records["opportunity", OFFER].facts["price"]
    assert (old.value, new.value) == ("EUR 140.00", "EUR 175.00")
    assert (old.amount.minor, new.amount.minor) == (14000, 17500)
    assert new.first_at == later > old.last_at
    assert old.fingerprint != new.fingerprint
    assert {old.method, new.method} == {"research"}


def test_a_changed_policy_keeps_both_wordings(days, data):
    first, second = NOW - timedelta(days=9), NOW
    days.data = edit_supplier(data, terms=[term("Refundable deposit", first, quote="refundable")])
    days.check(hours=1)
    days.data = edit_supplier(data, terms=[term("Non-refundable deposit", second)])
    days.check(hours=1)
    new, old = days.files.evidence.records["supplier", "nosolomerch"].facts["cancellation"]
    assert (old.value, old.excerpt, old.first_at) == ("Refundable deposit", "refundable", first)
    assert (new.value, new.he) == ("Non-refundable deposit", "Non-refundable deposit (עברית)")
    days.data = edit_supplier(data, terms=[])
    days.check(hours=1)
    gone, *before = days.files.evidence.records["supplier", "nosolomerch"].facts["cancellation"]
    assert gone.value is None
    assert before == [new, old]


def test_the_same_again_moves_only_the_last_date(tmp_path):
    vault, log = Vault(tmp_path), runs.Runs()
    keep(vault, Seen("1", "https://a.test", NOW))
    keep(vault, Seen("1", "https://a.test", NOW), log=log)
    [reading] = keep(vault, Seen("1", "https://a.test", NOW + timedelta(days=1)))
    assert (reading.first_at, reading.last_at) == (NOW, NOW + timedelta(days=1))
    assert reading.times == 2


def test_only_records_with_something_new_are_written(tmp_path):
    vault = Vault(tmp_path)
    keep(vault, Seen("1", "https://a.test", NOW))
    vault.store(NOW)
    assert (tmp_path / "evidence/event/e.json").exists()
    again = Vault(tmp_path)
    assert again.records == vault.records
    keep(again, Seen("1", "https://a.test", NOW))
    assert not again.touched


def test_earlier_prices_are_taken_in_once(tmp_path):
    vault = Vault(tmp_path)
    seen = [Seen(str(n), "https://a.test", NOW + timedelta(days=n)) for n in range(3)]
    assert [r.value for r in keep(vault, *seen)] == ["2", "1", "0"]
    assert [r.value for r in keep(vault, *seen)] == ["2", "1", "0"]


def test_what_was_never_known_is_not_a_reading(tmp_path):
    vault = Vault(tmp_path)
    vault.update([subject(Seen(None, "https://a.test", NOW))], runs.Runs(), None, NOW)
    assert not vault.records


def test_a_reading_names_its_run_or_says_that_there_is_none(tmp_path):
    log = runs.Runs()
    log.add(
        runs.Run(
            id="research-1",
            agent="research",
            started_at=NOW - timedelta(hours=1),
            finished_at=NOW,
            status="ok",
            trigger="schedule",
        )
    )
    vault = Vault(tmp_path)
    [early] = keep(vault, Seen("0", "https://a.test", NOW - timedelta(days=1)), log=log)
    assert early.run is None
    found = keep(vault, Seen("1", "https://a.test", NOW - timedelta(minutes=9)), log=log)
    assert found[0].run == "research-1"
    read = Seen("2", "https://a.test", NOW, connector="product_page")
    newest = keep(vault, read, log=log, run="github:7.1")[0]
    assert (newest.run, newest.method, newest.connector) == (
        "github:7.1",
        "monitoring",
        "product_page",
    )


def test_wording_is_short_and_only_where_it_may_be_shown(tmp_path):
    vault = Vault(tmp_path)
    [reading] = keep(vault, Seen("1", "https://shop.test", NOW, quote="word " * 200))
    assert len(reading.excerpt) == EXCERPT
    assert not may_quote("https://www.naruto-cardgame.com/en/", ())
    assert not may_quote("https://www.shop.test/x", ["shop.test"])
    assert may_quote("https://notshop.test/x", ["shop.test"])


def test_a_reworded_policy_has_another_fingerprint_and_spacing_has_not():
    assert fingerprint("No refunds", "All sales final") != fingerprint("No refunds", "Final sale")
    assert fingerprint("No refunds", "All  sales\nfinal") == fingerprint(
        "No refunds", "All sales final"
    )


def test_every_shop_that_bars_publishing_gives_no_wording(days, data):
    days.check(hours=1)
    barred = evidence.barred_hosts(data)
    assert barred
    for record in days.files.evidence.records.values():
        for readings in record.facts.values():
            for reading in readings:
                assert not reading.excerpt or may_quote(reading.url, barred)


def test_the_files_hold_what_the_specification_asks_for(days, data):
    days.check(hours=1)
    names = {name.split("/")[0] for r in days.files.evidence.records.values() for name in r.facts}
    assert names >= {
        "price",
        "preorder",
        "allocation",
        "deposit",
        "refund",
        "cancellation",
        "shipping_cost",
        "reviews",
        "review_summary",
        "packaging",
    }
    refs = [file_name(ref) for _, ref in days.files.evidence.records]
    assert len(set(refs)) == len(refs)


def test_the_samples_of_the_site_have_this_shape():
    text = (SAMPLES / "evidence.json").read_text()
    record = evidence.Record.model_validate_json(text)
    assert json.loads(record.model_dump_json()) == json.loads(text)
