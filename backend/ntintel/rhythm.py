"""At what hours each shop puts goods up, learned from what was seen, for the order of the checks.

The evidence is collected on the way, without a request of its own: when a product's page went up,
where the page itself says so; a sale that opened between two readings; and what a shop announced
on Discord. A shop has learned hours only when they gather more than chance would explain. Until
then the file says how many days are known, and nothing changes in the order of the checks.
"""

import logging
import re
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime, timedelta
from math import comb
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError

log = logging.getLogger(__name__)

FILE = "openings.json"  # one for all the games, because the shops are the same
NEEDED = 5  # different days
REMEMBERED = timedelta(days=180)  # a shop's habits change
KEEP = 60  # of one shop
SURE_WITHIN = timedelta(hours=2)  # a longer gap between two readings does not tell the hour
LENGTHS = (4, 8)  # hours
CHANCE = 0.05
HEAD_START = timedelta(minutes=15)

# Where one country has several, the one with most of its shops.
ZONES = {
    "AT": "Europe/Vienna",
    "AU": "Australia/Sydney",
    "BE": "Europe/Brussels",
    "BR": "America/Sao_Paulo",
    "CA": "America/Toronto",
    "CH": "Europe/Zurich",
    "CL": "America/Santiago",
    "CY": "Asia/Nicosia",
    "CZ": "Europe/Prague",
    "DE": "Europe/Berlin",
    "DK": "Europe/Copenhagen",
    "ES": "Europe/Madrid",
    "FI": "Europe/Helsinki",
    "FR": "Europe/Paris",
    "GB": "Europe/London",
    "GR": "Europe/Athens",
    "HK": "Asia/Hong_Kong",
    "HR": "Europe/Zagreb",
    "HU": "Europe/Budapest",
    "ID": "Asia/Jakarta",
    "IE": "Europe/Dublin",
    "IL": "Asia/Jerusalem",
    "IT": "Europe/Rome",
    "JP": "Asia/Tokyo",
    "KR": "Asia/Seoul",
    "LT": "Europe/Vilnius",
    "MX": "America/Mexico_City",
    "MY": "Asia/Kuala_Lumpur",
    "NL": "Europe/Amsterdam",
    "NZ": "Pacific/Auckland",
    "PE": "America/Lima",
    "PH": "Asia/Manila",
    "PL": "Europe/Warsaw",
    "PT": "Europe/Lisbon",
    "RO": "Europe/Bucharest",
    "SE": "Europe/Stockholm",
    "SG": "Asia/Singapore",
    "SI": "Europe/Ljubljana",
    "TH": "Asia/Bangkok",
    "TW": "Asia/Taipei",
    "US": "America/New_York",
    "ZA": "Africa/Johannesburg",
}

PUBLISHED = re.compile(
    r'published_at\\*["\']?\s*:\s*\\*["\'](\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:?\d\d))'
)


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Opening(Model):
    product: str | None
    unit: str | None
    after: AwareDatetime | None = None  # the last reading that still found it closed
    at: AwareDatetime
    # "page": when the product's page went up, which may be before its orders opened, or when the
    # shop showed it again. "reading" and "discord": it could be ordered.
    source: Literal["page", "reading", "discord"]


class Window(Model):
    """Hours on the shop's clock. It may pass midnight."""

    start: int
    hours: int
    inside: int  # of the days known, on how many the first opening came in these hours

    def holds(self, hour: int) -> bool:
        return (hour - self.start) % 24 < self.hours


class Shop(Model):
    zone: str
    days: int = 0  # different days whose hour is known
    opened: int = 0  # on how many of them an opening was seen, and not only a new page
    window: Window | None = None  # None while too little is known, or no hours stand out
    openings: list[Opening] = []  # newest first

    def lead(self, now: datetime) -> timedelta:
        """How much earlier its turn comes in its hours. Over a whole day this adds up to nothing,
        so what the shop gets then is taken from its other hours."""
        if not self.window:
            return timedelta()
        if self.window.holds(now.astimezone(ZoneInfo(self.zone)).hour):
            return HEAD_START
        return -HEAD_START * self.window.hours / (24 - self.window.hours)


class Rhythm(Model):
    version: Literal[1] = 1
    needed: int = NEEDED
    shops: dict[str, Shop] = {}

    def note(self, supplier: str, opening: Opening) -> None:
        shop = self.shops.setdefault(supplier, Shop(zone="UTC"))
        if opening not in shop.openings:
            shop.openings.append(opening)

    def lead(self, supplier: str | None, now: datetime) -> timedelta:
        shop = self.shops.get(supplier or "")
        return shop.lead(now) if shop else timedelta()

    def learn(self, countries: Mapping[str, str | None], now: datetime) -> None:
        """Work the hours out again from what is remembered."""
        for supplier, shop in list(self.shops.items()):
            recent = [o for o in shop.openings if now - REMEMBERED <= o.at <= now]
            if supplier not in countries or not recent:
                del self.shops[supplier]
                continue
            shop.openings = sorted(recent, key=lambda o: o.at, reverse=True)[:KEEP]
            shop.zone = ZONES.get(countries[supplier] or "", "UTC")
            hours = _hours(shop.openings, ZoneInfo(shop.zone))
            shop.days, shop.window = len(hours), find_window(hours)
            sales = [o for o in shop.openings if o.source != "page"]
            shop.opened = len(_hours(sales, ZoneInfo(shop.zone)))


def published(page: str, now: datetime) -> datetime | None:
    """When the product's page went up, if the page says it. None when it names several times,
    because then they are of other products too."""
    try:
        found = {datetime.fromisoformat(text) for text in PUBLISHED.findall(page)}
    except ValueError:  # Such as month 13. The stock on the page is still worth reading.
        return None
    if len(found) != 1 or (at := found.pop()) > now:
        return None
    return at.astimezone(UTC)


def _hours(openings: Iterable[Opening], zone: ZoneInfo) -> list[int]:
    """The hour of the first opening of each day. A shop puts many products up at once, and
    those are one habit and not many."""
    first: dict[object, datetime] = {}
    for opening in openings:
        at = opening.at
        if opening.after:
            if at - opening.after > SURE_WITHIN:
                continue
            at -= (at - opening.after) / 2
        here = at.astimezone(zone)
        first[here.date()] = min(first.get(here.date(), here), here)
    return [at.hour for at in first.values()]


def find_window(hours: list[int]) -> Window | None:
    """The hours that stand out, or None. Every window that was tried counts against the result,
    since with enough tries something always seems to stand out."""
    days, best = len(hours), []
    if days < NEEDED:
        return None
    for length in LENGTHS:
        for start in range(24):
            window = Window(start=start, hours=length, inside=0)
            window.inside = sum(map(window.holds, hours))
            chance = 24 * len(LENGTHS) * _at_least(window.inside, days, length / 24)
            if chance < CHANCE:
                middle = start + (length - 1) / 2
                away = sum(abs((h - middle + 12) % 24 - 12) for h in hours)
                best.append((chance, away, start, window))
    return min(best, key=lambda each: each[:3])[3] if best else None


def _at_least(count: int, of: int, share: float) -> float:
    return sum(comb(of, n) * share**n * (1 - share) ** (of - n) for n in range(count, of + 1))


def load(directory: Path) -> Rhythm | None:
    """What was learned so far. None when the file is damaged: the pass goes on without it, and
    must not write over what may still be repaired."""
    path = directory / FILE
    if not path.exists():
        return Rhythm()
    try:
        return Rhythm.model_validate_json(path.read_text("utf-8"))
    except (ValidationError, UnicodeDecodeError):
        log.exception("%s cannot be read", FILE)
        return None
