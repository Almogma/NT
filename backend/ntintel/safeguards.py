"""Changes that no research may publish by itself, because a deceived one would make them.

The research reads pages written by strangers. A page can say that a shop moved to a new address,
that a warning is outdated, or carry another shop's reviews. Each of these would raise a shop that
nobody checked. A person may make such a change: see "Changes a person makes" in SECURITY.md.
"""

from collections import Counter

from ntintel import addresses
from ntintel.dataset import Dataset, Supplier

HELD_BACK = ("high_risk", "blacklisted")
NAMED = 5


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
        themes = {str(r.url): _complaints(r) for r in new[name].reviews}
        for review in old[name].reviews:
            if lost := _complaints(review) - themes.get(str(review.url), set()):
                found.append(f"credibility {name}: complaints were removed: {_named(lost)}")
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


def _complaints(review) -> set[str]:
    return {t.topic for t in review.themes if t.direction == "negative"}


def _borrowed(before: Dataset, now: Dataset) -> list[str]:
    """Reviews of one shop that are filed under another one as well."""
    had = {(c.supplier, _page(r.url)) for c in before.credibility for r in c.reviews}
    owners: dict[str, set[str]] = {}
    for record in now.credibility:
        for review in record.reviews:
            owners.setdefault(_page(review.url), set()).add(record.supplier)
    return [
        f"credibility {name}: its review page belongs to {_named(others - {name})}"
        for page, others in sorted(owners.items())
        for name in sorted(others)
        if len(others) > 1 and (name, page) not in had
    ]


def _page(url: object) -> str:
    text = str(url).split("#")[0].partition("://")[2].removeprefix("www.")
    return text.partition("?")[0].rstrip("/").lower() if "trustpilot" in text else text.lower()


def _named(names) -> str:
    return ", ".join(sorted(map(str, names))[:NAMED])
