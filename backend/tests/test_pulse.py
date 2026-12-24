"""What the three-hour pass of Claude is shown."""

from datetime import timedelta

import pytest
from pinned import pinned
from test_daily import NOW, OFFER, Days

from ntintel.cloud import Live
from ntintel.dataset import read_dataset
from ntintel.history import Change
from ntintel.items import Text
from ntintel.pulse import LONGEST, NOTHING, pulse

HOUR = timedelta(hours=1)


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def ranked(data, tmp_path):
    days = Days(data, tmp_path)
    days.check(hours=1)
    return days.files.opportunities


def change(field: str, before, after, at, ref=OFFER, **more) -> Change:
    return Change(
        id=f"{ref}{field}{at}",
        at=at,
        record="opportunity",
        ref=ref,
        field=field,
        before=before,
        after=after,
        title=Text(en="A box", he="קופסה"),
        url="https://shop.test/box",
        method="monitoring",
        **more,
    )


def test_a_quiet_time_is_one_line(data, ranked):
    now = ranked.generated_at
    old = change("price", "EUR 150.00", "EUR 140.00", now - 4 * HOUR)
    ours = change("tier", "standard", "interesting", now)  # a calculation, not news
    gone = change("quantity", "26", None, now)  # the page no longer says how many
    live = Live(ran_at=NOW)
    assert pulse([old, ours, gone], ranked, live, data, now - 3 * HOUR) == NOTHING


def test_a_change_is_shown_with_what_judging_it_takes(data, ranked):
    now = ranked.generated_at
    [item] = [i for i in ranked.items if i.id == OFFER]
    drop = change("price", "EUR 150.00", "EUR 140.00", now - HOUR)
    text = pulse([drop], ranked, Live(ran_at=NOW), data, now - 3 * HOUR)
    assert "price EUR 150.00 -> EUR 140.00 (monitoring)" in text
    assert f"## {item.product} {item.unit} at {item.supplier_name}" in text
    assert "others, cheapest first: " in text and "ships to Israel: " in text
    assert "credibility" in text


def test_news_from_before_a_long_break_is_left_out(data, ranked):
    now = ranked.generated_at
    old = change("price", "EUR 150.00", "EUR 140.00", now - LONGEST - HOUR)
    assert pulse([old], ranked, Live(ran_at=NOW), data, now - 30 * LONGEST) == NOTHING
