import base64
import json
import logging
import smtplib
from datetime import UTC, datetime

import http_ece
import httpx
import pytest
import requests
from cryptography.hazmat.primitives.asymmetric import ec

from ntintel import alerts, discord
from ntintel.alerts import AlertError, Message, Quiet, Rule, Settings, compose, deliver, fits
from ntintel.items import Item, Text

NOON = datetime(2027, 1, 5, 10, 0, tzinfo=UTC)
MIDNIGHT = datetime(2027, 1, 5, 22, 30, tzinfo=UTC)  # 00:30 in Israel
QUIET = Quiet.model_validate({"from": "23:00", "to": "07:00"})
MESSAGE = Message("Title", "Body", "https://example.com/box")


def item(**changes) -> Item:
    values = {
        "id": "a",
        "kind": "restock",
        "title": Text(en="Box is back", he="הבוקס חזר"),
        "url": "https://example.com/box",
        "source": "shop",
        "status": "unverified",
        "priority": 2,
        "found_at": NOON,
        "product": "nt-01-en",
        "supplier": "turol",
        "unit": "booster_box",
        "language": "en",
        "country": "ES",
        "price_minor": 14000,
        "currency": "EUR",
    }
    return Item.model_validate(values | changes)


def rates():
    return {"EUR": 0.25, "USD": 0.3}


@pytest.mark.parametrize(
    ("rule", "expected"),
    [
        ({}, True),
        ({"enabled": False}, False),
        ({"priority": 1}, False),
        ({"kinds": ["restock"], "countries": ["ES", "DE"]}, True),
        ({"kinds": ["restock"], "countries": ["JP"]}, False),
        ({"units": ["booster_case"]}, False),
        ({"channels": ["discord"]}, False),
        ({"max_price": {"amount": 140, "currency": "EUR"}}, True),
        ({"max_price": {"amount": 139, "currency": "EUR"}}, False),
        ({"max_price": {"amount": 560, "currency": "ILS"}}, True),
        ({"max_price": {"amount": 167, "currency": "USD"}}, False),
        ({"max_price": {"amount": 1, "currency": "THB"}}, True),  # no rate: better to say it
    ],
)
def test_rules(rule, expected):
    assert fits(item(), Rule.model_validate(rule), "telegram", rates) is expected


def test_a_price_limit_needs_a_price():
    rule = Rule.model_validate({"max_price": {"amount": 500, "currency": "EUR"}})
    assert not fits(item(price_minor=None, currency=None), rule, "telegram", rates)


def test_quiet_hours_cross_midnight_in_local_time():
    assert QUIET.covers(MIDNIGHT) and not QUIET.covers(NOON)


@pytest.mark.parametrize(("urgent_passes", "sent"), [(True, 1), (False, 0)])
def test_quiet_hours_hold_messages_back(urgent_passes, sent):
    messages: list[Message] = []
    quiet = QUIET.model_copy(update={"urgent_passes": urgent_passes})
    news = [item(id="urgent", priority=1), item(id="calm")]
    settings = Settings(quiet=quiet, rules=[Rule()])
    outcome = deliver("telegram", messages.append, news, settings, {}, rates, MIDNIGHT)
    assert (outcome.sent, len(messages)) == (sent, sent)
    assert "calm" in outcome.pending and len(outcome.pending) == 2 - sent
    outcome = deliver("telegram", messages.append, [item(id="calm")], settings, {}, rates, NOON)
    assert (outcome.pending, outcome.sent) == ([], 1)


def test_one_message_for_many_items():
    news = [item(id=str(n), priority=3) for n in range(12)] + [item(id="u", priority=1)]
    message = compose(news, "he", {"u": "quoted text"})
    assert message.title == "13 עדכונים"
    assert "quoted text" in message.body.split("•")[1]  # the urgent one comes first
    assert message.body.endswith("ועוד 3")


# ---------- Channels ----------


