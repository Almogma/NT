"""News as Discord shows it: one embed for each item, with the offer's card where there is one.

The words, icons and pictures are the Telegram bot's (frontend/telegram), so both look alike."""

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from urllib.parse import quote
from zoneinfo import ZoneInfo

from ntintel.games import HOME, ROOT
from ntintel.items import UNITS, Item, money
from ntintel.outbox import SITE, Event

NAME, ICON = "TCG MA", f"{HOME}icon-512.png"
PICTURES = ROOT / "frontend" / "public" / "bot"  # drawn for the bot, and published with the site
ISRAEL = ZoneInfo("Asia/Jerusalem")
MOST = 10  # embeds, by Discord's own limit
LARGE = 3  # with more cards than this in one message the pictures become small
LONGEST = 5800  # characters of all embeds in one message. Discord allows 6,000
TEXT = 1000
WAITING = 6
ALSO = 8
GREEN, AMBER, ORANGE, BLUE = 0x2ECC71, 0xF1C40F, 0xE67E22, 0x3498DB
GOLD, RED, GREY = 0xC9A227, 0xE74C3C, 0x95A5A6
STYLES = {  # an icon, and a colour for what has no price
    "opportunity": ("🔥", GREEN),
    "good_price": ("💎", GREEN),
    "box_offer": ("🛡", BLUE),
    "case_offer": ("📦", BLUE),
    "restock": ("🔄", BLUE),
    "preorder_open": ("📝", BLUE),
    "price_down": ("📉", BLUE),
    "official_update": ("🏛", GOLD),
    "new_product": ("🆕", GOLD),
    "msrp_published": ("🏛", GOLD),
    "msrp_changed": ("🏛", GOLD),
    "health": ("🩺", RED),
}
WORDS = {
    "en": {
        "ja": "Japanese",
        "fr": "French",
        "en": "English",
        "none": "No price shown yet",
        "deposit": "deposit only",
        "before": "was {price}",
        "above": "{n}% above {what}",
        "below": "{n}% below {what}",
        "at": "At {what}",
        "official": "the official price",
        "estimate": "our estimate",
        "shop": "🏪 Store",
        "credibility": "🛡 Credibility",
        "unrated": "No score yet",
        "ships": "🚚 Shipping",
        "israel": "Israel",
        "usa": "USA",
        "state": "📦 Status",
        "preorder": "Pre-order open",
        "in_stock": "In stock",
        "sold_out": "Sold out",
        "interest_list": "Waiting list open",
        "announced": "Announced, not open yet",
        "also": "More",
        "until": "until {day}",
        "checked": "Checked {when}",
        "unsure": "⚠️ Shipping to Israel is not confirmed",
        "never": "⛔ Does not ship to Israel",
        "buy": "🛒 To the store",
        "proof": "🔎 Details and proof",
        "compare": "⚖️ Compare prices",
        "unknown": "not stated",
        "now": "🟢 Open now at reliable stores",
        "now_text": "Open for orders when last read, at the time on each card. Not news."
        " Stores with a credibility score of 70 and above. ❔ means that shipping"
        " there is not confirmed.",
        "now_none": "Right now no reliable store that ships to Israel or the USA has a box or a"
        " case open.",
        "round": "🕐 Round-up, {at}",
        "round_read": "{n} pages were read since {since}, and {failed} did not answer.",
        "round_read_first": "{n} pages were read in this pass, and {failed} did not answer.",
        "round_quiet": "Nothing new at stores scored 70 and above.",
        "round_news": "🆕 What is new",
        "round_missed": "🆕 Not sent before, and still of use",
        "round_more": "and {n} more",
        "round_open": "🟢 Open now",
        "round_blisters": "🏴‍☠️ One Piece, blisters only",
        "round_blisters_none": "None is open at a reliable store that may ship to you."
        " {n} are watched.",
        "round_blisters_waiting": "{n} more are sold out and watched.",
        "waiting": "⏳ Sold out, and watched",
        "waiting_text": "A message comes here when one of them opens again:",
    },
    "he": {
        "ja": "יפנית",
        "fr": "צרפתית",
        "en": "אנגלית",
        "none": "עוד לא מוצג מחיר",
        "deposit": "מקדמה בלבד",
        "before": "היה {price}",
        "above": "{n}% מעל {what}",
        "below": "{n}% מתחת ל{what}",
        "at": "כמו {what}",
        "official": "המחיר הרשמי",
        "estimate": "האומדן שלנו",
        "shop": "🏪 חנות",
        "credibility": "🛡 אמינות",
        "unrated": "אין עדיין ציון",
        "ships": "🚚 משלוח",
        "israel": "ישראל",
        "usa": "ארה״ב",
        "state": "📦 מצב",
        "preorder": "הזמנה מוקדמת פתוחה",
        "in_stock": "במלאי",
        "sold_out": "אזל",
        "interest_list": "רשימת המתנה פתוחה",
        "announced": "הוכרז, עוד לא נפתח",
        "also": "עוד עדכונים",
        "until": "עד {day}",
        "checked": "נבדק {when}",
        "unsure": "⚠️ המשלוח לישראל לא מאומת",
        "never": "⛔ לא שולחת לישראל",
        "buy": "🛒 לחנות",
        "proof": "🔎 פרטים והוכחות",
        "compare": "⚖️ השוואת מחירים",
        "unknown": "לא צוין",
        "now": "🟢 פתוח עכשיו בחנויות אמינות",
        "now_text": "מה שהיה פתוח להזמנה בבדיקה האחרונה, והשעה רשומה בכל כרטיס. לא חדשות."
        " רק חנויות עם ציון אמינות 70 ומעלה. ❔ פירושו שהמשלוח ליעד הזה לא אומת.",
        "now_none": "כרגע אין בוקס או קייס פתוח בחנות אמינה ששולחת לישראל או לארה״ב.",
        "round": "🕐 סיכום {at}",
        "round_read": "נקראו {n} עמודים מאז {since}, ו-{failed} לא נענו.",
        "round_read_first": "נקראו {n} עמודים בסבב הזה, ו-{failed} לא נענו.",
        "round_quiet": "אין שום דבר חדש בחנויות עם ציון 70 ומעלה.",
        "round_news": "🆕 מה חדש",
        "round_missed": "🆕 עוד לא נשלח, ועדיין רלוונטי",
        "round_more": "ועוד {n}",
        "round_open": "🟢 פתוח עכשיו",
        "round_blisters": "🏴‍☠️ One Piece, רק בליסטרים",
        "round_blisters_none": "אין כרגע בליסטר פתוח בחנות אמינה שאולי שולחת אליך."
        " {n} נמצאים במעקב.",
        "round_blisters_waiting": "עוד {n} אזלו ונמצאים במעקב.",
        "waiting": "⏳ אזלו, ונמצאים במעקב",
        "waiting_text": "תגיע לכאן הודעה כשאחד מהם ייפתח שוב:",
    },
}
SHIPS = {"confirmed": "✅", "yes": "✅", "no": "❌"}  # any other answer: nobody knows yet
CATEGORIES = {
    "super_hot": ("🔥", GREEN),
    "hot_deal": ("⚡", GREEN),
    "shipmycards_deal": ("📮", GREEN),
    "good_price": ("💎", GREEN),
    "sealed_case": ("📦", BLUE),
    "new_preorder": ("📝", BLUE),
    "restock": ("🔄", BLUE),
    "price_drop": ("📉", BLUE),
    "new_product": ("🆕", BLUE),
    "official": ("🏛", GOLD),
    "deadline": ("⏰", AMBER),
    "new_supplier": ("🏪", BLUE),
    "shipping_update": ("🚚", BLUE),
    "social": ("📰", GOLD),
    "health": ("🩺", RED),
}
Card = Mapping[str, Any]
Embed = dict[str, Any]


