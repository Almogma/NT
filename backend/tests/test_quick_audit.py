from datetime import UTC, datetime, timedelta

import pytest

from ntintel.cloud import SourceState, State
from ntintel.quick_audit import audit

NOW = datetime(2026, 12, 28, 16, tzinfo=UTC)


def test_age_boundaries_and_failed_latest_attempt():
    sources = {
        str(age): SourceState(last_checked_at=NOW - timedelta(seconds=age))
        for age in (-1, 300, 301, 900, 901)
    }
    sources["failed"] = SourceState(last_checked_at=NOW, failures=1)
    sources["waiting"] = SourceState()
    state = State(sources=sources, quick=[*sources, "missing", "300"])
    result = audit(state, NOW)
    assert result["total"] == 8
    assert result["counts"] == {
        "future": 1,
        "within_5m": 1,
        "over_5_to_15m": 2,
        "over_15m": 1,
        "failed": 1,
        "waiting": 1,
        "missing": 1,
    }


def test_empty_queue_and_ambiguous_time():
    assert audit(State(), NOW)["total"] == 0
    with pytest.raises(ValueError):
        audit(State(), NOW.replace(tzinfo=None))