def client_answering(status: int, calls: list, body: dict | None = None) -> httpx.Client:
    def answer(request: httpx.Request) -> httpx.Response:
        calls.append((str(request.url), json.loads(request.content)))
        return httpx.Response(status, json=body or {})

    return httpx.Client(transport=httpx.MockTransport(answer))


TELEGRAM = {"TELEGRAM_BOT_TOKEN": "123:token", "TELEGRAM_CHAT_ID": " 42 "}


def test_telegram():
    calls: list = []
    alerts.configured(TELEGRAM, client_answering(200, calls))["telegram"](MESSAGE)
    [(url, body)] = calls
    assert url == "https://api.telegram.org/bot123:token/sendMessage"
    assert (body["chat_id"], body["text"]) == ("42", "Title\nBody\n\nhttps://example.com/box")


def test_an_error_never_shows_the_token(caplog):
    caplog.set_level(logging.WARNING)
    with pytest.raises(AlertError) as refused:
        alerts.configured(TELEGRAM, client_answering(401, []))["telegram"](MESSAGE)

    def broken(request):
        raise httpx.ConnectError(f"no route to {request.url}")

    client = httpx.Client(transport=httpx.MockTransport(broken))
    with pytest.raises(AlertError) as unreachable:
        alerts.configured(TELEGRAM, client)["telegram"](MESSAGE)
    assert "token" not in f"{refused.value} {unreachable.value} {caplog.text}"


def test_telegram_tells_a_newcomer_only_their_own_id():
    calls: list = []
    updates = {
        "result": [
            {"message": {"chat": {"id": 42, "type": "private"}}},
            {"message": {"chat": {"id": -7, "type": "group"}}},
        ]
    }
    client = client_answering(200, calls, updates)
    assert alerts.answer_telegram_newcomers({"TELEGRAM_BOT_TOKEN": "t"}, client)
    assert [body.get("chat_id") for _, body in calls] == [None, 42]
    assert "42" in calls[1][1]["text"]
    assert not alerts.answer_telegram_newcomers(TELEGRAM, client)


def test_telegram_names_the_bot_that_nobody_wrote_to():
    def answer(request: httpx.Request) -> httpx.Response:
        asked = request.url.path.endswith("/getMe")
        return httpx.Response(200, json={"result": {"username": "some_bot"} if asked else []})

    client = httpx.Client(transport=httpx.MockTransport(answer))
    with pytest.raises(AlertError, match="@some_bot"):
        alerts.answer_telegram_newcomers({"TELEGRAM_BOT_TOKEN": "t"}, client)


def test_discord_cannot_be_made_to_ping_everyone():
    calls: list = []
    env = {"DISCORD_WEBHOOK_URL": "https://discord.com/api/webhooks/1/x"}
    alerts.configured(env, client_answering(204, calls))["discord"](MESSAGE)
    assert calls[0][1]["allowed_mentions"] == {"parse": []}


CARD = {
    "url": "https://shop.test/box(1)",
    "id": "offer:x",
    "product": {
        "id": "nt-01-en",
        "name": "ENTER",
        "name_he": None,
        "code": "NT-01",
        "language": "en",
        "unit": "booster_box",
    },
    "supplier": {"name": "Good [shop]", "country": "ES", "credibility": 84},
    "price": {
        "minor": 14000,
        "currency": "EUR",
        "kind": "full",
        "ils": 495,
        "reference": {"kind": "estimate"},
        "premium": 12.4,
    },
    "shipping": {"israel": "confirmed", "usa": None},
    "purchase": {"state": "preorder", "deadline": "2027-01-20"},
    "verification": {"verified_at": "2027-01-05T09:30:00Z"},
}


