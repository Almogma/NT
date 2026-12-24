"""Websites whose owners do not want automated reading: research/closed.json, with the reasons.

A person may open them. Neither agent does, and their records are marked as checked by hand.
"""

import json
from functools import cache
from urllib.parse import urlsplit

from ntintel.dataset import DATA_DIR


@cache
def hosts() -> dict[str, str]:
    rows = json.loads((DATA_DIR.parent / "research/closed.json").read_text("utf-8"))
    return {row["host"]: row["reason"] for row in rows}


def why_closed(url: str | None) -> str | None:
    """The reason not to open this address, or None."""
    parts = (urlsplit(url or "").hostname or "").split(".")
    return next(filter(None, (hosts().get(".".join(parts[i:])) for i in range(len(parts)))), None)
