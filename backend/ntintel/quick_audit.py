"""Offline freshness audit of the published quick queue. No store or Telegram requests."""

import argparse
import json
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from ntintel.cloud import State


def audit(state: State, at: datetime) -> dict:
    if at.tzinfo is None:
        raise ValueError("Use a timestamp with a UTC offset")
    counts: Counter[str] = Counter()
    watches = []
    for name in dict.fromkeys(state.quick):
        source = state.sources.get(name)
        checked = source.last_checked_at if source else None
        age = (at - checked).total_seconds() if checked else None
        if not source:
            status = "missing"
        elif source.failures or source.last_error:
            status = "failed"
        elif age is None:
            status = "waiting"
        elif age < 0:
            status = "future"
        elif age <= 300:
            status = "within_5m"
        elif age <= 900:
            status = "over_5_to_15m"
        else:
            status = "over_15m"
        counts[status] += 1
        watches.append({"watch": name, "status": status, "age_seconds": age})
    return {"as_of": at.isoformat(), "total": len(watches), "counts": counts, "watches": watches}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("state", type=Path)
    parser.add_argument("--at", type=datetime.fromisoformat, default=datetime.now(UTC))
    args = parser.parse_args()
    print(json.dumps(audit(State.model_validate_json(args.state.read_bytes()), args.at), indent=2))