def size(embed: Embed) -> int:
    """What Discord counts of an embed against its limit for one message."""
    texts = [embed.get("title"), embed.get("description")]
    texts += [embed.get("author", {}).get("name"), embed.get("footer", {}).get("text")]
    texts += [text for f in embed.get("fields", []) for text in (f["name"], f["value"])]
    return sum(len(t) for t in texts if t)


def parts(embeds: Iterable[Embed]) -> list[list[Embed]]:
    """As many messages as their number and length ask for."""
    found: list[list[Embed]] = [[]]
    for one in embeds:
        full = len(found[-1]) == MOST or sum(map(size, found[-1])) + size(one) > LONGEST
        if found[-1] and full:
            found.append([])
        found[-1].append(one)
    return found


def message(embeds: Iterable[Embed]) -> dict[str, Any]:
    """Under the app's own name and icon. Outside text must not be able to call @everyone."""
    return {
        "username": NAME,
        "avatar_url": ICON,
        "embeds": [*embeds],
        "allowed_mentions": {"parse": []},
    }


def embed(
    item: Item,
    card: Card | None,
    language: str,
    more: Callable[[Item], list[str]],
    large: bool = True,
) -> Embed:
    icon, colour = STYLES.get(item.kind, ("📰", GREY))
    title = getattr(item.title, language)
    if card:
        said, _, rest = title.partition(": ")
        was = money(item.previous_price_minor, item.currency)
        return offer(card, language, f"{icon} {said}" if rest else icon, was, large)
    return {
        "title": _side(f"{icon} {title}", language)[:250],
        "url": item.url,
        "color": colour,
        "description": "\n".join(more(item))[:TEXT],
        "timestamp": item.found_at.isoformat(),
        "footer": {"text": NAME, "icon_url": ICON},
    }


