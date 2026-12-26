"""Listings on eBay, through its official Browse API, and only with the owner's own keys.

`python -m ntintel.ebay` is a step of its own in monitor.yml, so that no other part sees the keys.

eBay's rules decide the shape of this module (EBAY.md has the links):
- Its pages are never opened. Only the API is asked, and not without keys.
- What is shown may be at most six hours old, so what is older is deleted, and the site
  hides it by its own clock too.
- No old listing may stay anywhere. A commit that was pushed over can still be opened by its
  address, so nothing goes to the live-data branch, an artifact or the log. The listings are the
  text of one GitHub release, which keeps no earlier versions, and which starts out empty because
  the public list of events repeats the text a release was published with.
- It stands apart: never beside other shops, never in the ranking, the history or the evidence,
  and no price is measured against it or worked out from it.
- Nothing about a seller is read from the answer, so nothing of theirs can be kept.
- The research, which is an AI, does not read them.
"""

import base64
import logging
import os
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.agent import read_settings
from ntintel.dataset import Dataset, read_dataset
from ntintel.games import GAME
from ntintel.hot import UNITS
from ntintel.identity import identify

TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token"
SEARCH_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search"
SCOPE = "https://api.ebay.com/oauth/api_scope"
KEYS = ("EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET")
# Every game has a release of its own. Keep in step with frontend/src/ebay.ts.
TAG = "ebay-listings" if GAME.id == "naruto" else f"ebay-listings-{GAME.id}"
MAX_TEXT = 120_000  # GitHub takes 125,000 characters
EVERY = timedelta(hours=2, minutes=50)  # with a pass every half hour, about every three hours
MAX_AGE = timedelta(hours=6)  # section 8.1(c) of eBay's API license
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
CODES = 6  # barcodes searched on each site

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


class Board:
    """The one place where the listings are: the text of a release, replaced as a whole."""

    def __init__(self, client: httpx.Client, repository: str, token: str) -> None:
        self.client, self.base = client, f"https://api.github.com/repos/{repository}/releases"
        self.headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
        }
        self.id: int | None = None

    def _call(self, method: str, path: str, **about) -> httpx.Response:
        answer = self.client.request(method, self.base + path, headers=self.headers, **about)
        if answer.status_code != 404:
            answer.raise_for_status()
        return answer

    def read(self) -> Ebay | None:
        answer = self._call("GET", f"/tags/{TAG}")
        if answer.status_code == 404:
            return None
        found = answer.json()
        self.id = found["id"]
        try:
            return Ebay.model_validate_json(found["body"] or "")
        except ValueError:
            return None  # Somebody edited it by hand. It is written anew.

    def write(self, record: Ebay) -> None:
        if self.id is None:
            about = {"tag_name": TAG, "name": "eBay", "body": "", "prerelease": True}
            made = self._call("POST", "", json=about | {"make_latest": "false"})
            self.id = made.json()["id"]
        self._call("PATCH", f"/{self.id}", json={"body": _fit(record)})

    def clear(self) -> None:
        if self.id is not None:
            self._call("DELETE", f"/{self.id}")
            self.id = None


def _fit(record: Ebay) -> str:
    items = record.items
    while len(text := record.model_copy(update={"items": items}).model_dump_json()) > MAX_TEXT:
        items = items[: len(items) * 9 // 10]
    return text


def update(
    board: Board,
    data: Dataset,
    client: httpx.Client,
    env: Mapping[str, str],
    now: datetime,
    paused: bool = False,
) -> Ebay | None:
    """Read again when it is time. Without keys there is no release, and the site says so."""
    last = board.read()
    keys = [env.get(name, "").strip() for name in KEYS]
    if not all(keys):
        board.clear()
        return None
    before = last
    if not paused and (last is None or now - last.attempted_at >= EVERY):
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
    if last and (last.read_at is None or now - last.read_at > MAX_AGE):
        last = last.model_copy(update={"read_at": None, "items": []})
    if last and last != before:
        board.write(last)
    return last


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
    asked = [({"q": query}, None) for query in GAME.ebay_queries]
    asked += [({"gtin": code}, code) for code in barcodes(data)]  # eBay takes it only without words
    for what, code in asked:
        for site, israel in searches:
            params = {**what, "limit": str(LIMIT)}
            if israel:
                params["filter"] = "deliveryCountry:IL"
            try:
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
            except Refused as error:
                if code is None or error.problem == "limit":
                    raise
                log.warning("eBay: a search by barcode failed on %s", site)
                continue  # What the words found stays.
            for row in answer.get("itemSummaries") or []:
                item = _listing(row, site, israel, data, code)
                # The words, and the condition, run first, and their answer stays.
                if item and (
                    item.id not in found or (israel and not found[item.id].ships_to_israel)
                ):
                    found[item.id] = item
    return list(found.values())[:KEEP]


def barcodes(data: Dataset) -> list[str]:
    """Of sealed boxes, displays and cases. eBay finds only American codes this way."""
    codes = [b.value for p in data.products for b in p.barcodes if b.unit in UNITS]
    return [code for code in codes if len(code) == 12][:CODES]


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


def _listing(
    row: dict, site: str, israel: bool, data: Dataset, code: str | None = None
) -> Listing | None:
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
    known = identify(data, title, barcode=code)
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


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    for name in ("httpx", "httpcore"):  # They log full addresses.
        logging.getLogger(name).setLevel(logging.ERROR)
    env = dict(os.environ)
    try:
        with httpx.Client(timeout=20, follow_redirects=False) as client:
            board = Board(client, env["GITHUB_REPOSITORY"], env["GITHUB_TOKEN"])
            paused = read_settings().monitor.paused
            last = update(board, read_dataset(), client, env, datetime.now(UTC), paused)
    except httpx.HTTPError as error:
        # The kind only. The rest of the monitoring does not depend on this step.
        print(f"::warning::The eBay listings were not updated: {type(error).__name__}")
        return 0
    log.info("eBay: %s", "no keys" if last is None else last.problem or f"{len(last.items)} found")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
