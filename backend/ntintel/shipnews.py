"""Which changes in a shop's shipping deserve a message of their own, and its words.

By the owner's rule, a shop that ships to the USA ships to ShipMyCards too, unless the shop itself
says something else about forwarding companies. The messages say when an answer follows from that.
"""

import re
from collections.abc import Iterable, Mapping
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


def follows(change: Change, said: Mapping[str, str | None]) -> bool:
    """The change also settles ShipMyCards. `said` is what shops say about it themselves."""
    return change.field == "usa" and said.get(change.ref) is None


def kind_of(change: Change, said: Mapping[str, str | None]) -> News | None:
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
    if change.field == "shipmycards" and before is None and after not in YES:
        return "shipping_lost"  # until now the owner's rule may have counted it as a yes
    if change.field not in PLACES or (before in YES) == (after in YES):
        return None
    if before in YES:
        return "shipping_lost" if after else None
    if follows(change, said):
        return "shipmycards_confirmed"
    if change.field == "israel":
        return "ships_israel_new"
    if change.field == "shipmycards":
        return "shipmycards_confirmed"
    return "route_new" if before else None  # otherwise only a gap was filled


def title(change: Change, kind: News, said: Mapping[str, str | None]) -> Text:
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
    if follows(change, said) and kind == "shipping_lost":
        return Text(
            en=f"{shop} no longer ships to the USA, and so not to ShipMyCards",
            he=f"{shop}: אין יותר משלוח לארה״ב, ולכן גם לא ל-ShipMyCards",
        )
    if follows(change, said):
        return Text(
            en=f"{shop} ships to the USA, and so to ShipMyCards",
            he=f"{shop}: יש משלוח לארה״ב, ולכן גם ל-ShipMyCards",
        )
    if kind == "shipping_lost":
        if change.field == "shipmycards" and after == "unsupported":
            return Text(
                en=f"{shop} does not ship to forwarding companies such as ShipMyCards",
                he=f"{shop}: אין משלוח לחברות שילוח כמו ShipMyCards",
            )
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


def recent(
    changes: Iterable[Change], now: datetime, said: Mapping[str, str | None]
) -> dict[str, list[tuple[bool, Said]]]:
    """By supplier: this week's shipping news, the last word on each subject. True: a warning."""
    found: dict[str, list[tuple[bool, Said]]] = {}
    seen = set()
    for change in changes:  # newest first
        if now - change.at > RECENT:
            break
        if change.record != "supplier" or (change.ref, change.field) in seen:
            continue
        if kind := kind_of(change, said):
            seen.add((change.ref, change.field))
            said = Said(id=kind, url=change.url)
            if said not in [s for _, s in found.get(change.ref, [])]:
                found.setdefault(change.ref, []).append((kind in WARNINGS, said))
    return found
