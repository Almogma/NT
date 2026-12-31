import json
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest

from ntintel import guard, health, keep
from ntintel.alerts import AlertError
from ntintel.guard import Bot, Watchdog

NOW = datetime(2026, 12, 30, 12, 0, tzinfo=UTC)
TOKEN = "1:secret"


def minutes(n: float) -> datetime:
    return NOW - timedelta(minutes=n)


def bot(last: float = 1, failed: float | None = None, connected: bool = True) -> Bot:
    since = None if failed is None else minutes(failed)
    return Bot(connected=connected, last_run_at=minutes(last), owner_failed_at=since)


def monitoring(quick: float | None) -> health.Health:
    record = health.begin(None, NOW)
    record.quick_ok_at = None if quick is None else minutes(quick)
    return record


@pytest.mark.parametrize(
    "answer, quick, down",
    [
        (bot(), 5, {}),
        (bot(), None, {}),  # no short pass was recorded yet
        (None, 5, {"bot": None}),
        (bot(connected=False), 5, {"bot": None}),
        (bot(last=40), 90, {"bot": minutes(40)}),  # the cause, and not what follows from it
        (bot(failed=2), 5, {}),
        (bot(failed=25), 5, {"sending": minutes(25)}),
        (bot(), 90, {"quick": minutes(90)}),
    ],
)
def test_what_is_down(answer, quick, down):
    assert guard.faults(answer, monitoring(quick), NOW) == down


def test_a_queue_that_stands_still_is_a_fault_even_when_no_message_failed():
    def waiting(oldest):
        told = guard.Counted(waiting=3, oldest_waiting_minutes=oldest)
        return guard.faults(bot().model_copy(update={"delivery": told}), monitoring(5), NOW)

    assert waiting(None) == waiting(20) == {}
    assert waiting(60) == {"sending": minutes(60)}


class Channels:
    def __init__(self) -> None:
        self.said: list[tuple[str, str]] = []
        self.broken: set[str] = set()

    def senders(self) -> dict:
        def sender(name):
            def send(message):
                if name in self.broken:
                    raise AlertError("the service answered 500")
                self.said.append((name, f"{message.title} {message.body}"))

            return send

        return {name: sender(name) for name in ("telegram", "discord")}

    def after(self, memory, down, now) -> list[tuple[str, str]]:
        self.said = []
        guard.follow(memory, down, self.senders(), now)
        return self.said


def test_a_fault_is_told_once_on_each_channel_and_so_is_its_end():
    memory, channels = Watchdog(), Channels()
    first = channels.after(memory, {"bot": minutes(40)}, NOW)
    assert [name for name, _ in first] == ["telegram", "discord"]
    assert "הפסיק לעבוד" in first[0][1] and "13:20" in first[0][1]  # Israel time
    memory = Watchdog.model_validate_json(memory.model_dump_json())
    assert channels.after(memory, {"bot": minutes(40)}, NOW + timedelta(minutes=30)) == []
    back = channels.after(memory, {}, NOW + timedelta(hours=1))
    assert [name for name, _ in back] == ["telegram", "discord"] and "חזר לעבוד" in back[0][1]
    assert channels.after(memory, {}, NOW + timedelta(hours=2)) == [] and not memory.faults


def test_a_channel_that_was_down_is_told_later():
    memory, channels = Watchdog(), Channels()
    channels.broken = {"telegram"}
    assert [n for n, _ in channels.after(memory, {"bot": None}, NOW)] == ["discord"]
    channels.broken = set()
    assert [n for n, _ in channels.after(memory, {"bot": None}, NOW)] == ["telegram"]
    channels.broken = {"discord"}
    assert [n for n, _ in channels.after(memory, {}, NOW)] == ["telegram"]
    channels.broken = set()
    assert [n for n, _ in channels.after(memory, {}, NOW)] == ["discord"]


def test_short_checks_are_told_to_discord_and_never_as_back_while_the_bot_is_down():
    memory, channels = Watchdog(), Channels()
    assert [n for n, _ in channels.after(memory, {"quick": minutes(90)}, NOW)] == ["discord"]
    said = channels.after(memory, {"bot": None}, NOW)
    assert len(said) == 2 and all("הבוט" in text for _, text in said)
    assert any("הקצרות חזרו" in text for _, text in channels.after(memory, {}, NOW))


def client(status: int, webhook: str = "https://bot.example/telegram") -> tuple:
    asked: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        asked.append(request.url.path)
        if request.url.host == "api.telegram.org":
            return httpx.Response(200, json={"ok": True, "result": {"url": webhook}})
        return httpx.Response(status, content=bot().model_dump_json())

    return httpx.Client(transport=httpx.MockTransport(answer)), asked


def test_the_bot_is_asked_again_before_it_counts_as_stopped():
    good, asked = client(200)
    assert guard.ask(good, TOKEN) == bot() and asked[-1] == "/health"
    waits: list[int] = []
    bad, asked = client(500)
    assert guard.ask(bad, TOKEN, waits.append) is None
    assert waits == [*guard.ASKED_AGAIN] and asked.count("/health") == 3
    lost, _ = client(200, webhook="")
    assert guard.ask(lost, TOKEN, waits.append) is None


