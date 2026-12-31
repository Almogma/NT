"""Joins the research's findings with what changed on the default branch meanwhile, by record.

Two runs that both add a record add it at the end of the same file. As text that is a conflict, and
a finding was then lost for hours. As records they have nothing to do with each other. What two
sides said differently about one thing is decided by the later reading, and refused without one.
"""

import json
from datetime import UTC, datetime
from typing import Any

# One look at one page: all of its facts are of the same moment, so they come from one side.
READINGS = {"offers": "checked_at", "posts": "checked_at", "checks": "attempted_at"}
DATED = {"suppliers": "verified_at", "credibility": "checked_at"}
LOOSE = ("research_backlog",)  # a to-do list, where nothing is lost by keeping what is there
Record = dict[str, Any]
MISSING = object()


class Conflict(ValueError):
    pass


def merge_text(name: str, base: str | None, ours: str | None, theirs: str, key) -> str:
    """`ours` is the default branch and `theirs` the research. `key` tells which record one is."""
    if ours is None or ours == base:
        return theirs
    if theirs == base:
        return ours
    was, mine, new = (json.loads(t) if t else None for t in (base, ours, theirs))
    if isinstance(mine, dict):
        merged: Any = _table(was or {}, mine, new)
    else:
        tables = [{key(name, r): r for r in rows or []} for rows in (was, mine, new)]
        if any(len(t) != len(rows or []) for t, rows in zip(tables, (was, mine, new), strict=True)):
            raise Conflict(f"{name}: two records have one key")
        merged = [*_records(name, *tables).values()]
    first = ours.partition("\n")[2]
    indent = len(first) - len(first.lstrip(" ")) or 2
    return json.dumps(merged, ensure_ascii=False, indent=indent) + "\n"


def _table(was: Record, mine: Record, new: Record) -> Record:
    """Hebrew texts by their English ones. Where both wrote one, what is published stays."""
    changed = {k: v for k, v in new.items() if was.get(k) != v}
    return mine | {k: v for k, v in changed.items() if mine.get(k) == was.get(k)}


def _records(name: str, was: dict, mine: dict, new: dict) -> dict[str, Record]:
    result = {}
    for key in [*mine, *(k for k in new if k not in mine)]:
        a, b, before = (t.get(key) for t in (mine, new, was))
        if b == before or a == b:
            found = a
        elif a == before:
            found = b
        elif name in LOOSE:
            found = a
        elif a is None or b is None:
            raise Conflict(f"{name}: {key} was removed on one side and changed on the other")
        else:
            found = _one(name, key, before or {}, a, b)
        if found is not None:
            result[key] = found
    return result


def _one(name: str, key: str, was: Record, mine: Record, new: Record) -> Record:
    field = READINGS.get(name) or DATED.get(name) or "checked_at"
    before, *dates = [_moment(r.get(field)) for r in (was, mine, new)]
    both_looked = all(dates) and before not in dates and dates[0] != dates[1]
    later = (mine if dates[0] > dates[1] else new) if both_looked else None
    if later and name in READINGS:
        return later
    result = {}
    for part in [*mine, *(k for k in new if k not in mine)]:
        a, b, before = (r.get(part, MISSING) for r in (mine, new, was))
        if b == before or a == b:
            found = a
        elif a == before:
            found = b
        elif (joined := _joined(before, a, b)) is not None:
            found = joined
        elif later:
            found = later.get(part, MISSING)
        else:
            raise Conflict(f"{name}: both sides changed {part} of {key}")
        if found is not MISSING:
            result[part] = found
    return result


def _moment(value: str | None) -> datetime | None:
    found = datetime.fromisoformat(value) if value else None
    return found.replace(tzinfo=UTC) if found and not found.tzinfo else found


def _joined(was, mine, new) -> list | None:
    """Two lists that each got something new. None when both changed the same entry."""
    if not (isinstance(mine, list) and isinstance(new, list)):
        return None
    was = was if isinstance(was, list) else []
    if any(x not in mine and x not in new for x in was):
        return None
    left = [x for x in mine if x in new or x not in was]
    return [*left, *(x for x in new if x not in was and x not in mine)]