def test_discord_shows_an_offer_as_a_card():
    said = Text(en="Back: box", he="חזר למלאי: בוקס")
    offer = item(
        kind="box_offer", ref="offer:x", title=said, url="https://almogma.github.io/NT/#/x"
    )
    calls: list = []
    env = {"DISCORD_WEBHOOK_URL": "https://discord.com/api/webhooks/1/x"}
    send = alerts.configured(env, client_answering(204, calls))["discord"]
    send(compose([offer, item(id="b", kind="official_update")], "he", {}, {"offer:x": CARD}))
    body = calls[0][1]
    card, plain = body["embeds"]
    assert (body["username"], body["avatar_url"][-12:]) == ("TCG MA", "icon-512.png")
    assert (card["url"], card["color"]) == (CARD["url"], discord.AMBER)
    assert card["image"]["url"].endswith("/bot/nt-01-en-booster_box.jpg?v=3")
    marks = dict.fromkeys(map(ord, "\u200f\u2066\u2069"))
    assert card["title"].translate(marks) == "🇪🇸 Good shop · 🟢 חזר למלאי / הזמנה מוקדמת פתוחה"
    lines = card["description"].translate(marks).splitlines()
    assert lines[:4] == [
        "[בוקס בוסטרים · ENTER](https://shop.test/box%281%29)",
        "💰 **₪495** · EUR 140.00 · `NT-01` אנגלית",
        "🎯 12% מעל האומדן שלנו",
        "⏳ ההזמנות נסגרות ב-20.01",
    ]
    assert (
        lines[4].startswith("🛡 84/100 · 🚚 ישראל ✅ ארה״ב ❔ · [פרטים](https://")
        and len(lines) == 5
    )
    assert "נבדק 05.01 11:30" in card["footer"]["text"]
    assert "fields" not in plain and "הבוקס חזר" in plain["title"]


def test_a_card_says_plainly_where_a_shop_ships_what_moved_and_what_is_over():
    for answer, said in (("inquiry", "Israel ❔"), ("no", "Israel ❌"), ("confirmed", "Israel ✅")):
        card = CARD | {"shipping": {"israel": answer, "usa": "yes"}}
        assert f"{said} USA ✅" in discord.offer(card, "en", "x")["description"]
    over = CARD | {"purchase": {"state": "sold_out", "deadline": None}}
    over["price"] = CARD["price"] | {"premium": -6.2}
    shown = discord.offer(over, "en", "", "EUR 150.00")
    said = shown["description"]
    assert shown["title"].endswith("🔴 Sold out") and "🎯 6% below our estimate" in said
    assert "📉 \u2066EUR 150.00 → EUR 140.00" in said
    assert "📈 \u2066EUR 90.00" in discord.offer(CARD, "en", "", "9000")["description"]


@pytest.mark.parametrize(
    ("premium", "said"),
    [
        (-6.2, "🎯 6% below our estimate"),
        (0.3, "🎯 At our estimate"),
        (49.4, "🎯 49% above our estimate"),
        (49.6, "🔴 50% above our estimate"),
        (171, "🔴 171% above our estimate"),
        (None, None),
    ],
)
def test_a_card_always_says_how_far_the_price_is_from_the_reference(premium, said):
    card = CARD | {"price": CARD["price"] | {"premium": premium}}
    lines = discord.offer(card, "en", "")["description"].splitlines()
    assert [x for x in lines if x[0] in "🎯🔴"] == ([said] if said else [])


