"""Which changes in a shop's shipping deserve a message of their own, and its words."""

import re
from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Literal, get_args

from ntintel.history import Change
from ntintel.hot import Said
from ntintel.items import Text

News = Literal[
    "ships_israel_new",
    "shipmycards_confirmed",
    "shipping_cheaper",
    "route_new",
    "origin_changed",
    "shipping_lost",
]
KINDS: tuple[News, ...] = get_args(News)
WARNINGS = ("origin_changed", "shipping_lost")
YES = ("confirmed", "verified", "policy")
RECENT = timedelta(days=7)
PLACES = {
    "israel": Text(en="Israel", he="ישראל"),
    "usa": Text(en="the USA", he="ארה״ב"),
    "arizona": Text(en="Arizona", he="אריזונה"),
    "shipmycards": Text(en="ShipMyCards", he="ShipMyCards"),
}
PRICE = re.compile(r"^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$")


def _amount(text: str | None) -> tuple[str, float] | None:
    found = PRICE.match(text or "")
    return (found[1], float(found[2].replace(",", ""))) if found else None


def kind_of(change: Change) -> News | None:
    """None also where a gap was only filled: that the shop ships to the USA may be old news."""
    if change.record != "supplier":
        return None
    before, after = change.before, change.after
    if change.field == "israel_rate":
        was, now = _amount(before), _amount(after)
        return "shipping_cheaper" if was and now and was[0] == now[0] and now[1] < was[1] else None
    if change.field == "origin":
        if not before or not after:
            return None
        added = set(before.split(", ")) < set(after.split(", "))
        return "route_new" if added else "origin_changed"
    if change.field not in PLACES or (before in YES) == (after in YES):
        return None
    if before in YES:
        return "shipping_lost" if after else None
    if change.field == "israel":
        return "ships_israel_new"
    if change.field == "shipmycards":
        return "shipmycards_confirmed"
    return "route_new" if before else None


def title(change: Change, kind: News) -> Text:
    shop, before, after = change.title.en, change.before, change.after
    if kind == "shipping_cheaper":
        return Text(
            en=f"{shop}: shipping to Israel went down from {before} to {after}",
            he=f"{shop}: המשלוח לישראל הוזל מ-{before} ל-{after}",
        )
    if kind == "origin_changed":
        return Text(
            en=f"{shop} now ships from {after}, not from {before}",
            he=f"{shop}: המשלוח יוצא עכשיו מ-{after} במקום מ-{before}",
        )
    if change.field == "origin":
        return Text(
            en=f"{shop} ships from another place too: {after}",
            he=f"{shop}: נוסף מקום שממנו שולחים: {after}",
        )
    place = PLACES[change.field]
    if kind == "shipping_lost":
        if after in ("no", "unsupported"):
            return Text(
                en=f"{shop} no longer ships to {place.en}",
                he=f"{shop}: אין יותר משלוח ל{_to(place.he)}",
            )
        return Text(
            en=f"{shop}: shipping to {place.en} is no longer confirmed",
            he=f"{shop}: המשלוח ל{_to(place.he)} כבר לא מאושר",
        )
    if kind == "shipmycards_confirmed":
        return Text(
            en=f"{shop} confirms that it ships to ShipMyCards",
            he=f"{shop}: אושר משלוח ל-ShipMyCards",
        )
    if before in ("no", "unsupported"):
        return Text(
            en=f"{shop} now ships to {place.en}", he=f"{shop} התחילה לשלוח ל{_to(place.he)}"
        )
    return Text(
        en=f"{shop} is confirmed to ship to {place.en}", he=f"{shop}: אושר משלוח ל{_to(place.he)}"
    )


def _to(name: str) -> str:
    """Hebrew joins "to" to the word, and sets a Latin name apart with a hyphen."""
    return f"-{name}" if name.isascii() else name


def recent(changes: Iterable[Change], now: datetime) -> dict[str, list[tuple[bool, Said]]]:
    """By supplier: this week's shipping news, the last word on each subject. True: a warning."""
    found: dict[str, list[tuple[bool, Said]]] = {}
    seen = set()
    for change in changes:  # newest first
        if now - change.at > RECENT:
            break
        if change.record != "supplier" or (change.ref, change.field) in seen:
            continue
        if kind := kind_of(change):
            seen.add((change.ref, change.field))
            said = Said(id=kind, url=change.url)
            if said not in [s for _, s in found.get(change.ref, [])]:
                found.setdefault(change.ref, []).append((kind in WARNINGS, said))
    return found
