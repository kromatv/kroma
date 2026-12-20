"""TypeScript mutants, run by Vitest processes that stay warm (src/mutation/vitest-engine.ts)."""

import json
import os
import select
import signal
import subprocess
import time
from pathlib import Path

from mutator.workers import worker_count

from mutant_pool import Batch, Plan, Source, mutated_text, run_sites

ENGINE = Path(__file__).resolve().parent.parent / "src" / "mutation" / "vitest-engine.ts"
BOOT = (
    "const [url, root, workers, responses] = process.argv.slice(1);"
    "const { createWriteStream } = await import('node:fs');"
    "const engine = await import(url);"
    "const output = createWriteStream('', { fd: Number(responses) });"
    "await engine.serve({ root, workers: Number(workers), input: process.stdin, output });"
)


class VitestProcess:
    """One Vitest that answers one request at a time, started again after it is killed."""

    def __init__(self, root: Path, workers: int, log: Path):
        self.root = root
        self.workers = workers
        self.log = log
        self.process = None
        self.responses = -1
        self.buffer = b""

    def _start(self) -> None:
        read, write = os.pipe()
        self.log.parent.mkdir(parents=True, exist_ok=True)
        with self.log.open("ab") as log:
            self.process = subprocess.Popen(
                ["node", "--input-type=module", "-e", BOOT, ENGINE.as_uri(), str(self.root), str(self.workers), str(write)],
                cwd=self.root,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=log,
                pass_fds=(write,),
                start_new_session=True,
            )
        os.close(write)
        self.responses = read
        self.buffer = b""

    def _line(self, timeout: float | None) -> bytes | None:
        deadline = None if timeout is None else time.monotonic() + timeout
        while b"\n" not in self.buffer:
            remaining = None if deadline is None else max(0.0, deadline - time.monotonic())
            ready, _, _ = select.select([self.responses], [], [], remaining)
            chunk = os.read(self.responses, 1 << 16) if ready else b""
            if not chunk:
                return None
            self.buffer += chunk
        line, _, self.buffer = self.buffer.partition(b"\n")
        return line

    def ask(self, request: dict, timeout: float | None) -> dict | None:
        """The engine's answer, or None when it did not answer in time and was killed."""

        if self.process is None or self.process.poll() is not None:
            self._start()
        self.process.stdin.write((json.dumps(request) + "\n").encode("utf-8"))
        self.process.stdin.flush()
        line = self._line(timeout)
        if line is None:
            self.kill()
            return None
        return json.loads(line)

    def kill(self) -> None:
        if self.process is not None and self.process.poll() is None:
            os.killpg(self.process.pid, signal.SIGKILL)
            self.process.wait()
        if self.responses >= 0:
            os.close(self.responses)
        self.process = None
        self.responses = -1

    def close(self) -> None:
        if self.process is not None and self.process.poll() is None:
            self.process.stdin.close()
            try:
                self.process.wait(timeout=30)
            except subprocess.TimeoutExpired:
                pass
        self.kill()


class VitestPool:
    """The first engine picks a file's tests and may use every core; it never runs a mutant, so a mutant that hangs
    never costs it the packages it has already run. The others run the mutants, one test file at a time."""

    minimum_timeout = 10.0

    def __init__(self, root: Path):
        self.root = root
        self.engines: list[VitestProcess] = []

    def _engine(self, index: int) -> VitestProcess:
        while len(self.engines) <= index:
            workers = (os.cpu_count() or 1) if not self.engines else 1
            log = self.root / "target" / "mutation" / "logs" / f"vitest-{len(self.engines)}.log"
            self.engines.append(VitestProcess(self.root, workers, log))
        return self.engines[index]

    def describe(self, path: Path) -> str:
        return f"the Vitest tests that import {path}"

    def plan(self, source: Source) -> Plan:
        answer = self._engine(0).ask({"op": "select", "file": str(source.path)}, None)
        if answer is None:
            return Plan(False, 0.0, "the Vitest engine stopped while it ran the package's tests")
        return Plan(answer["passed"], answer["seconds"], answer["output"], answer["tests"])

    def run_all(self, batch: Batch, outcomes: dict[str, str]) -> None:
        if not batch.plan.tests:
            outcomes.update({site.mutation_id: "survived" for site in batch.sites})
            return
        count = worker_count(len(batch.sites), batch.max_workers)
        engines = [self._engine(index) for index in range(1, count + 1)]
        tests = batch.plan.tests
        file = str(batch.source.path)

        def attempt(engine: VitestProcess, site) -> str:
            text = mutated_text(batch.source.original, site)
            if text is None:
                return "survived"
            answer = engine.ask({"op": "run", "file": file, "text": text, "tests": tests}, batch.timeout)
            return "killed" if answer is None or answer["failed"] else "survived"

        run_sites(engines, batch.sites, attempt, outcomes)

    def close(self) -> None:
        for engine in self.engines:
            engine.close()
