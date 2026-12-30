"""Optional priority within the public monitor's existing short-pass queue."""

from collections.abc import Callable, Mapping
from datetime import datetime, timedelta
from itertools import pairwise
from typing import TYPE_CHECKING

from ntintel.connectors import OPEN
from ntintel.dataset import Watch

if TYPE_CHECKING:
    from ntintel.cloud import History, SourceState


OFF = "off"


def prioritize(
    queue: list[str],
    watches: dict[str, Watch],
    sources: dict[str, "SourceState"],
    history: list["History"],
    now: datetime,
    preference: str,
    interval: int,
    rank: Mapping[str, int],
    shares_a_limit: Callable[[Watch], bool],
    lead: Callable[[Watch], timedelta] = lambda _: timedelta(),
) -> list[str]:
    """Give preferred pages a bounded head start. An older page still gets its turn.

    `rank` is what the review awaits most, boxes and cases before decks. It stays first, because a
    shop has only a few turns in a pass and its decks must not take them from its boxes.
    The caller retains its own due checks, URL deduplication, host and platform limits.
    In particular no preference can add a page to the short-pass queue.
    `lead` is the head start in the hours when the shop usually puts goods up, or a delay in others.
    """
    preferred = {part.strip() for part in preference.split(",") if part.strip()}
    if not preferred or preferred == {OFF}:
        return queue

    # A sibling watch on the same page must not cause an early retry. Respect a
    # rate-limited store's cooldown across all of its pages. Shopify's shops are left to the
    # caller: a refusal there speaks of the machine and not of the shop, and it ends their part
    # of the pass, so waiting longer for each shop would only miss the machines that are let in.
    cooling_pages, cooling_hosts = set(), set()
    for name, watch in watches.items():
        source = sources[name]
        if shares_a_limit(watch) and source.last_status == 429:
            continue
        if source.next_run_at and source.next_run_at > now:
            if source.last_status == 429:
                cooling_hosts.add(watch.url.host)
            if source.failures or source.last_error:
                cooling_pages.add(watch.url)

    points = {(h.supplier, h.product, h.unit): h.points for h in history}

    def priority(name: str) -> tuple[int, float]:
        watch, source = watches[name], sources[name]
        ref = watch.offer
        if not source.last_attempt_at:
            return rank[name], float("-inf")
        waited = (now - source.last_attempt_at + lead(watch)).total_seconds()
        # A preferred listing gets one interval, a sold-out one gets two.
        # A recent reopening adds one more, including short-lived restocks.
        boost = 0
        if (
            ref
            and watch.status_reliable
            and not source.failures
            and ("auto" in preferred or ref.supplier in preferred)
        ):
            boost = 1
            readings = points.get((ref.supplier, ref.product, ref.unit), [])
            if readings and readings[-1].state == "sold_out":
                boost += 1
            if any(
                before.state == "sold_out"
                and after.state in OPEN
                and now - timedelta(days=7) <= after.at <= now
                for before, after in pairwise(readings)
            ):
                boost += 1
        return rank[name], -waited - boost * interval * 60

    # Stable sorting retains the existing priority order on ties.
    return sorted(
        (
            name
            for name in queue
            if watches[name].url not in cooling_pages
            and watches[name].url.host not in cooling_hosts
        ),
        key=priority,
    )
