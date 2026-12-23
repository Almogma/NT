"""The monitoring process: `python -m ntintel.worker`, or `--once` for a single pass."""

import logging
import os
import signal
import sys
import threading

import httpx
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError

from ntintel.dataset import find_problems, read_dataset
from ntintel.fetch import Fetcher
from ntintel.monitor import run_due, sync_sources

PAUSE = 30  # seconds between looks at the schedule

log = logging.getLogger("ntintel.worker")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    data = read_dataset()
    if problems := find_problems(data):
        raise SystemExit("\n".join(problems))

    engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
    with engine.begin() as connection:
        sync_sources(connection, data)

    stop = threading.Event()
    for name in (signal.SIGTERM, signal.SIGINT):
        signal.signal(name, lambda *_: stop.set())

    hosts = {w.url.host for w in data.watch if w.allowed and w.url.host}
    log.info("watching %d pages on %d sites", sum(w.allowed for w in data.watch), len(hosts))
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        fetcher = Fetcher(client, hosts, sleep=stop.wait)
        while not stop.is_set():
            try:
                if checked := run_due(engine, fetcher, stop.is_set):
                    log.info("checked %d pages", checked)
            except OperationalError:
                log.warning("the database is not reachable, trying again")
            if "--once" in sys.argv:
                break
            stop.wait(PAUSE)


if __name__ == "__main__":
    main()
