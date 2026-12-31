import json
from datetime import UTC, datetime, timedelta

import pytest

from ntintel import trust
from ntintel.credibility import assess
from ntintel.dataset import find_problems, read_dataset
from ntintel.trust import due, file_reading, lost_readings, review_flags, update

NOW = datetime(2027, 1, 10, 12, 0, tzinfo=UTC)
STORE = "jumpichiban"


@pytest.fixture(scope="module")
def data():
    return read_dataset()


def record_of(data, supplier=STORE):
    return next(c for c in data.credibility if c.supplier == supplier)


def edit(data, supplier=STORE, **fields):
    """The dataset with one credibility record changed."""
    records = [
        c.model_copy(update=fields) if c.supplier == supplier else c for c in data.credibility
    ]
    return data.model_copy(update={"credibility": records})


def edit_page(data, supplier=STORE, **fields):
    first, *rest = record_of(data, supplier).reviews
    return edit(data, supplier, reviews=[first.model_copy(update=fields), *rest])


def reading(review, days, **fields):
    """What the page showed so many days before its last reading."""
    then = trust.readings(review)[-1]
    moment = review.as_of - timedelta(days=days)
    return then.model_copy(update={"as_of": moment, "checked_at": moment, **fields})


def flags(data, *earlier, **fields):
    changed = edit_page(data, themes=[], history=list(earlier), **fields)
    return {f.kind: f for f in review_flags(record_of(changed), NOW.date())}


def test_nothing_new_adds_no_entry(data):
    first = update(None, data, NOW)
    assert first.suppliers.keys() == {s.id for s in data.suppliers}
    assert [r.kind for r in first.suppliers[STORE].entries[0].reasons] == ["first"]
    later = update(first, data, NOW + timedelta(minutes=30))
    assert later.suppliers == first.suppliers


def test_a_worse_rating_changes_the_score_and_says_why(data):
    first = update(None, data, NOW)
    at = NOW + timedelta(days=1)
    worse = update(first, edit_page(data, rating=2.0), at).suppliers[STORE]
    new, old = worse.entries
    assert new.at == at and new.score < old.score
    page = record_of(data).reviews[0]
    (reason,) = new.reasons
    assert (reason.kind, reason.url) == ("reviews", str(page.url))
    assert reason.before == f"{page.rating:g}/5 ({page.count})"
    assert reason.after == f"2/5 ({page.count})"
    assert [f.kind for f in worse.flags] == ["score_drop"]


def test_a_new_risk_and_its_end_are_named(data):
    risk = next(r for c in data.credibility for r in c.risks if r.severity == 3)
    first = update(None, data, NOW)
    risky = update(first, edit(data, risks=[risk]), NOW)
    (reason,) = risky.suppliers[STORE].entries[0].reasons
    assert (reason.kind, reason.name, reason.url) == ("risk", risk.rule, str(risk.url))
    calm = update(risky, data, NOW)
    assert [r.kind for r in calm.suppliers[STORE].entries[0].reasons] == ["risk_gone"]


def test_a_change_in_the_supplier_record_is_named(data):
    suppliers = [
        s.model_copy(update={"contacts": []}) if s.id == STORE else s for s in data.suppliers
    ]
    without = data.model_copy(update={"suppliers": suppliers})
    entry = update(update(None, data, NOW), without, NOW).suppliers[STORE].entries[0]
    assert [(r.kind, r.name, r.after) for r in entry.reasons] == [("part", "contact", None)]


def test_age_alone_is_called_age(data):
    much_later = NOW + timedelta(days=900)
    entry = update(update(None, data, NOW), data, much_later).suppliers[STORE].entries[0]
    assert {r.kind for r in entry.reasons} == {"time"}


def test_a_new_method_is_not_blamed_on_the_supplier(data):
    first = update(None, data, NOW)
    known = first.suppliers[STORE]
    known.evidence.method = "older"
    known.entries[0].score = 99
    after = update(first, data, NOW).suppliers[STORE]
    assert [r.kind for r in after.entries[0].reasons] == ["method"]
    assert after.flags == []


def test_a_supplier_that_left_keeps_its_history(data):
    first = update(None, data, NOW)
    rest = [s for s in data.suppliers if s.id != STORE]
    after = update(first, data.model_copy(update={"suppliers": rest}), NOW)
    assert after.suppliers[STORE] == first.suppliers[STORE]


def test_the_file_survives_a_round_trip(data):
    first = update(None, data, NOW)
    assert trust.Trust.model_validate_json(first.model_dump_json()) == first


def test_flags_need_a_real_change(data):
    page = record_of(data).reviews[0].model_copy(update={"rating": 4.5, "one_star_percent": 3})
    now = {"rating": 4.5, "one_star_percent": 3}
    assert flags(data, **now) == {}
    assert flags(data, reading(page, 30, rating=4.7), **now) == {}
    drop = flags(data, reading(page, 30, rating=4.8), **now)["rating_drop"]
    assert (drop.before, drop.after) == ("4.8", "4.5")
    assert flags(data, reading(page, 300, rating=4.8), **now) == {}  # too long ago
    angry = flags(data, reading(page, 30), rating=4.5, one_star_percent=8)
    assert list(angry) == ["one_star_rise"]


