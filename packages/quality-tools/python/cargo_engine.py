"""Rust mutants, run in a copy of the tree per worker whose target directory outlives the run.

A worker's copy is refreshed from the working tree at the start of each run,
and a file it copies is given the time of the copy, never the original's: an
older time could make cargo trust an artifact built from a mutant.
"""

import json
import os
import shutil
import signal
import subprocess
import time
import tomllib
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

from mutator.workers import worker_count

from mutant_pool import Batch, Plan, Source, mutated_text, run_sites

RUST_WORKERS = max(1, (os.cpu_count() or 2) // 2)
BUILD_ENV = {
    "CARGO_INCREMENTAL": "1",
    "CARGO_PROFILE_DEV_DEBUG": "0",
    "CARGO_PROFILE_TEST_DEBUG": "0",
    "CARGO_TERM_COLOR": "never",
}


@dataclass(frozen=True)
class Crate:
    name: str
    workspace: Path
    targets: tuple[str, ...]


def _manifest(directory: Path) -> dict:
    path = directory / "Cargo.toml"
    return tomllib.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def crate_of(root: Path, path: Path) -> Crate:
    """The package a Rust file builds in, the workspace cargo runs from, and the targets that hold its unit tests."""

    directory = path.parent
    while "package" not in _manifest(directory):
        if directory == root:
            raise ValueError(f"no Cargo.toml with a [package] above {path}")
        directory = directory.parent
    package = directory
    while "workspace" not in _manifest(directory) and directory != root:
        directory = directory.parent
    workspace = directory if "workspace" in _manifest(directory) else package
    targets = ("--lib",) if (package / "src" / "lib.rs").is_file() else ("--bins",)
    return Crate(_manifest(package)["package"]["name"], workspace, targets)


def _tracked(root: Path) -> list[str]:
    listed = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=root,
        check=True,
        capture_output=True,
    ).stdout
    return [name for name in listed.decode("utf-8").split("\0") if name]


@dataclass
class Finished:
    code: int
    timed_out: bool
    seconds: float
    output: str


def _run(command: list[str], cwd: Path, env: dict, timeout: float | None) -> Finished:
    started = time.monotonic()
    process = subprocess.Popen(
        command, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True
    )
    try:
        output, _ = process.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.communicate()
        return Finished(-9, True, time.monotonic() - started, "")
    return Finished(process.returncode, False, time.monotonic() - started, output.decode("utf-8", "replace"))


class CargoWorker:
    """One private tree and target directory, kept across runs under target/mutation/rust."""

    def __init__(self, root: Path, index: int):
        self.root = root
        self.home = root / "target" / "mutation" / "rust" / f"worker-{index}"
        self.tree = self.home / "tree"
        self.target = self.home / "target"
        self.synced = False
        self.built: set[Crate] = set()

    def _sync(self) -> None:
        if self.synced:
            return
        manifest_path = self.home / "copied.json"
        copied = json.loads(manifest_path.read_text()) if manifest_path.is_file() else {}
        for name in _tracked(self.root):
            source = self.root / name
            if not source.is_file():
                continue
            stat = source.stat()
            stamp = [stat.st_size, stat.st_mtime_ns]
            if copied.get(name) == stamp and (self.tree / name).is_file():
                continue
            (self.tree / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, self.tree / name)
            copied[name] = stamp
        manifest_path.write_text(json.dumps(copied))
        self.synced = True

    def seed(self, donor: "CargoWorker") -> None:
        """Starts an empty target directory from another worker's, so the crates.io dependencies are not built again."""

        if self.target.exists() or not donor.target.exists():
            return
        self.home.mkdir(parents=True, exist_ok=True)
        subprocess.run(["cp", "-a", str(donor.target), str(self.target)], check=True)

    def _cargo(self, crate: Crate, extra: list[str], timeout: float | None) -> Finished:
        command = ["cargo", "test", "-p", crate.name, *crate.targets, *extra]
        env = {**os.environ, **BUILD_ENV, "CARGO_TARGET_DIR": str(self.target)}
        workspace = self.tree / crate.workspace.relative_to(self.root)
        return _run(command, workspace, env, timeout)

    def ready(self, crate: Crate) -> Finished | None:
        """Builds the crate's tests once per run; the failure when they do not build or do not pass."""

        self._sync()
        if crate in self.built:
            return None
        finished = self._cargo(crate, ["-q"], None)
        if finished.code != 0:
            return finished
        self.built.add(crate)
        return None

    def run(self, crate: Crate, relative: Path, text: str, timeout: float | None) -> Finished:
        file = self.tree / relative
        original = file.read_bytes()
        file.write_text(text, encoding="utf-8")
        try:
            return self._cargo(crate, ["-q"], timeout)
        finally:
            file.write_bytes(original)


class CargoPool:
    minimum_timeout = 60.0

    def __init__(self, root: Path):
        self.root = root
        self.workers: list[CargoWorker] = []

    def _worker(self, index: int) -> CargoWorker:
        while len(self.workers) <= index:
            self.workers.append(CargoWorker(self.root, len(self.workers)))
        return self.workers[index]

    def describe(self, path: Path) -> str:
        crate = crate_of(self.root, path)
        return f"cargo test -p {crate.name} {' '.join(crate.targets)} in {crate.workspace.relative_to(self.root)}"

    def plan(self, source: Source) -> Plan:
        crate = crate_of(self.root, source.path)
        first = self._worker(0)
        failure = first.ready(crate)
        if failure is not None:
            return Plan(False, 0.0, "\n".join(failure.output.splitlines()[-20:]))
        relative = source.path.relative_to(self.root)
        warm = first.run(crate, relative, source.original.decode("utf-8"), None)
        if warm.code != 0:
            return Plan(False, 0.0, "\n".join(warm.output.splitlines()[-20:]))
        return Plan(True, warm.seconds)

    def run_all(self, batch: Batch, outcomes: dict[str, str]) -> None:
        crate = crate_of(self.root, batch.source.path)
        relative = batch.source.path.relative_to(self.root)
        count = min(worker_count(len(batch.sites), batch.max_workers), RUST_WORKERS)
        workers = [self._worker(index) for index in range(count)]

        def warm(worker: CargoWorker) -> bool:
            worker.seed(workers[0])
            return worker.ready(crate) is None

        with ThreadPoolExecutor(max_workers=max(1, count - 1)) as pool:
            warmed = list(pool.map(warm, workers[1:]))
        usable = [workers[0], *(worker for worker, ok in zip(workers[1:], warmed) if ok)]

        def attempt(worker: CargoWorker, site) -> str:
            text = mutated_text(batch.source.original, site)
            if text is None:
                return "survived"
            finished = worker.run(crate, relative, text, batch.timeout)
            return "killed" if finished.timed_out or finished.code != 0 else "survived"

        run_sites(usable, batch.sites, attempt, outcomes)

    def close(self) -> None:
        return None
