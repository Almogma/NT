"""Reserve a small part of each existing quick-check budget for overdue stock pages."""

from collections import Counter
from collections.abc import Callable, Mapping
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from ntintel.dataset import Watch

if TYPE_CHECKING:
    from ntintel.cloud import SourceState

OVERDUE = timedelta(minutes=15)


def rotate(
    queue: list[str],
    watches: Mapping[str, Watch],
    sources: Mapping[str, "SourceState"],
    now: datetime,
    budget: int,
    shared: Callable[[Watch], bool],
) -> list[str]:
    """Keep room for urgent offers while rescuing one delayed page per store.

    Some shops have more top-ranked pages than their per-host budget, so sorting
    solely by rank can leave the next batch waiting through every short pass.
    """
    first = datetime.min.replace(tzinfo=UTC)
    selected = []
    hosts = set()
    taken = Counter()
    for name in sorted(queue, key=lambda n: sources[n].last_attempt_at or first):
        source, watch = sources[name], watches[name]
        if source.last_attempt_at and now - source.last_attempt_at <= OVERDUE:
            break
        if not watch.offer or not watch.status_reliable:
            continue
        pool = shared(watch)
        # A refusal by Shopify speaks of the machine and not of the page, so it costs no turn. The
        # caller has already left out the shops that asked for a pause.
        if not (pool and source.last_status == 429):
            if source.failures or source.last_error:
                continue
            if source.next_run_at and source.next_run_at > now:
                continue
        if watch.url.host in hosts or taken[pool] >= budget // 4:
            continue
        hosts.add(watch.url.host)
        taken[pool] += 1
        selected.append(name)
    return selected + [name for name in queue if name not in selected]