def event(news: Event, language: str, large: bool = True) -> Embed:
    """One thing of the queue, as the bot sends it to Telegram."""
    icon, colour = CATEGORIES.get(news.category, ("🔔", GREY))
    title = getattr(news.title, language)
    words = WORDS[language]
    if news.card:
        said, _, rest = title.partition(": ")
        head = f"{icon} {said}" if rest else icon
        if news.game == "one-piece":
            head += " · One Piece"
        before = next((c.before for c in news.changes if c.field == "price"), None)
        currency = news.card["price"]["currency"]
        was = money(int(before), currency) if before and before.isdigit() else before
        shown = offer(news.card, language, head, was, large)
    else:
        shown = {
            "title": _side(f"{icon} {title}", language)[:250],
            "url": news.url,
            "color": colour,
            "description": getattr(news.details, language)[:TEXT] if news.details else "",
            "footer": {"text": NAME, "icon_url": ICON},
        }
        if news.supplier:
            fields = _shop(news.supplier, news.supplier, WORDS[language])
            shown["fields"] = _shown(fields, language)
    if news.also:
        more = [
            f"• [{plain(getattr(a.title, language))}]({_escaped(a.url, whole=True)})"
            for a in news.also[:ALSO]
        ]
        text = "\n".join([f"**{words['also']}**", *more])
        shown["description"] = f"{shown['description']}\n\n{_sides(text, language)}".strip()
    return shown | {"timestamp": news.at.isoformat()}


def offer(
    card: Card, language: str, head: str, was: str | None = None, large: bool = True
) -> Embed:
    words, product, shop = WORDS[language], card["product"], card["supplier"]
    unit = UNITS.get(product["unit"] or "")
    name = product["code"] or product["name"]
    name = f"{getattr(unit, language)} {name}" if unit else name
    read = card["verification"]["verified_at"]
    checked = words["checked"].format(when=_clock(read)) if read else None
    lines = _price(card["price"], words, was)
    if card["shipping"]["israel"] != "confirmed":
        never = card["shipping"]["israel"] == "no"
        lines.append(f"**{words['never' if never else 'unsure']}**")
    if checked:
        lines.append(f"🕐 {checked}")
    shown: Embed = {
        "author": {"name": _side(head, language)[:250]},
        "title": _side(f"{name} · {words[product['language']]}", language)[:250],
        "url": card["url"],
        "color": _quality(card["price"]),
        "description": _sides("\n".join([*lines, "", _links(card, words)]), language),
        "fields": _shown(_fields(card, shop, words), language),
        "footer": {"text": NAME, "icon_url": ICON},
    }
    if picture := _picture(product):
        shown["image" if large else "thumbnail"] = {"url": picture}
    return shown


