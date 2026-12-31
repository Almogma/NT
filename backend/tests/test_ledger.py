"""What the lasting history is given, and what is said when it stops."""

import json
import re
from datetime import timedelta
from pathlib import Path

import httpx
import pytest
from pinned import pinned
from test_daily import NOW, OFFER, Days
from test_guard import TOKEN, Channels

from ntintel import guard, keep, ledger
from ntintel.cloud import History, Live, Point
from ntintel.dataset import read_dataset
from ntintel.guard import Watchdog
from ntintel.operations import HISTORY_LATE, Kept
from ntintel.opportunities import Opportunities
from ntintel.runs import write

WEB = Path(__file__).parents[2] / "frontend/history"
KEPT = Kept(last_at=NOW, since=NOW - timedelta(days=30), changes=812)


@pytest.fixture(scope="module")
def ranked(tmp_path_factory) -> Opportunities:
    days = Days(pinned(read_dataset()), tmp_path_factory.mktemp("pass"))
    days.check()
    return days.files.opportunities


def test_the_worker_reads_the_columns_in_the_order_they_are_written(ranked):
    code = (WEB / "worker.ts").read_text("utf-8")
    columns = re.findall(r'"(\w+)"', code.split("const COLUMNS = [")[1].split("]")[0])
    assert [*ledger.rank(ranked.items[0], "naruto")] == columns


def live(*points: Point) -> Live:
    history = History(supplier="a", product="p", unit="booster_box", points=[*points])
    return Live(ran_at=NOW, history=[history])


def point(days: float, price: int) -> Point:
    return Point(at=NOW - timedelta(days=days), state="preorder", price_minor=price, currency="EUR")


def test_the_last_reading_before_the_two_weeks_is_sent_too():
    """Without it a change on the first day would have nothing before it."""
    sent = [*ledger.points(live(point(40, 1), point(20, 2), point(13, 3), point(0, 4)))]
    assert [row[3] for row in sent] == [2, 3, 4]
    assert sent[0][:2] == ["offer:a/p/booster_box", ledger.stamp(NOW - timedelta(days=20))]
    # The address of a reading is the id of its offer.
    assert OFFER.startswith("offer:") and OFFER.count("/") == 2


def test_a_game_that_cannot_be_read_is_left_out_and_not_emptied(
    ranked, tmp_path, monkeypatch, capsys
):
    write(tmp_path / "opportunities.json", ranked)
    write(tmp_path / "live.json", live(point(1, 5)))
    (tmp_path / "one-piece").mkdir()
    (tmp_path / "one-piece/opportunities.json").write_text("{")
    monkeypatch.setattr("sys.argv", ["ledger", str(tmp_path)])
    monkeypatch.setenv("GITHUB_SHA", "0123456789abcdef")
    assert ledger.main() == 0
    file = json.loads((tmp_path / ledger.FILE).read_text("utf-8"))
    assert (file["games"], file["code"]) == (["naruto"], "0123456789")
    assert file["at"] == ledger.stamp(ranked.generated_at)
    assert len(file["ranks"]) == len(ranked.items) and len(file["points"]) == 1
    assert "::warning::one-piece is left out" in capsys.readouterr().out
    assert ledger.FILE in keep.MADE


def test_nothing_is_written_when_no_game_can_be_read(tmp_path, monkeypatch):
    monkeypatch.setattr("sys.argv", ["ledger", str(tmp_path)])
    assert ledger.main() == 0 and not (tmp_path / ledger.FILE).exists()


def client(status=200, webhook="https://tcg-ma-bot.owner.example/telegram", body=None):
    asked: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        if request.url.host == "api.telegram.org":
            return httpx.Response(200, json={"ok": True, "result": {"url": webhook}})
        asked.append(str(request.url))
        return httpx.Response(status, content=body or KEPT.model_dump_json())

    return httpx.Client(transport=httpx.MockTransport(answer)), asked


def test_the_history_is_asked_beside_the_bot():
    http, asked = client()
    assert guard.ask_history(http, TOKEN) == KEPT
    assert asked == ["https://tcg-ma-history.owner.example/health"]
    empty = '{"last_at": null, "since": null, "changes": null}'
    for unusable in (client(500), client(body=empty), client(webhook="https://x.example/telegram")):
        assert guard.ask_history(unusable[0], TOKEN) is None


def test_a_history_that_stopped_is_told_once_on_discord_and_so_is_its_end(tmp_path, monkeypatch):
    channels = Channels()
    monkeypatch.setattr(guard, "_senders", lambda _: channels.senders())
    monkeypatch.setattr(guard, "ask", lambda *_: None)
    monkeypatch.setattr(guard, "faults", lambda *_: {})
    monkeypatch.setattr(guard, "games_stopped", lambda *_: {})
    monkeypatch.setattr(keep, "refusals", lambda _: [])
    monkeypatch.setattr("sys.argv", ["guard", str(tmp_path)])
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", TOKEN)

    def look(answer: Kept | None) -> list[tuple[str, str]]:
        channels.said = []
        monkeypatch.setattr(guard, "ask_history", lambda *_: answer)
        assert guard.main() == 0
        return channels.said

    now = guard.datetime.now(guard.UTC)
    fresh = KEPT.model_copy(update={"last_at": now})
    old = KEPT.model_copy(update={"last_at": now - HISTORY_LATE - timedelta(minutes=5)})
    assert look(None) == []  # it was never set up
    assert look(fresh) == [] and look(None) == []  # one silence is not a stop
    said = look(old)
    assert [name for name, _ in said] == ["discord"] and "ההיסטוריה הקבועה הפסיקה" in said[0][1]
    assert look(None) == [] and look(old) == []
    assert ["שוב מתעדכנת" in text for _, text in look(fresh)] == [True]
    kept = Watchdog.model_validate_json((tmp_path / guard.FILE).read_text("utf-8"))
    assert kept.history == fresh and not kept.games
