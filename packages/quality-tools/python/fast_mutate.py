"""mutator, with every mutant run by an engine that stays warm between mutants.

mutator starts a fresh test run per mutant in a symlink overlay: a few seconds
of Vitest start-up per TypeScript mutant, and for Rust an overlay whose paths
are new to cargo, so the workspace builds again. Here the choice of sites, the
snapshot and the table stay mutator's; only the running changes.

- TypeScript: Vitest processes that keep their module graph. A mutant is
  served from memory in place of the file, and only the test files that reach
  the file through their imports run, nearest first, stopping at the first
  failure.
- Rust: one copy of the tree per worker, each with its own target directory
  that outlives the run, so a mutant costs an incremental build of one crate.

    python -m fast_mutate [--lines-of <json>] <mutator options and paths>

`--lines-of` names a JSON object of file to line list: each file is mutated on
its own lines only, as `--lines` does for every file at once.
"""

import json
import sys
from pathlib import Path

import mutator.cli as cli
import mutator.engine as engine

from cargo_engine import CargoPool
from vitest_engine import VitestPool

POOLS = {"typescript": VitestPool, "rust": CargoPool}
_open: dict = {}


def _pool(language: str, root: Path):
    factory = POOLS.get(language)
    if factory is None:
        return None
    if language not in _open:
        _open[language] = factory(root)
    return _open[language]


def _apply_selected(
    path,
    root,
    original,
    selected,
    runner,
    language,
    test_command,
    timeout_factor,
    file_key,
    baselines,
    outcomes,
    max_workers,
):
    pool = _pool(language, root) if selected else None
    if pool is None:
        return ORIGINAL_APPLY(
            path,
            root,
            original,
            selected,
            runner,
            language,
            test_command,
            timeout_factor,
            file_key,
            baselines,
            outcomes,
            max_workers,
        )
    plan = pool.plan(path, original)
    if not plan.passed:
        return engine._baseline_failure(file_key, pool.describe(path), plan.output)
    timeout = max(pool.minimum_timeout, plan.seconds * timeout_factor)
    pool.run_all(path, original, selected, plan, timeout, outcomes, max_workers)
    return None


def _lines_of(argv: list[str]) -> tuple[dict[str, set[int]], list[str]]:
    if "--lines-of" not in argv:
        return {}, argv
    at = argv.index("--lines-of")
    table = json.loads(Path(argv[at + 1]).read_text(encoding="utf-8"))
    by_file = {str(Path(file).resolve()): set(lines) for file, lines in table.items()}
    return by_file, argv[:at] + argv[at + 2 :]


def _per_file_lines(by_file: dict[str, set[int]]):
    def mutate_file(path, root, **options):
        own = by_file.get(str(Path(path).resolve()))
        if own is not None:
            options["lines"] = own
        return ORIGINAL_MUTATE_FILE(path, root, **options)

    return mutate_file


ORIGINAL_APPLY = engine._apply_selected
ORIGINAL_MUTATE_FILE = cli.mutate_file


def main() -> None:
    by_file, argv = _lines_of(sys.argv[1:])
    engine._apply_selected = _apply_selected
    cli.mutate_file = _per_file_lines(by_file)
    try:
        code = cli.run(argv)
    finally:
        for pool in _open.values():
            pool.close()
    sys.exit(code)


if __name__ == "__main__":
    main()