def _price(price: Card, words: Mapping[str, str], was: str | None) -> list[str]:
    own = _ltr(money(price["minor"], price["currency"]))
    if own is None:
        return [f"### {words['none']}"]
    ils = None if price["ils"] is None else _ltr(f"₪{price['ils']:,}")
    lines = [f"# {ils or own}"]
    small = [own if ils else None, words["deposit"] if price["kind"] == "deposit" else None]
    small.append(f"📉 {words['before'].format(price=_ltr(was))}" if was else None)
    lines.append(" · ".join(filter(None, small)))
    if price["reference"] and price["premium"] is not None:
        n = round(price["premium"])
        what = words["estimate" if price["reference"]["kind"] == "estimate" else "official"]
        said = words["above" if n > 0 else "below" if n < 0 else "at"].format(n=abs(n), what=what)
        lines.append(f"🎯 **{said}**")
    return [line for line in lines if line]


def _fields(card: Card, shop: Card, words: Mapping[str, str]) -> list[tuple[str, str]]:
    bought = card["purchase"]
    state = words.get(bought["state"], words["unknown"])
    if bought["deadline"]:
        day = f"{datetime.fromisoformat(bought['deadline']):%d.%m}"
        state += f"\n⏰ {words['until'].format(day=day)}"
    return [*_shop(shop, card["shipping"], words), (words["state"], state)]


def _shop(shop: Card, shipping: Card, words: Mapping[str, str]) -> list[tuple[str, str]]:
    score = shop["credibility"]
    rated = words["unrated"] if score is None else f"{meter(score)}\n**{_ltr(f'{score}/100')}**"
    ships = [f"{SHIPS.get(shipping[to], '❔')} {words[to]}" for to in ("israel", "usa")]
    return [
        (words["shop"], f"**{plain(shop['name'])}** {_flag(shop['country'])}".strip()),
        (words["credibility"], rated),
        (words["ships"], "\n".join(ships)),
    ]


def _shown(fields: list[tuple[str, str]], language: str) -> list[dict[str, Any]]:
    return [{"name": n, "value": _sides(v, language), "inline": True} for n, v in fields]


def _links(card: Card, words: Mapping[str, str]) -> str:
    where = (
        (words["buy"], card["url"]),
        (words["proof"], f"{SITE}#/opportunities?id={_escaped(card['id'])}"),
        (words["compare"], f"{SITE}#/prices?product={_escaped(card['product']['id'])}"),
    )
    return " · ".join(f"[{text}]({_escaped(url, whole=True)})" for text, url in where)


def _escaped(text: str, whole: bool = False) -> str:
    return quote(text, safe=":/?#&=%+,;@!~." if whole else "")


def _quality(price: Card) -> int:
    premium = price["premium"]
    if price["minor"] is None or premium is None:
        return BLUE
    return GREEN if premium <= 10 else AMBER if premium <= 50 else ORANGE


def open_now(offers: list[Card], waiting: list[Card], language: str, now: datetime) -> list[Embed]:
    """A look at what is open, sent when somebody asks for it. Its head says that it is no news."""
    words = WORDS[language]
    head: Embed = {
        "title": _side(words["now"], language),
        "url": f"{SITE}#/prices",
        "color": GREEN if offers else GREY,
        "description": _side(words["now_text" if offers else "now_none"], language),
        "timestamp": now.isoformat(),
        "footer": {"text": NAME, "icon_url": ICON},
    }
    shown = [offer(c, language, words["now"], None, len(offers) <= LARGE) for c in offers]
    if not waiting:
        return [head, *shown]
    lines = [words["waiting_text"], *(_line(card, language) for card in waiting[:WAITING])]
    return [
        head,
        *shown,
        {
            "title": _side(words["waiting"], language),
            "color": GREY,
            "description": "\n".join(_side(line, language) for line in lines),
        },
    ]


def _line(card: Card, language: str, ships: bool = False) -> str:
    price, unit = card["price"], UNITS.get(card["product"]["unit"] or "")
    cost = _ltr(f"₪{price['ils']:,}") if price["ils"] is not None else WORDS[language]["none"]
    shop = f"[{plain(card['supplier']['name'])}]({_escaped(card['url'], whole=True)})"
    kind = f"{getattr(unit, language) if unit else ''} {card['product']['code'] or ''}".strip()
    parts = [f"• {kind}", shop, f"**{cost}**", f"🛡 {card['supplier']['credibility']}"]
    if ships:
        to = card["shipping"]["israel"]
        parts.append(f"🚚 {WORDS[language]['israel']} {SHIPS.get(to, '❔')}")
        parts.append(WORDS[language]["checked"].format(when=_clock(_read(card))))
    # Without the marks the names and prices, which are Latin, would run in the wrong order.
    return ("\u200f · \u200f" if language == "he" else " · ").join(parts)