def test_lost_and_sudden_reviews_are_flagged(data):
    page = record_of(data).reviews[0]
    fewer = flags(data, reading(page, 30), count=page.count * 9 // 10)
    assert list(fewer) == ["reviews_removed"]
    many = flags(data, reading(page, 20), count=page.count * 3 // 2 + 1)
    assert list(many) == ["review_burst"]
    assert flags(data, reading(page, 60), count=page.count * 3 // 2 + 1) == {}


def test_repeated_recent_complaints_about_money_are_flagged(data):
    theme = record_of(data).reviews[0].themes[0]
    bad = {"topic": "refund", "direction": "negative", "reports": "several", "latest": "2026-12"}

    def found(**fields):
        changed = edit_page(data, themes=[theme.model_copy(update={**bad, **fields})])
        return [(f.kind, f.name) for f in review_flags(record_of(changed), NOW.date())]

    assert found() == [("complaints", "refund")]
    assert found(topic="undelivered") == [("complaints", "undelivered")]
    assert found(latest="2026-01") == [("complaints", "refund")]  # a pre-order takes a year
    for harmless in (
        {"reports": "one"},
        {"direction": "positive"},
        {"topic": "price"},
        {"topic": "delivery"},  # slow post
        {"latest": "2025-11"},
        {"latest": None},
    ):
        assert found(**harmless) == []


def test_a_reading_is_kept_when_the_page_changes(data):
    page = record_of(data).reviews[0]
    last = trust.readings(page)[-1]
    later = page.as_of + timedelta(days=3)
    same = file_reading(page, last.model_copy(update={"as_of": later, "checked_at": later}))
    assert same.history == page.history and same.checked_at == later
    new = last.model_copy(update={"as_of": later, "checked_at": later, "count": page.count + 5})
    filed = file_reading(page, new)
    assert filed.history == [*page.history, last] and filed.count == page.count + 5
    assert filed.themes == page.themes
    older = last.model_copy(update={"as_of": page.as_of - timedelta(days=1)})
    with pytest.raises(ValueError, match="older"):
        file_reading(page, older)


def test_a_lost_reading_is_reported(data):
    page = record_of(data).reviews[0]
    later = page.as_of + timedelta(days=3)
    new = trust.readings(page)[-1].model_copy(update={"as_of": later, "count": page.count + 5})
    filed = edit(data, reviews=[file_reading(page, new)])
    assert lost_readings(data, data) == lost_readings(data, filed) == []
    (sentence,) = lost_readings(data, edit_page(data, as_of=later, count=page.count + 5))
    assert STORE in sentence
    assert lost_readings(data, edit(data, reviews=[]))


def test_history_must_be_in_order(data):
    page = record_of(data).reviews[0]
    good = edit_page(data, history=[reading(page, 30), reading(page, 10)])
    bad = edit_page(data, history=[reading(page, 10), reading(page, 30)])
    assert find_problems(good) == []
    assert any("out of order" in p for p in find_problems(bad))


def test_who_is_due(data):
    # Real readings are days apart, so every page counts as read at one moment here.
    checked = max(c.checked_at for c in data.credibility)
    records = [
        c.model_copy(
            update={
                "checked_at": checked,
                "reviews": [r.model_copy(update={"checked_at": checked}) for r in c.reviews],
            }
        )
        for c in data.credibility
    ]
    data = data.model_copy(update={"credibility": records})
    fresh = due(data, checked + timedelta(hours=1))
    assert {d.reason for d in fresh} == {"background never checked"}
    week = due(data, checked + timedelta(days=8))
    active = {o.supplier for o in data.offers if o.state != "sold_out"}
    reviewed = [d.supplier for d in week if d.reason.startswith("reviews")]
    assert reviewed and reviewed[0] in active
    assert not any(d.reason.startswith("background last") for d in week)


def test_cards_and_allocations_count(data):
    supplier = next(s for s in data.suppliers if s.id == STORE)
    record = record_of(data)
    theme = record.reviews[0].themes[0]

    def value(topic):
        bad = theme.model_copy(update={"topic": topic, "direction": "negative"})
        page = record.reviews[0].model_copy(update={"themes": [theme, bad]})
        changed = record.model_copy(update={"reviews": [page]})
        return assess(supplier, changed, NOW.date()).categories["fulfilment"].value

    assert value("allocation") == value("preorder") < value("delivery")


def test_the_command_files_a_reading(data, tmp_path, monkeypatch):
    source = trust.DATA_DIR / "credibility.json"
    copy = tmp_path / "credibility.json"
    copy.write_text(source.read_text("utf-8"), "utf-8")
    monkeypatch.setattr(trust, "DATA_DIR", tmp_path)
    page = record_of(data).reviews[0]
    command = ["trust", "reading", STORE, str(page.url), "--rating", "4.1", "--count", "999"]
    monkeypatch.setattr("sys.argv", command)
    trust.main()
    before, after = json.loads(source.read_text("utf-8")), json.loads(copy.read_text("utf-8"))
    changed = [(a, b) for a, b in zip(before, after, strict=True) if a != b]
    ((old, new),) = changed
    assert new["supplier"] == STORE
    assert new["reviews"][0]["rating"] == 4.1
    assert new["reviews"][0]["history"][-1]["rating"] == old["reviews"][0]["rating"]
    assert new["reviews"][0]["themes"] == old["reviews"][0]["themes"]


def test_the_sample_of_the_site_has_this_shape():
    path = trust.DATA_DIR.parent / "frontend/src/samples/trust.json"
    sample = trust.Trust.model_validate_json(path.read_text("utf-8"))
    assert json.loads(sample.model_dump_json()) == json.loads(path.read_text("utf-8"))
