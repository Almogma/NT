"""Whether an offer's page belongs to the shop it is recorded under.

A shop is known by its website, and its score rests on what was read about that website. An offer at
another address may be anybody's, so it needs a line in research/also_at.json, which the research
cannot change. Even then nothing vouches for the other site: such an offer is
shown, and is never called trusted.
"""

import json
from functools import cache
from pathlib import Path
from typing import TYPE_CHECKING
from urllib.parse import urlsplit

if TYPE_CHECKING:
    from ntintel.dataset import Supplier

FILE = Path(__file__).parents[2] / "research/also_at.json"
# One site with many sellers. Being on it says nothing of which of them a page belongs to.
CROWDED = {
    *("facebook.com", "instagram.com", "linktr.ee", "x.com", "twitter.com", "tiktok.com"),
    *("t.me", "discord.gg", "discord.com", "google.com", "etsy.com", "tcgplayer.com"),
    *("whatnot.com", "cardmarket.com", "mercari.com", "rakuten.co.jp", "yahoo.co.jp", "vinted.com"),
}
CROWDED_NAMES = {"ebay", "amazon", "shopee", "carousell", "lazada"}  # under many endings


@cache
def listed() -> dict[str, tuple[str, ...]]:
    """By supplier: the other addresses its offers may have, as a host and maybe a path."""
    found: dict[str, tuple[str, ...]] = {}
    for row in json.loads(FILE.read_text("utf-8")):
        found[row["supplier"]] = (*found.get(row["supplier"], ()), row["address"])
    return found


def _domain(url: str) -> str:
    from ntintel.sites import domain_of  # it builds on the dataset

    return domain_of(url)


def _crowded(domain: str) -> bool:
    labels = domain.split(".")
    return ".".join(labels[-2:]) in CROWDED or domain in CROWDED or bool({*labels} & CROWDED_NAMES)


def _path(url: str) -> str:
    return urlsplit(url).path.rstrip("/").lower()


def _within(url: str, home: str) -> bool:
    """On the same site, and below the same path where `home` has one that matters."""
    domain = _domain(url)
    if domain != _domain(home):
        return False
    start = _path(home)
    if not _crowded(domain):
        return True
    return bool(start) and f"{_path(url)}/".startswith(f"{start}/")


def own(supplier: "Supplier", url: object) -> bool:
    """On the shop's own website. Of a shop without one, nothing can say so."""
    return supplier.website is not None and _within(str(url), str(supplier.website))


def known(supplier: "Supplier", url: object) -> bool:
    """On its own website, or at another address that the list allows."""
    if own(supplier, url):
        return True
    asked = str(url)
    for place in listed().get(supplier.id, ()):
        home = f"https://{place}"
        start = _path(home)
        if _domain(asked) == _domain(home) and f"{_path(asked)}/".startswith(f"{start}/"):
            return True
    return False
