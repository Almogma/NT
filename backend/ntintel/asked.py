"""The answer to "may I pay at this shop?", for the Telegram bot, and the shops it was asked about.

    python -m ntintel.asked LIVE_DATA_DIR [HOST...]

It writes two files on the live-data branch. shops.json has every recorded shop with its score, its
warning signs and an advice that follows fixed rules, whatever the score is: the bot's other lists
hold back a shop with a low score, but whoever asks about one has to be warned.

asked.json has the shops that somebody asked the bot about and that have no score yet, by address
and never by who asked. Their websites get the checks of sites.py, which open no page of the shop,
and the research looks at them first. A clean result there never means that a shop is safe.
"""

import json
import logging
import re
import sys
import time
from collections.abc import Callable, Iterable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.closed import why_closed
from ntintel.credibility import (
    PROTECTION,
    RULES,
    Assessment,
    assess,
    few_reviews,
    open_risks,
)
from ntintel.dataset import DATA_DIR, Credibility, Dataset, Supplier, read_dataset
from ntintel.hot import CREDIBLE_SHOP, read_reviews
from ntintel.runs import write
from ntintel.sites import Check, Outside, Sites, domain_of, inspect, known_domains

log = logging.getLogger(__name__)

Advice = Literal["ok", "careful", "no", "unknown"]
Reason = Literal[
    "middling_score",
    "few_reviews",
    "orders_unknown",
    "no_protection",
    "payment_unknown",
    "preorders",
]
PREORDERS = {"preorders_cancelled", "cancelled_preorder", "cancels_paid_orders", "allocations_cut"}
CAREFUL_FROM = 3  # the severity of a risk
WARNINGS = 4  # shown for one shop
SITE_WARNINGS = {"phishing_lists", "https_certificate", "domain_age", "lookalike"}
HOST = re.compile(
    r"(?=.{4,100}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)"
)
MOST_NEW = 10  # in one run
MOST_KEPT = 200
FORGOTTEN = timedelta(days=45)
AGAIN = timedelta(days=3)
SECONDS = 40.0


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Asked(Model):
    host: str
    asked_at: AwareDatetime
    checked_at: AwareDatetime | None = None
    checks: list[Check] = []


class AskedFile(Model):
    """asked.json on the live-data branch."""

    version: Literal[1] = 1
    shops: list[Asked] = []


class Warned(Model):
    text: str
    text_he: str
    url: str | None


class ShopAnswer(Model):
    id: str
    name: str
    country: str | None
    site: str  # the host, and the path where the shop has only a part of a site
    score: int | None
    advice: Advice
    because: list[Reason]
    warnings: list[Warned]  # the worst first
    rating: float | None
    reviews: int | None
    checked_at: AwareDatetime | None


class LeftOut(Model):
    host: str
    name: str
    text: str
    text_he: str
    url: str


class Shops(Model):
    """shops.json on the live-data branch."""

    version: Literal[1] = 1
    generated_at: AwareDatetime
    shops: list[ShopAnswer]
    left_out: list[LeftOut]
    asked: list[Asked]


def advise(
    supplier: Supplier, record: Credibility | None, found: Assessment, blocked: bool = False
) -> tuple[Advice, list[Reason]]:
    """Whether to pay there. `blocked`: the website is on a list of dangerous ones."""
    risks = open_risks(supplier, record)
    worst = max((r.severity for r in risks), default=0)
    rules = {r.rule for r in risks}
    methods = {p.method for p in supplier.payments}
    protected = supplier.accepts_paypal or any(PROTECTION.get(m, 0) >= 0.8 for m in methods)
    themes = [t for r in record.reviews for t in r.themes] if record else []
    because: list[Reason] = []
    if found.score is not None and found.score < CREDIBLE_SHOP:
        because.append("middling_score")
    if found.score is not None and few_reviews(record):
        because.append("few_reviews")
    # A good score can rest on the ratings of a physical store, which say nothing about sending.
    if found.score is not None and found.categories["fulfilment"].value is None:
        because.append("orders_unknown")
    if "irreversible_payment_only" in rules or (methods and not protected):
        because.append("no_protection")
    elif not protected:
        because.append("payment_unknown")
    if rules & PREORDERS or any(
        t.topic == "preorder" and t.direction == "negative" and t.reports == "several"
        for t in themes
    ):
        because.append("preorders")

    low = found.score is not None and found.score < RULES["bands"]["promising"]
    if (
        blocked
        or low
        or worst >= RULES["severe_from"]
        or supplier.status in ("high_risk", "blacklisted")
    ):
        # The other reasons say how to buy there after all.
        return "no", [r for r in because if r == "no_protection"]
    if found.score is None:
        return "unknown", because
    if worst >= CAREFUL_FROM or {*because} - {"payment_unknown"}:
        return "careful", because
    return "ok", because


