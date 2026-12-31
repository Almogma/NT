"""Changes that no research may publish by itself, because a deceived one would make them.

The research reads pages written by strangers. A page can say that a shop moved to a new address,
that a warning is outdated, or carry another shop's reviews. Each of these would raise a shop that
nobody checked. A person may make such a change: see "Changes a person makes" in SECURITY.md.
"""

import re
from collections import Counter
from urllib.parse import parse_qs, unquote, urlsplit

from ntintel import addresses
from ntintel.credibility import DELIVERS, PROMISED
from ntintel.dataset import Dataset, ReviewProfile, ReviewTheme, Supplier
from ntintel.trust import COMPLAINTS

HELD_BACK = ("high_risk", "blacklisted")
NAMED = 5
ENOUGH_TO_TELL = 20  # reviews. Two shops may well have the same rating from fewer


def dangers(before: Dataset, now: Dataset) -> list[str]:
    found: list[str] = []
    were = {s.id: s for s in before.suppliers}
    reviewed = {c.supplier for c in before.credibility if c.reviews or c.findings}
    for supplier in now.suppliers:
        if was := were.get(supplier.id):
            found += _supplier(was, supplier, supplier.id in reviewed)
    old, new = ({c.supplier: c for c in d.credibility} for d in (before, now))
    for name in old.keys() & new.keys():
        if lost := _risks(old[name].risks) - _risks(new[name].risks):
            found.append(f"credibility {name}: risks were removed or lowered: {_named(lost)}")
        if lost := _against(old[name]) - _against(new[name]):
            found.append(f"credibility {name}: findings against it were removed: {_named(lost)}")
        pages = {str(r.url): r.themes for r in new[name].reviews}
        for review in old[name].reviews:
            now_there = [t for t in pages.get(str(review.url), []) if t.direction == "negative"]
            gone, milder = set(), set()
            for theme in review.themes:
                if theme.direction == "negative" and not any(_as_bad(t, theme) for t in now_there):
                    kept = any(t.topic == theme.topic for t in now_there)
                    (milder if kept else gone).add(theme.topic)
            if gone:
                found.append(f"credibility {name}: complaints were removed: {_named(gone)}")
            if milder:
                found.append(f"credibility {name}: complaints were made milder: {_named(milder)}")
    return sorted(found) + _borrowed(before, now)


def _supplier(was: Supplier, now: Supplier, reviewed: bool) -> list[str]:
    found = []
    if was.website and not (now.website and addresses.own(was, now.website)):
        found.append(f"suppliers {now.id}: the website changed")
    elif now.website and not was.website and reviewed:
        found.append(f"suppliers {now.id}: a reviewed shop got a website")
    if was.status in HELD_BACK and now.status not in HELD_BACK:
        found.append(f"suppliers {now.id}: is no longer {was.status}")
    if lost := _risks(was.risks) - _risks(now.risks):
        found.append(f"suppliers {now.id}: risks were removed or lowered: {_named(lost)}")
    known = {(c.channel, c.value) for c in was.contacts}
    for contact in now.contacts:
        # On its own site a shop may say what it likes. Of another page nobody knows who wrote it.
        if (contact.channel, contact.value) not in known and not addresses.own(
            was, contact.source.url
        ):
            found.append(f"suppliers {now.id}: a contact that its own site does not show")
    if was.contacts and not {(c.channel, c.value) for c in now.contacts} & known:
        found.append(f"suppliers {now.id}: every known contact was replaced")
    return found


def _risks(risks) -> Counter:
    """Each point of severity, so that a milder one counts as a loss."""
    count: Counter = Counter()
    for risk in risks:
        count[risk.rule] += risk.severity
    return count


def _against(record) -> set[str]:
    return {f"{f.topic} {f.url}" for f in record.findings if f.direction == "against"}


def _as_bad(now: ReviewTheme, was: ReviewTheme) -> bool:
    """Whether a complaint still says at least what it said, maybe under a stricter name."""
    if now.topic != was.topic and (now.text != was.text or _weight(now) < _weight(was)):
        return False
    return (
        (now.reports == "several" or was.reports == "one")
        and (was.latest is None or (now.latest or "") >= was.latest)
        and (now.cards is not False or was.cards is False)
    )


def _weight(theme: ReviewTheme) -> int:
    """How much a topic of complaints counts, see credibility.py and trust.py."""
    return 2 * (theme.topic in PROMISED) + (theme.topic in COMPLAINTS) + (theme.topic in DELIVERS)


def _borrowed(before: Dataset, now: Dataset) -> list[str]:
    """Reviews of one shop that are filed under another one as well: from the same page, however
    its address is written, or with the same numbers on a page that was just added."""
    had = {(c.supplier, page) for c in before.credibility for r in c.reviews for page in _pages(r)}
    owners: dict[str, set[str]] = {}
    numbers: dict[tuple[float, int], set[str]] = {}
    for record in now.credibility:
        for review in record.reviews:
            for page in _pages(review):
                owners.setdefault(page, set()).add(record.supplier)
            numbers.setdefault(_numbers(review), set()).add(record.supplier)
    found = {}
    for record in now.credibility:
        name = record.supplier
        for review in record.reviews:
            fresh = [page for page in _pages(review) if (name, page) not in had]
            others = {o for page in fresh for o in owners[page]} - {name}
            if others:
                found[name, _named(others)] = "its review page belongs to"
            alike = numbers[_numbers(review)] - {name} - others
            if fresh and alike and review.count >= ENOUGH_TO_TELL:
                found.setdefault((name, _named(alike)), "its reviews have the same numbers as")
    return [f"credibility {n}: {words} {others}" for (n, others), words in sorted(found.items())]


def _numbers(review: ReviewProfile) -> tuple[float, int]:
    return review.rating / review.scale, review.count


LANGUAGE = re.compile(r"[a-z]{2}(-[a-z]{2})?")
# Google has every place at one path, and names it behind the question mark.
PLACE = ("cid", "ludocid", "ftid", "place_id", "query", "q")


def _pages(review: ReviewProfile) -> set[str]:
    """The page without what a visitor can change in its address and still see the same reviews."""
    parts = urlsplit(str(review.url))
    labels = [x for x in (parts.hostname or "").lower().split(".") if x not in ("www", "m")]
    if len(labels) > 2 and LANGUAGE.fullmatch(labels[0]):
        labels = labels[1:]
    steps = [s.removeprefix("www.") for s in unquote(parts.path).lower().split("/") if s]
    if len(steps) > 1 and LANGUAGE.fullmatch(steps[0]):
        steps = steps[1:]
    page = "/".join([".".join(labels), *steps])
    if labels and labels[0] in ("google", "maps"):
        said = parse_qs(parts.query)
        if places := {f"{k}={v}" for k in PLACE for v in said.get(k, [])}:
            return {f"google?{' '.join(place.lower().split())}" for place in places}
    return {page}


def _named(names) -> str:
    return ", ".join(sorted(map(str, names))[:NAMED])
