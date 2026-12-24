"""Listings on eBay, through its official Browse API, and only with the owner's own keys.

eBay's rules decide the shape of this module (EBAY.md has the links):
- Its pages are never opened. Only the API is asked, and not without keys.
- What is shown may be at most six hours old, so a file older than that is deleted, and the site
  hides it by its own clock too.
- It stands apart: never beside other shops, never in the ranking, the history or the evidence,
  and no price is measured against it or worked out from it.
- Nothing about a seller is read from the answer, so nothing of theirs can be kept.
- The research, which is an AI, does not read this file.
"""

import base64
import logging
from collections.abc import Mapping
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.dataset import Dataset
from ntintel.identity import identify
from ntintel.runs import write

TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token"
SEARCH_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search"
SCOPE = "https://api.ebay.com/oauth/api_scope"
KEYS = ("EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET")
FILE = "ebay.json"
EVERY = timedelta(hours=2, minutes=50)  # with a pass every half hour, about every three hours
MAX_AGE = timedelta(hours=6)  # section 8.1(c) of eBay's API license
QUERIES = ("naruto card game NT-01", "naruto card game ST-01", "naruto bandai booster")
SITES = ("EBAY_US", "EBAY_GB", "EBAY_DE", "EBAY_FR", "EBAY_IT", "EBAY_ES", "EBAY_CA", "EBAY_AU")
HOSTS = (
    "ebay.com",
    "ebay.co.uk",
    "ebay.de",
    "ebay.fr",
    "ebay.it",
    "ebay.es",
    "ebay.ca",
    "ebay.com.au",
)
WAREHOUSE_SITE = "EBAY_US"  # also searched for what reaches only the owner's warehouse
LIMIT = 100  # results of one search
KEEP = 300

log = logging.getLogger("ntintel.ebay")


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Doubt(Model):
    """Ids as in identity.py."""

    id: str
    value: str | None = None


class Listing(Model):
    id: str
    site: str
    title: str
    url: str
    price: str  # as eBay states it
    currency: str
    condition: str | None
    country: str | None  # where the goods are
    ships_to_israel: bool | None  # None: found only by a search without that condition
    shipping: str | None  # to Israel, in the currency of the price
    product: str | None
    unit: str | None
    language: str | None
    warnings: list[Doubt]


class Ebay(Model):
    version: Literal[1] = 1
    read_at: AwareDatetime | None  # of the items
    attempted_at: AwareDatetime
    problem: Literal["keys_refused", "not_approved", "limit", "unreachable"] | None = None
    items: list[Listing] = []


class Refused(Exception):
    def __init__(self, problem: str) -> None:
        super().__init__(problem)
        self.problem = problem


def update(
    directory: Path, data: Dataset, client: httpx.Client, env: Mapping[str, str], now: datetime
) -> Ebay | None:
    """Read again when it is time. Without keys there is no file, and the site says so."""
    path = directory / FILE
    keys = [env.get(name, "").strip() for name in KEYS]
    if not all(keys):
        path.unlink(missing_ok=True)
        return None
    last = Ebay.model_validate_json(path.read_text("utf-8")) if path.exists() else None
    if last is None or now - last.attempted_at >= EVERY:
        try:
            last = Ebay(read_at=now, attempted_at=now, items=_read(client, data, *keys))
        except Refused as error:
            log.warning("eBay: %s", error.problem)
            last = Ebay(
                read_at=last.read_at if last else None,
                attempted_at=now,
                problem=error.problem,  # type: ignore[arg-type]
                items=last.items if last else [],
            )
    if last.read_at is None or now - last.read_at > MAX_AGE:
        last = last.model_copy(update={"read_at": None, "items": []})
    write(path, last)
    return last


def forget(directory: Path, now: datetime) -> None:
    """While the monitoring is paused nothing is read again, so what is there grows old."""
    path = directory / FILE
    if path.exists():
        last = Ebay.model_validate_json(path.read_text("utf-8"))
        if last.read_at is None or now - last.read_at > MAX_AGE:
            path.unlink()


def _read(client: httpx.Client, data: Dataset, name: str, secret: str) -> list[Listing]:
    word = base64.b64encode(f"{name}:{secret}".encode()).decode()
    answer = _ask(
        client,
        "POST",
        TOKEN_URL,
        headers={"Authorization": f"Basic {word}"},
        data={"grant_type": "client_credentials", "scope": SCOPE},
    )
    token = answer.get("access_token")
    if not token:
        raise Refused("keys_refused")
    found: dict[str, Listing] = {}
    searches = [(site, True) for site in SITES] + [(WAREHOUSE_SITE, False)]
    for site, israel in searches:
        for query in QUERIES:
            params = {"q": query, "limit": str(LIMIT)}
            if israel:
                params["filter"] = "deliveryCountry:IL"
            answer = _ask(
                client,
                "GET",
                SEARCH_URL,
                headers={
                    "Authorization": f"Bearer {token}",
                    "X-EBAY-C-MARKETPLACE-ID": site,
                    "X-EBAY-C-ENDUSERCTX": "contextualLocation=country%3DIL",
                },
                params=params,
            )
            for row in answer.get("itemSummaries") or []:
                item = _listing(row, site, israel, data)
                if item:  # The search with the condition runs first, and its answer stays.
                    found.setdefault(item.id, item)
    return list(found.values())[:KEEP]


def _ask(client: httpx.Client, method: str, url: str, **about) -> dict:
    """The answer as a dictionary. An error never carries a key or a token."""
    try:
        response = client.request(method, url, **about)
    except httpx.HTTPError:
        raise Refused("unreachable") from None
    if response.status_code == 429:
        raise Refused("limit")
    if response.status_code in (400, 401) and url == TOKEN_URL:
        raise Refused("keys_refused")
    if response.status_code in (401, 403):
        raise Refused("not_approved")
    if response.status_code != 200:
        raise Refused("unreachable")
    try:
        answer = response.json()
    except ValueError:
        raise Refused("unreachable") from None
    return answer if isinstance(answer, dict) else {}


def _listing(row: dict, site: str, israel: bool, data: Dataset) -> Listing | None:
    """Only the fields named here are taken. The seller is not among them."""
    try:
        title, price = str(row["title"]), row["price"]
        address = urlsplit(str(row["itemWebUrl"]))
        amount, currency, name = str(price["value"]), str(price["currency"]), str(row["itemId"])
        float(amount)
    except (KeyError, TypeError, ValueError):
        return None
    host = address.hostname or ""
    if address.scheme != "https" or not any(
        host == end or host.endswith(f".{end}") for end in HOSTS
    ):
        return None
    known = identify(data, title)
    if known.product is None and "code_unknown" not in {w.id for w in known.warnings}:
        return None  # Another game, or a single card, or nobody can tell.
    return Listing(
        id=name,
        site=site,
        title=title[:200],
        url=f"https://{host}{address.path}",
        price=amount,
        currency=currency,
        condition=row.get("condition"),
        country=(row.get("itemLocation") or {}).get("country"),
        ships_to_israel=True if israel else None,
        shipping=_shipping(row, currency) if israel else None,
        product=known.product,
        unit=known.unit,
        language=known.language,
        warnings=[Doubt(id=w.id, value=w.value) for w in known.warnings],
    )


def _shipping(row: dict, currency: str) -> str | None:
    for option in row.get("shippingOptions") or []:
        cost = option.get("shippingCost") or {}
        if cost.get("currency") == currency and cost.get("value") is not None:
            return str(cost["value"])
    return None
