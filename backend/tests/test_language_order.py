from datetime import UTC, datetime, timedelta

from ntintel import outbox
from ntintel.dataset import comes_later
from ntintel.outbox import Event

NOW = datetime(2026, 12, 30, 12, 0, tzinfo=UTC)


def event(language: str | None, category: str = "restock") -> Event:
    name = f"{category}-{language}"
    card = {"product": {"language": language}, "supplier": {"id": name}} if language else None
    return Event(
        id=name,
        key=name,
        at=NOW - timedelta(minutes=1),
        category=category,
        priority=1,
        tags=["push"],
        title={"en": name, "he": name},
        url="https://shop.example/p",
        card=card,
    )


def test_only_english_and_what_names_no_language_come_first():
    assert [comes_later(x) for x in ("en", None, "ja", "fr")] == [False, False, True, True]


def test_when_too_much_comes_at_once_what_is_left_for_the_list_is_not_english():
    events = [event("fr")]
    events += [event("en").model_copy(update={"id": str(n), "key": str(n)}) for n in range(9)]
    for n, each in enumerate(events[1:]):
        each.card = {"product": {"language": "en"}, "supplier": {"id": f"shop{n}"}}
    told = outbox._gather(events, NOW)
    french = next(e for e in told if e.id == "restock-fr")
    assert outbox.MOST_AT_ONCE < 9 and "push" not in french.tags