def test_the_file_keeps_neither_the_token_nor_the_address(tmp_path, monkeypatch, capsys):
    http, _ = client(500)
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", TOKEN)
    for name in ("TELEGRAM_CHAT_ID", "DISCORD_WEBHOOK_URL"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(guard.httpx, "Client", lambda **_: http)
    monkeypatch.setattr(guard.clock, "sleep", lambda _: None)
    monkeypatch.setattr(guard.sys, "argv", ["guard", str(tmp_path)])
    monkeypatch.setattr(guard, "ask", lambda c, t: guard.Bot(connected=False))
    assert guard.main() == 0
    text = (tmp_path / guard.FILE).read_text() + capsys.readouterr().out
    assert json.loads((tmp_path / guard.FILE).read_text())["faults"][0]["fault"] == "bot"
    assert TOKEN not in text and "bot.example" not in text


def test_a_shop_is_told_once_when_it_is_unread_for_long_and_once_when_it_is_read():
    record = health.begin(None, NOW)
    read = {"new": minutes(5), "old": NOW - timedelta(hours=13), "never": None}
    new, back = health.follow_shops(record, read, NOW)
    assert [u.shop for u in new] == ["old", "never"] and back == []
    record = health.begin(record, NOW)
    assert health.follow_shops(record, read, NOW) == ([], [])
    assert health.follow_shops(record, {"old": NOW}, NOW) == ([], ["old"])
    assert record.unread == []  # a shop that is not awaited any more leaves in silence


def test_the_bots_own_count_of_messages_is_kept(tmp_path, monkeypatch):
    answer = Bot(connected=True, last_run_at=datetime.now(UTC), delivery={"sent": 9, "failed": 1})
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", TOKEN)
    monkeypatch.setattr(guard, "ask", lambda *_: answer)
    monkeypatch.setattr(guard, "ask_history", lambda *_: None)
    monkeypatch.setattr(guard.alerts, "configured", lambda *_: {})
    monkeypatch.setattr("sys.argv", ["guard", str(tmp_path)])
    assert guard.main() == 0
    kept = Watchdog.model_validate_json((tmp_path / guard.FILE).read_text()).delivery
    assert (kept.sent_24h, kept.failed_24h, kept.waiting) == (9, 1, 0)


@pytest.fixture
def channels(monkeypatch):
    found = Channels()
    monkeypatch.setattr(guard, "_senders", lambda client: found.senders())
    monkeypatch.setattr(guard, "ask", lambda *_: bot())
    monkeypatch.setattr(guard, "ask_history", lambda *_: None)
    monkeypatch.setattr(guard, "faults", lambda *_: {})
    monkeypatch.setattr(guard, "games_stopped", lambda *_: {})
    monkeypatch.setattr(keep, "refusals", lambda _: [])
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", TOKEN)
    return found


def look(monkeypatch, channels, place, *mode) -> list[str]:
    channels.said = []
    monkeypatch.setattr("sys.argv", ["guard", str(place), *mode])
    assert guard.main() == 0
    return [text for _, text in channels.said]


def test_a_refused_save_is_told_once_whoever_sees_it_and_so_is_its_end(
    tmp_path, monkeypatch, channels
):
    place = tmp_path / "live"
    place.mkdir()
    said = look(monkeypatch, channels, place, "refused")
    assert len(said) == 2 and all("לא נשמר" in text for text in said)
    for _ in range(3):  # the short passes
        assert look(monkeypatch, channels, place, "refused") == []
    keep.refused(place).touch()
    assert look(monkeypatch, channels, place) == []  # the whole pass
    keep.refused(place).unlink()
    assert [("שוב נשמרים" in text) for text in look(monkeypatch, channels, place)] == [True, True]
    assert look(monkeypatch, channels, place) == []


def test_a_refused_save_ends_nothing_that_was_told_before(tmp_path, monkeypatch, channels):
    memory = Watchdog(
        games=[guard.Told(fault="game:one-piece", since=NOW, channels=["telegram", "discord"])]
    )
    (tmp_path / guard.FILE).write_text(memory.model_dump_json())
    said = look(monkeypatch, channels, tmp_path, "refused")
    assert all("לא נשמר" in text for text in said)
    kept = Watchdog.model_validate_json((tmp_path / guard.FILE).read_text())
    # `faults` is all that an older version reads, and it stops at a fault it does not know.
    assert kept.faults == [] and {t.fault for t in kept.games} == {"game:one-piece", "saving"}


def test_a_time_that_has_not_come_yet_hides_no_stop(tmp_path):
    assert not guard.clock_ahead(tmp_path, monitoring(5), NOW)
    assert not guard.clock_ahead(tmp_path, monitoring(-5), NOW)
    assert guard.clock_ahead(tmp_path, monitoring(-60), NOW)
    ahead = guard.Ran(ran_at=NOW + timedelta(days=1)).model_dump_json()
    (tmp_path / "live.json").write_text(ahead)
    assert guard.clock_ahead(tmp_path, monitoring(5), NOW)
    (tmp_path / "one-piece").mkdir()
    (tmp_path / "one-piece/live.json").write_text(ahead)
    assert "game:one-piece" in guard.games_stopped(tmp_path, NOW)


def test_the_workflows_say_that_a_pass_was_refused():
    folder = Path(__file__).parents[2] / ".github/workflows"
    for name in ("monitor.yml", "quick.yml"):
        steps = (folder / name).read_text()
        assert re.search(r"ntintel\.guard \S+ refused", steps) and "failure()" in steps
