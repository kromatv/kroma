"""What the warm engines share: a baseline plan, a batch of sites, the mutated text of a site, and a queue of sites over engines."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from queue import Empty, Queue
from threading import Lock

from mutator.sites import apply_site


@dataclass
class Plan:
    passed: bool
    seconds: float
    output: str = ""
    tests: list[str] = field(default_factory=list)


@dataclass
class Source:
    path: Path
    original: bytes


@dataclass
class Batch:
    source: Source
    sites: list
    plan: Plan
    timeout: float
    max_workers: int | None


def mutated_text(original: bytes, site) -> str | None:
    """The file with one site mutated, or None when the site's bytes are no longer where mutator found them."""

    if original[site.start : site.end].decode("utf-8") != site.original:
        return None
    return apply_site(original.decode("utf-8"), site.start, site.end, site.mutant)


def _drain(engine, pending: Queue, attempt, outcomes: dict[str, str], lock: Lock) -> None:
    while True:
        try:
            site = pending.get_nowait()
        except Empty:
            return
        status = attempt(engine, site)
        with lock:
            outcomes[site.mutation_id] = status


def run_sites(engines: list, sites: list, attempt, outcomes: dict[str, str]) -> None:
    """Runs `attempt(engine, site)` for every site, each engine taking the next site as it frees up."""

    pending: Queue = Queue()
    for site in sites:
        pending.put(site)
    lock = Lock()
    with ThreadPoolExecutor(max_workers=len(engines)) as pool:
        futures = [pool.submit(_drain, engine, pending, attempt, outcomes, lock) for engine in engines]
        for future in futures:
            future.result()