def test_a_part_that_arrived_is_not_sent_again():
    calls, statuses = [], [200, 400]

    def answer(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(statuses.pop(0), json={"id": str(len(calls))})

    client = httpx.Client(transport=httpx.MockTransport(answer))
    env = {"DISCORD_WEBHOOK_URL": "https://discord.com/api/webhooks/1/x?thread_id=7"}
    send = alerts.configured(env, client)["discord"]
    news = [item(id=str(n), priority=3 - n // 7) for n in range(14)]
    outcome = deliver("discord", send, news, Settings(rules=[Rule()]), {}, rates, NOON)
    assert dict(calls[0].url.params) == {"thread_id": "7", "wait": "true"}
    assert (outcome.sent, outcome.ids, outcome.error) == (10, ["1"], "the service answered 400")
    assert outcome.pending == ["3", "4", "5", "6"]  # the ten most urgent arrived


@pytest.mark.parametrize(
    ("problem", "asked", "pending"),
    [(httpx.ReadTimeout, 2, []), (httpx.ConnectTimeout, 3, ["a"])],
)
def test_without_an_answer_it_is_sent_twice_at_most(monkeypatch, problem, asked, pending):
    monkeypatch.setattr(alerts.clock, "sleep", lambda _: None)
    calls = []

    def answer(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        raise problem("late")

    client = httpx.Client(transport=httpx.MockTransport(answer))
    send = alerts.configured(
        {"DISCORD_WEBHOOK_URL": "https://discord.com/api/webhooks/1/x"}, client
    )
    outcome = deliver(
        "discord", send["discord"], [item()], Settings(rules=[Rule()]), {}, rates, NOON
    )
    assert (len(calls), outcome.pending, outcome.sent) == (asked, pending, 0)
    assert problem.__name__ in outcome.error


def test_the_title_does_not_say_one_thing_twice():
    title = discord.offer(CARD | {"game": "one-piece"}, "en", "Pre-order opened")
    assert title["title"].endswith("· 🟢 Pre-order opened")
    assert title["description"].startswith("[One Piece · booster box · ENTER]")
    assert "A test" in discord.example(CARD, "en")["description"]


def test_what_is_open_now_is_not_told_as_news():
    now = [discord.open_now([CARD], [CARD], "he", NOON), discord.open_now([], [], "he", NOON)]
    assert "לא חדשות" in now[0][0]["description"] and len(now[0]) == 3
    assert "₪495" in now[0][2]["description"]
    assert len(now[1]) == 1 and "אין" in now[1][0]["description"]


def test_a_long_list_stays_within_what_discord_takes():
    far = CARD | {"url": f"https://shop.test/{'long-' * 60}"}
    many = [item(id=str(n), ref="offer:x", kind="box_offer") for n in range(14)]
    embeds = compose(many, "he", {}, {"offer:x": far}).embeds
    assert len(embeds) == 11 and "ועוד 4" in embeds[-1]["title"]
    messages = discord.parts(embeds)
    assert [e for m in messages for e in m] == [*embeds]
    assert len(messages) > 1
    assert all(len(m) <= 10 and sum(map(discord.size, m)) < 6000 for m in messages)


def test_discord_refuses_any_other_address():
    calls: list = []
    env = {"DISCORD_WEBHOOK_URL": "https://example.com/x"}
    with pytest.raises(AlertError):
        alerts.configured(env, client_answering(204, calls))["discord"](MESSAGE)
    assert calls == []


def test_email(monkeypatch):
    sent = []

    class Server:
        def __init__(self, host, port, timeout):
            assert (host, port) == ("smtp.gmail.com", 465)

        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def login(self, address, password):
            assert password == "abcdefgh"

        def send_message(self, mail):
            sent.append(mail)

    monkeypatch.setattr(smtplib, "SMTP_SSL", Server)
    env = {"EMAIL_ADDRESS": "me@example.com", "EMAIL_PASSWORD": "abcd efgh"}
    send = alerts.configured(env, httpx.Client())["email"]
    send(Message("שורה\nשנייה", "גוף", "https://example.com"))
    [mail] = sent
    assert (mail["To"], mail["Subject"]) == ("me@example.com", "שורה שנייה")
    assert "גוף" in mail.get_content()


# Made by the browser code in frontend/src/push.ts (WebCrypto), with a made-up device behind it.
SAMPLE_KEY = "I-k4ZKZNkGC3uZ_YnC4senXb05mgkvWyG0wqbagB1F4"
DEVICE = {"d": "P60BCVxovtplfcEsWT6en9cJ8LlMgMuyvrfpkl8RUmE"}
P256DH = "BNtOv3JRbFK3dcMVrPvrMDc6M3q_iRl4CVoQIK6fllaA3semTWqhAaaK-ck-mx_UyLn39L-WGYt6xmq6cvTpkk8"
AUTH = base64.urlsafe_b64encode(b"0123456789abcdef").decode().rstrip("=")


def line(key: str = SAMPLE_KEY) -> str:
    subscription = {
        "endpoint": "https://push.example/device",
        "expirationTime": None,
        "keys": {"p256dh": P256DH, "auth": AUTH},
    }
    return json.dumps({"subscription": subscription, "key": key})


def decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def test_web_push_can_be_read_by_the_device(monkeypatch):
    calls = []

    def post(url, data, headers, **_):
        calls.append((url, data, headers))
        response = requests.Response()
        response.status_code = 201
        return response

    monkeypatch.setattr(requests, "post", post)
    # Two devices, one of them damaged: the good one is served, and that counts as delivered.
    send = alerts.configured({"WEB_PUSH": f"{line()}\n\nnot json"}, httpx.Client())["web_push"]
    send(MESSAGE)
    [(url, data, headers)] = calls
    assert url == "https://push.example/device"
    private = ec.derive_private_key(int.from_bytes(decode(DEVICE["d"]), "big"), ec.SECP256R1())
    plain = http_ece.decrypt(
        data, private_key=private, auth_secret=b"0123456789abcdef", version="aes128gcm"
    )
    assert json.loads(plain) == {
        "title": "Title",
        "body": "Body",
        "url": "https://example.com/box",
    }
    assert headers["authorization"].startswith("vapid t=")


@pytest.mark.parametrize(
    ("status", "reason"), [(410, "device 1 is no longer subscribed"), (403, "refused (403)")]
)
def test_web_push_failures_are_told_without_the_address(monkeypatch, status, reason):
    def post(*_, **__):
        response = requests.Response()
        response.status_code = status
        response._content = b"push.example says no"
        return response

    monkeypatch.setattr(requests, "post", post)
    with pytest.raises(AlertError) as error:
        alerts.configured({"WEB_PUSH": line()}, httpx.Client())["web_push"](MESSAGE)
    assert reason in str(error.value) and "push.example" not in str(error.value)


def test_a_channel_with_half_its_secrets_is_not_set_up():
    env = {"TELEGRAM_BOT_TOKEN": "t", "EMAIL_ADDRESS": "a@b.c", "WEB_PUSH": "  "}
    assert alerts.configured(env, httpx.Client()) == {}


@pytest.mark.parametrize(
    ("rule", "news", "expected"),
    [
        ({"max_premium": 25}, {"premium": 24.9}, True),
        ({"max_premium": 25}, {"premium": 25}, False),
        ({"max_premium": 0}, {"premium": 0.4}, True),  # as good as at the official price
        ({"max_premium": -0.5}, {"premium": 0}, False),
        ({"max_premium": 25}, {}, False),  # unknown is not cheap
        ({"min_premium_drop": 10}, {"premium": 20, "previous_premium": 31}, True),
        ({"min_premium_drop": 10}, {"premium": 20, "previous_premium": 29}, False),
        ({"min_premium_drop": 10}, {"premium": 20}, False),
        ({"wholesale": True, "max_premium": -0.5}, {"premium": -30, "wholesale": True}, True),
        ({"wholesale": True}, {}, False),
    ],
)
def test_rules_about_the_official_price(rule, news, expected):
    assert fits(item(**news), Rule.model_validate(rule), "telegram", rates) is expected


def test_messages_say_how_the_price_compares():
    assert compose([item(premium=12.4)], "he", {}).body == "12% מעל המחיר הרשמי"
    many = compose([item(premium=-8), item(premium=0.2)], "en", {}).body
    assert "8% below the official price" in many and "at the official price" in many
    assert compose([item()], "en", {}).body == ""
