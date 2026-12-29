"""Tells the bot of new events at once: `python -m ntintel.direct DIRECTORY`, after publishing.

The bot also reads outbox.json by itself every minute. This only saves the wait, so a failure here
costs nothing but time, and an event that arrives both ways has one id and is told once. It runs
after the publishing and not before: a pass that could not be published is repeated under new ids.

Nothing has to be set up. The bot's address comes from Telegram, and the signature follows from the
bot's token, which both sides have. Neither may appear in a log: the address names its owner.
"""

import hashlib
import hmac
import json
import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from ntintel.games import read_games
from ntintel.outbox import Event, Outbox

RECENT = timedelta(minutes=15)  # an older one was in an earlier file, which the bot has read
MOST = 60  # more is a batch of research, which can wait for the file


def recent(path: Path, now: datetime) -> list[Event]:
    if not path.exists():
        return []
    events = Outbox.model_validate_json(path.read_text("utf-8")).events
    return [e for e in events if timedelta(0) <= now - e.at < RECENT]


def message(directory: Path, folders: list[str], now: datetime) -> bytes | None:
    """`events` are the bot's own queue. `radar` is another game's, which it filters by itself."""
    events = recent(directory / "outbox.json", now)
    radar = [e for f in folders for e in recent(directory / f / "outbox.json", now)]
    if not events and not radar or len(events) + len(radar) > MOST:
        return None
    return json.dumps(
        {
            "sent_at": now.isoformat(),
            "events": [e.model_dump(mode="json") for e in events],
            "radar": [e.model_dump(mode="json") for e in radar],
        },
        ensure_ascii=False,
    ).encode()


def signature(token: str, body: bytes) -> str:
    key = hmac.new(token.encode(), b"tcg-ma event", hashlib.sha256).digest()
    return hmac.new(key, body, hashlib.sha256).hexdigest()


def address(client: httpx.Client, token: str) -> str:
    """Where Telegram finds the bot. Empty when it does not say, or names some other place."""
    answer = client.get(f"https://api.telegram.org/bot{token}/getWebhookInfo").json()
    parts = urlsplit(answer.get("result", {}).get("url") or "")
    known = parts.scheme == "https" and parts.path == "/telegram" and parts.hostname
    return f"https://{parts.hostname}/event" if known else ""


def tell(client: httpx.Client, token: str, body: bytes) -> str:
    """What came of it, in words that are safe to log."""
    try:
        url = address(client, token)
        if not url:
            return "Telegram did not name the bot's address"
        headers = {"content-type": "application/json", "x-signature": signature(token, body)}
        status = client.post(url, content=body, headers=headers).status_code
    except (httpx.HTTPError, httpx.InvalidURL, ValueError, AttributeError) as error:
        return f"the bot could not be reached ({type(error).__name__})"
    return "told" if status == 200 else f"the bot answered {status}"


def main() -> int:
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    others = [game.live for game in read_games() if game.live]
    body = message(Path(sys.argv[1]), others, datetime.now(UTC))
    if not token or not body:
        print("nothing to tell the bot")
        return 0
    with httpx.Client(timeout=15, follow_redirects=False) as client:
        said = tell(client, token, body)
    print(said if said == "told" else f"::notice::{said}; it reads the file within a minute")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
