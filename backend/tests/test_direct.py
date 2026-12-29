import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from ntintel import direct
from ntintel.outbox import Event, Outbox

NOW = datetime(2026, 12, 29, 12, 0, tzinfo=UTC)
TOKEN = "1:secret"


def event(id: str, minutes: float) -> Event:
    at = NOW - timedelta(minutes=minutes)
    title = {"en": id, "he": id}
    url = "https://shop.example/p"
    return Event(id=id, key=id, at=at, category="restock", priority=1, title=title, url=url)


def write(path, *events: Event) -> None:
    path.parent.mkdir(exist_ok=True)
    path.write_text(Outbox(generated_at=NOW, events=[*events]).model_dump_json(), "utf-8")


def test_only_recent_events_are_told_and_each_game_in_its_place(tmp_path):
    write(tmp_path / "outbox.json", event("old", 16), event("new", 2))
    write(tmp_path / "one-piece/outbox.json", event("box", 1))
    said = json.loads(direct.message(tmp_path, ["one-piece", "missing"], NOW))
    assert [e["id"] for e in said["events"]] == ["new"]
    assert [e["id"] for e in said["radar"]] == ["box"]


def test_nothing_new_and_a_batch_of_research_are_left_to_the_file(tmp_path):
    write(tmp_path / "outbox.json", event("old", 60))
    assert direct.message(tmp_path, [], NOW) is None
    write(tmp_path / "outbox.json", *(event(str(n), 1) for n in range(direct.MOST + 1)))
    assert direct.message(tmp_path, [], NOW) is None


def bot(address: str, status: int = 200):
    asked: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        asked.append(request)
        if request.url.host == "api.telegram.org":
            return httpx.Response(200, json={"ok": True, "result": {"url": address}})
        return httpx.Response(status)

    return httpx.Client(transport=httpx.MockTransport(answer)), asked


def test_the_message_is_signed_and_goes_where_telegram_finds_the_bot():
    client, asked = bot("https://bot.example/telegram")
    assert direct.tell(client, TOKEN, b"{}") == "told"
    assert str(asked[1].url) == "https://bot.example/event"
    assert asked[1].headers["x-signature"] == direct.signature(TOKEN, b"{}")


def test_the_signature_is_the_one_the_bot_expects():
    # The same words and value as in frontend/telegram/bot.test.ts.
    body = b'{"sent_at": "2026-12-24T15:00:00Z", "events": [], "radar": []}'
    assert (
        direct.signature(TOKEN, body)
        == "c0f2f9b878fdc30841cdea241e3a802ac4ebb15bcf8dbf46c5f98e2cdf7a7900"
    )


@pytest.mark.parametrize("address", ["", "http://bot.example/telegram", "https://bot.example/x"])
def test_another_address_gets_nothing(address):
    client, asked = bot(address)
    assert "did not name" in direct.tell(client, TOKEN, b"{}")
    assert len(asked) == 1


def test_a_failure_names_neither_the_token_nor_the_address():
    client, _ = bot("https://bot.example/telegram", 503)
    assert direct.tell(client, TOKEN, b"{}") == "the bot answered 503"

    def broken(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"no route to {request.url}")

    said = direct.tell(httpx.Client(transport=httpx.MockTransport(broken)), TOKEN, b"{}")
    assert said == "the bot could not be reached (ConnectError)"