def answers(data: Dataset, sites: Sites | None, now: datetime) -> list[ShopAnswer]:
    records = {c.supplier: c for c in data.credibility}
    today = now.astimezone(UTC).date()
    rows = []
    for supplier in data.suppliers:
        if not supplier.website:
            continue
        record = records.get(supplier.id)
        found = assess(supplier, record, today)
        seen = sites.suppliers.get(supplier.id) if sites else None
        # An address that changed since then was not the one that was checked.
        checks = seen.checks if seen and seen.url == str(supplier.website) else []
        failed = [c for c in checks if c.id in SITE_WARNINGS and c.result == "failed"]
        blocked = any(c.id == "phishing_lists" for c in failed)
        advice, because = advise(supplier, record, found, blocked)
        risks = sorted(open_risks(supplier, record), key=lambda r: -r.severity)
        # A new address is a risk on record at some shops, and says the same twice.
        dated = any(r.rule == "new_domain" for r in risks)
        of_site = [
            Warned(text=c.text, text_he=c.text_he, url=c.url)
            for c in failed
            if not (dated and c.id == "domain_age")
        ]
        of_shop = [Warned(text=r.text, text_he=r.text_he or r.text, url=str(r.url)) for r in risks]
        warnings = [*of_site, *of_shop] if blocked else [*of_shop, *of_site]
        if advice == "ok" and not checks:  # The score speaks of the address it was read for.
            advice, warnings = "careful", [*warnings[: WARNINGS - 1], _unchecked(supplier)]
        reviews = read_reviews(record)
        rows.append(
            ShopAnswer(
                id=supplier.id,
                name=supplier.name,
                country=supplier.country,
                site=_site(str(supplier.website)),
                score=found.score,
                advice=advice,
                because=because,
                warnings=warnings[:WARNINGS],
                rating=reviews.rating if reviews else None,
                reviews=reviews.count if reviews else None,
                checked_at=record.checked_at if record else supplier.verified_at,
            )
        )
    return rows


def _unchecked(supplier: Supplier) -> Warned:
    return Warned(
        text="The website's current address was not checked yet.",
        text_he="הכתובת הנוכחית של האתר עוד לא נבדקה.",
        url=str(supplier.website),
    )


def _site(url: str) -> str:
    parts = urlsplit(url)
    path = parts.path.rstrip("/")
    # /en or /de-de is only the language of a home page.
    if re.fullmatch(r"(/[a-z]{2}([-_][a-z]{2})?|/home)?", path, re.IGNORECASE):
        path = ""
    return (parts.hostname or "").removeprefix("www.") + path


def left_out() -> list[LeftOut]:
    rows = json.loads((DATA_DIR.parent / "research/excluded.json").read_text("utf-8"))
    return [
        LeftOut(
            host=r["host"],
            name=r["shop"],
            text=r["reason"],
            text_he=r.get("reason_he") or r["reason"],
            url=r["source"],
        )
        for r in rows
    ]


def remember(
    before: AskedFile | None, hosts: Iterable[str], settled: set[str], now: datetime
) -> AskedFile:
    """The waiting shops, with the new ones. `settled` are domains that need no further look."""
    kept = {a.host: a for a in (before.shops if before else [])}
    new = [h.lower().rstrip(".").removeprefix("www.") for h in hosts]
    for host in [*dict.fromkeys(h for h in new if HOST.fullmatch(h))][:MOST_NEW]:
        old = kept.get(host)
        kept[host] = (
            old.model_copy(update={"asked_at": now}) if old else Asked(host=host, asked_at=now)
        )
    rows = [
        a
        for a in kept.values()
        if domain_of(f"https://{a.host}/") not in settled and now - a.asked_at < FORGOTTEN
    ]
    return AskedFile(shops=sorted(rows, key=lambda a: a.asked_at, reverse=True)[:MOST_KEPT])


def look(
    file: AskedFile,
    recorded: set[str],
    known: set[str],
    outside: Outside,
    now: datetime,
    clock: Callable[[], float] = time.monotonic,
) -> AskedFile:
    """Checks the websites whose turn it is. Those of recorded shops are checked by sites.py."""
    started, rows = clock(), []
    for row in file.shops:
        due = not row.checked_at or now - row.checked_at >= AGAIN
        waits = domain_of(f"https://{row.host}/") not in recorded
        if due and waits and clock() - started < SECONDS:
            checks = inspect(row.host, known, outside, now)
            row = row.model_copy(update={"checked_at": now, "checks": checks})
        rows.append(row)
    return AskedFile(shops=rows)


def waiting(file: AskedFile | None, data: Dataset) -> list[str]:
    """For the research: each shop with what stands in its way."""
    ids = {domain_of(str(s.website)): s.id for s in data.suppliers if s.website}
    rows = []
    for row in file.shops if file else []:
        shop = ids.get(domain_of(f"https://{row.host}/"))
        line = f"{row.host} (asked on {row.asked_at:%Y-%m-%d})"
        line += f" recorded as {shop}, without a score" if shop else " not recorded"
        failed = [c.text for c in row.checks if c.result == "failed"]
        if failed:
            line += f". Its website: {' '.join(failed)}"
        if reason := why_closed(f"https://{row.host}/"):
            line += f"  DO NOT OPEN: {reason}"
        rows.append(line)
    return rows


def load(directory: Path) -> AskedFile | None:
    path = directory / "asked.json"
    return AskedFile.model_validate_json(path.read_text("utf-8")) if path.exists() else None


def update(
    directory: Path, hosts: Iterable[str], data: Dataset, outside: Outside, now: datetime
) -> Shops:
    path = directory / "sites.json"
    checked = Sites.model_validate_json(path.read_text("utf-8")) if path.exists() else None
    shops, gone = answers(data, checked, now), left_out()
    settled = {domain_of(f"https://{s.site}") for s in shops if s.advice != "unknown"}
    settled |= {domain_of(f"https://{r.host}/") for r in gone}
    recorded = {domain_of(f"https://{s.site}") for s in shops}
    asked = look(
        remember(load(directory), hosts, settled, now), recorded, known_domains(data), outside, now
    )
    result = Shops(generated_at=now, shops=shops, left_out=gone, asked=asked.shops)
    write(directory / "asked.json", asked)
    write(directory / "shops.json", result, indent=None)
    return result


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.ERROR)
    directory, *hosts = sys.argv[1:]
    with httpx.Client() as client:
        found = update(Path(directory), hosts, read_dataset(), Outside(client), datetime.now(UTC))
    log.info("%d shops, %d asked about and without a score", len(found.shops), len(found.asked))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
