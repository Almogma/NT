"""Shops that sell the Naruto cards and are not recorded yet, through a search service.

    python -m ntintel.finder

It asks Keenable (keenable.ai), whose documentation offers searches without a key or an account,
at a low rate. Its terms allow use for ourselves and not passing its answers on, so nothing here
is saved or published: what is found is a lead. A shop enters the data only with what its own
pages say, after its terms were read.
"""

import json
import re
import sys
import time
from collections.abc import Iterable
from dataclasses import dataclass
from urllib.parse import urlsplit

import httpx

from ntintel.closed import why_closed
from ntintel.dataset import Dataset, read_dataset
from ntintel.research import ROOT, addresses

URL = "https://api.keenable.ai/v1/search/public"
HEADERS = {"X-Keenable-Title": "card-release-watch"}
AIM = "Online shops with a product page that sells this sealed product"
RESULTS = 20
PAUSE = 3.0  # seconds between two searches
QUERIES = (
    "810233920491",
    "naruto 2927611",  # Bandai's own number of the English NT-01 box
    "Naruto Card Game NT-01 booster box in stock",
    "Naruto Card Game NT-01 booster box pre-order",
    "Naruto Card Game NT-01 sealed case 12 boxes",
    "Naruto Card Game ST-01 starter deck buy",
    "Naruto Card Game DP-01 double pack pre-order",
    "Naruto Card Game NT-01 Display kaufen vorbestellen",
    "Naruto Card Game NT-01 box preordine negozio",
    "Naruto Card Game NT-01 caja de sobres reserva tienda",
    "Naruto Card Game NT-01 caixa boosters pré-venda loja",
    "Naruto Card Game NT-01 booster box przedsprzedaż sklep",
    "Naruto Card Game NT-01 booster box voorverkoop winkel",
    "ナルト カードゲーム NT-01 BOX 予約 通販",
    "Naruto Card Game NT-01 booster box Asia English",
    "火影忍者 卡牌遊戲 NT-01 補充包 預購",
    "Naruto Card Game NT-01 display précommande boutique",
)
NAMES = re.compile(r"naruto|ナルト|火影", re.IGNORECASE)


@dataclass
class Lead:
    host: str
    url: str
    title: str
    text: str
    seen: str  # when the service read the page, which may be weeks ago
    closed: str | None  # why its pages may not be opened


def _host(url: str) -> str:
    return (urlsplit(url).hostname or "").lower().removeprefix("www.")


def recorded(data: Dataset) -> set[str]:
    """Hosts that the data names anywhere, and those the owner left out."""
    known = {address.split("/")[0] for address in addresses(data.model_dump())}
    left_out = json.loads((ROOT / "research/excluded.json").read_text("utf-8"))
    return known | {row["host"] for row in left_out}


def leads(rows: Iterable[dict], known: set[str]) -> list[Lead]:
    """One for each new host, with the first of its pages that names the game."""
    found: dict[str, Lead] = {}
    for row in rows:
        url, title = str(row.get("url") or ""), " ".join(str(row.get("title") or "").split())
        host = _host(url)
        if (
            not host
            or host in found
            or host.endswith("keenable.ai")
            or not NAMES.search(f"{title} {url}")
        ):
            continue
        if any(host == k or host.endswith(f".{k}") for k in known):
            continue
        text = " ".join(str(row.get("snippet") or "").split())[:200]
        seen = str(row.get("acquired_at") or "")[:10]
        found[host] = Lead(host, url, title[:100], text, seen, why_closed(url))
    return list(found.values())


def search(client: httpx.Client, queries: Iterable[str], pause: float = PAUSE) -> list[dict]:
    """The rows of all searches. It stops at the first refusal, and keeps what came before."""
    rows: list[dict] = []
    for number, query in enumerate(queries):
        if number:
            time.sleep(pause)
        about = {"query": query, "objective": AIM, "max_results": RESULTS}
        try:
            answer = client.post(URL, headers=HEADERS, json=about)
            answer.raise_for_status()
            rows += answer.json().get("results") or []
        except (httpx.HTTPError, ValueError) as error:
            status = getattr(getattr(error, "response", None), "status_code", type(error).__name__)
            print(f"Stopped after {number} searches: {status}", file=sys.stderr)
            break
    return rows


def main() -> int:
    with httpx.Client(timeout=30) as client:
        rows = search(client, QUERIES)
    new = leads(rows, recorded(read_dataset()))
    print(f"{len(rows)} results, {len(new)} new sites. They are leads: unverified, and maybe old.")
    for lead in new:
        print(
            f"\n{lead.host}  read {lead.seen or 'at an unknown time'}\n  {lead.url}\n  {lead.title}"
        )
        print(f"  DO NOT OPEN: {lead.closed}" if lead.closed else f"  {lead.text}")
    return 0 if rows else 1


if __name__ == "__main__":
    raise SystemExit(main())