def _read(card: Card) -> str:
    return card["verification"]["verified_at"]


@dataclass(frozen=True)
class Roundup:
    """What the channel hears every three hours, so that silence is never a riddle."""

    at: datetime
    since: datetime
    read: int
    failed: int
    news: list[Event]
    open: list[Card]
    waiting: list[Card]
    blisters: list[Card]  # One Piece, open
    blisters_waiting: int
    first: bool = False  # it also tells what came before pushes were widened


def roundup(told: Roundup, language: str) -> Embed:
    words = WORDS[language]
    since = f"{told.since.astimezone(ISRAEL):%H:%M}"
    read = words["round_read_first" if told.first else "round_read"]
    parts = [[read.format(n=told.read, failed=told.failed, since=since)]]
    if told.news:
        parts.append([f"**{words['round_missed' if told.first else 'round_news']}**"])
        for news in told.news[:ALSO]:
            title = plain(getattr(news.title, language))
            when = f"{news.at.astimezone(ISRAEL):%H:%M}"
            parts[-1].append(f"• {when} [{title}]({_escaped(news.url, whole=True)})")
        if (left := len(told.news) - ALSO) > 0:
            parts[-1].append(words["round_more"].format(n=left))
    else:
        parts[0].append(words["round_quiet"])
    if told.open:
        parts.append([f"**{words['round_open']}**"])
        parts[-1] += [_line(c, language, ships=True) for c in told.open]
    else:
        parts.append([words["now_none"]])
    if told.waiting:
        parts.append([f"**{words['waiting']}**"])
        parts[-1] += [_line(c, language) for c in told.waiting[:WAITING]]
        if (left := len(told.waiting) - WAITING) > 0:
            parts[-1].append(words["round_more"].format(n=left))
    parts.append([f"**{words['round_blisters']}**"])
    parts[-1] += [_line(c, language, ships=True) for c in told.blisters]
    said = "round_blisters_waiting" if told.blisters else "round_blisters_none"
    parts[-1].append(words[said].format(n=told.blisters_waiting))
    return {
        "title": _side(words["round"].format(at=f"{told.at.astimezone(ISRAEL):%H:%M}"), language),
        "url": HOME,
        "color": GREEN if told.news else GREY,
        "description": _sides("\n\n".join("\n".join(p) for p in parts), language),
        "footer": {"text": NAME, "icon_url": ICON},
        "timestamp": told.at.isoformat(),
    }


def meter(score: int) -> str:
    """Ten steps, as the bot draws them."""
    full = (score + 5) // 10
    return "▰" * full + "▱" * (10 - full)


def _picture(product: Card) -> str | None:
    for name in (f"{product['id']}-{product['unit']}", product["id"]):
        if (PICTURES / f"{name}.jpg").is_file():
            return f"{HOME}bot/{name}.jpg"
    return None


def _flag(country: str | None) -> str:
    if not country or len(country) != 2 or not country.isalpha():
        return ""
    return "".join(chr(0x1F1E6 + ord(c) - ord("A")) for c in country.upper())


def _clock(at: str) -> str:
    return f"{datetime.fromisoformat(at).astimezone(ISRAEL):%d.%m %H:%M}"


def plain(name: str | None) -> str:
    """A shop's name must not become a link or a format of Discord's."""
    return "".join(c for c in name or "" if c not in "[]()*_~`|<>#")


def _ltr(text: str | None) -> str | None:
    """Keeps a number and its sign together inside a Hebrew line."""
    return f"\u2066{text}\u2069" if text else None


def _sides(text: str, language: str) -> str:
    return "\n".join(_side(line, language) for line in text.split("\n"))


def _side(line: str, language: str) -> str:
    """Discord takes the side of a line from its first letter, which may be a shop's or a code's."""
    if language != "he" or not line:
        return line
    mark, _, rest = line.partition(" ")
    # A heading's mark must stay first.
    return f"{mark} \u200f{rest}" if mark.strip("#") == "" and rest else f"\u200f{line}"
