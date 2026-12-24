# The quality report and the merge gate

Three measurements the lint and the Sonar gate do not make: how risky each
function is to change, which functions are the same function twice, and
whether the tests would notice a bug.

They are read in two ways. The weekly report measures the whole tree and
passes whatever it finds. The merge gate judges one pull request, and fails
on what that pull request added or made worse.

The measuring is done by Robert C. Martin's
[crapper](https://github.com/unclebob/crapper),
[dryer](https://github.com/unclebob/dryer) and
[mutator](https://github.com/unclebob/mutator), three Python tools pinned by
commit. `packages/quality-tools` installs them, hands them the right files and
turns what they write into a summary.

```
bun run quality:setup                    clone the tools at their pins, one venv, into target/quality-tools
bun run quality:crap [path ...]          CRAP per function, from the coverage already on disk
bun run quality:dry [path ...]           structural duplicates between functions
bun run quality:report [path ...]        both, and .metrics/summary.md
bun run quality:mutate <path ...>        mutation testing of every source file under the paths
bun run quality:mutate --changed         mutation testing of the lines this branch changed
bun run quality:gates [--base <ref>]     the merge gate on this branch, against origin/main
```

A path narrows a run to a directory or a file: `bun run quality:report
packages/core`. Without one the run covers every tracked source file.

`quality:setup` needs Python 3.11 or newer and finds it by itself: it tries
`python3`, then `python3.13`, `python3.12`, `python3.11` and `python3.14`, and
names what it found when none is new enough. Everything it installs is under
`target/`, which git ignores.

## What each number means

### CRAP

```
CRAP = complexity² × (1 − coverage)³ + complexity
```

Complexity is the cyclomatic complexity of one function. Coverage is the share
of that function the tests exercise: its branches when the coverage report
records branches inside it, its lines otherwise. A function that is fully
covered scores its complexity. A function no test reaches scores its
complexity squared, plus its complexity.

The summary counts the functions at 10 or more and at 30 or more. crapper's
own reading is that a score up to 5 is low risk, 5 to 30 is worth a look, and
from 30 up the function is both complex and under-tested. Five decisions and
no test is exactly 30. The fix for a high score is a test or a split,
whichever the function is missing.

crapper counts `??` and `?.` as decisions in TypeScript, so its complexity
reads higher than the lint rule's on the same function.

The summary has two lists per language: the worst functions, which on a tree
this size are large functions no test reaches, and the worst functions a test
does reach, which is the shorter list to act on.

### Duplication

dryer strips each function down to its structure. Calls, operators and the
shape of the tree stay. Local names, field names and literals go. The score of
a pair is the share of structural fingerprints the two functions have in
common: 1.0 means the same structure, and the report keeps every pair at 0.8
or above with at least four lines.

An example or a template in `packages/cli` is compared with itself only.
`kroma create` copies it out of the repository, so it has to stand alone and
there is nowhere to share its code from.

Choosing the pairs to score is `packages/quality-tools/python/fast_dry.py`'s
job, because scoring all of them takes ten minutes or more. Two functions can
only reach 0.8 when they share one of their rarest fingerprints, so it scores
those pairs alone, in a few seconds, and finds every pair dryer would.

A pair is a candidate to read, not a verdict. Two small wrappers of the same
shape score 1.0 without being worth folding. The summary therefore leads with
the pairs that would remove the most lines, and with clusters: the groups of
functions joined by any chain of pairs.

Pairs are split in two. `production` pairs have production code on both sides.
`test` pairs have test code on either side: test support, demos, stories, and
any Rust item under `#[cfg(test)]`.

### Mutation score

mutator changes one operator or constant at a time (`<` into `<=`, `&&` into
`||`, `true` into `false`) and runs the tests. A mutant the tests fail on is
killed. A mutant they still pass on survived, and each survivor is a bug the
tests would not have caught. The score is killed over killed plus survived. A
site on a line the coverage report does not hit is not run.

`bun run quality:mutate packages/core` mutates every source file under the
paths it is given. `bun run quality:mutate --changed` mutates only the lines
the branch adds or rewrites against `origin/main` (`--base <ref>` names
another), every line of a file it adds, and exits 1 when one of those mutants
survives. Anything after the paths, or after `--changed`, goes to mutator as it
is: `--mutate-all` reruns mutants an earlier run already killed,
`--max-workers 2` limits the parallel runs, `--lines 12,13` narrows to a few
lines.

mutator chooses the sites and keeps the snapshot. Running each mutant is
`packages/quality-tools/python/fast_mutate.py`'s job, because a fresh test run
per mutant spends most of its time starting up:

- **TypeScript.** One Vitest per worker stays up for the whole run
  (`src/mutation/vitest-engine.ts`, Node 22.18 or newer). A mutant is served
  from memory in place of its file, so nothing is written to disk, and only
  the test files that reach that file through their imports run, nearest
  first, stopping at the first failure. The first engine finds them by running
  the file's package's tests once and reading Vite's module graph, so a test in
  another package that the engine has already loaded counts too. That run also
  times each test file, which serves as every file's baseline, and the first
  engine never runs a mutant, so a mutant that hangs never makes it run a
  package again. A mutant costs a fraction of a second where a fresh
  `vitest run` cost several.
- **Rust.** Each worker keeps a copy of the tree and a target directory under
  `target/mutation/rust/`, from one run to the next. A mutant is written into
  the copy and costs an incremental build of its crate and its unit tests
  (`cargo test -p <crate> --lib`, or `--bins` for a binary). The first run of a
  crate builds it once per worker; later runs start warm. Every run first puts
  the copy back to what the working tree holds, so a mutant left there by a run
  that was killed does no harm. Half the cores run Rust mutants, since each
  build already uses more than one.

A test file that fails when its package's tests first run, and again when it
runs on its own, is left out of every file's tests, so one broken or slow test
does not stop a whole package. A file whose remaining tests fail at baseline
is not mutated, and the run says which test failed. A package's run that ends
with an unhandled error times none of its tests, so each of its files runs its
own baseline first.

## What a run writes

Everything goes to `.metrics/`, which git ignores.

| File | What it is |
| --- | --- |
| `summary.md` | The report: counts, worst functions, largest duplicates. Written by `quality:report` |
| `gates.md` | The merge gate's verdict. Written by `quality:gates` |
| `crap-typescript.txt`, `crap-rust.txt` | crapper's full table, worst first |
| `crap-typescript.edn`, `crap-rust.edn` | The same as data |
| `dry-production.tsv`, `dry-test.tsv` | Every pair: score, language, left span, right span |
| `dry.edn` | dryer's own snapshot, before the split |
| `mutate/` | mutator's snapshot per namespace. A later run reads it and reruns only survivors and changed functions |

`quality:report` runs both halves whatever the other gives. When one fails the
summary says why under its heading, the other half is still written, and the
command exits 1 so a broken report is not mistaken for a clean one.

## Coverage

Nothing here runs a test. The CRAP score and the mutation run read the lcov
reports already on disk:

- `coverage/lcov.info`, written by `bun run test:coverage`;
- `server/lcov.info`, written by `bun run ci rust test`;
- any other report named with `--lcov <file>`, as often as needed.

They are folded into one file, `target/coverage/quality/lcov.info`, that keeps
the best hit count of each line and branch. This is not a convenience. crapper
keeps the last record it meets for a file, and a concatenated Rust report
names a file once per workspace that compiled it, so an unmerged report scores
some files on whichever run happened to come last.

`bun run ci rust test` rewrites `server/lcov.info` on every run. Measure every
workspace in one run, or copy the file aside between two `--only` runs and
pass the copies with `--lcov`.

The `audit` tests run the kit through the React Compiler, which adds branches
no line of the source holds. What it compiles is left out of the report, or a
component tested in full would read as half tested.

A report made on another machine works as it is, since a record is matched to
a source file from the repository root down. The `coverage-rust-<n>` artifacts
of a CI run that built Rust are reports of this kind, one per Rust job, kept for
a day.

A language no report covers is scored on complexity alone, and the summary
says so in place of printing a CRAP that is only complexity squared.

## The weekly run

`.github/workflows/quality.yml` runs on Monday morning and on demand. It runs
the TypeScript tests under coverage, then `quality:report`, prints the summary
on the run page and uploads `.metrics/` as the `quality-report` artifact, kept
30 days. It is triggered by no pull request. A failing test does not stop it,
since the CI gate reports those; a tool that crashes does, with whatever was
written still uploaded.

## The merge gate

`bun run quality:gates` judges the source files the branch adds, modifies or
moves against the commit it left `origin/main` at, uncommitted work included.
`--base <ref>` names another base. The `Quality gate` job of `ci.yml` runs it
on every pull request, on the coverage the test jobs of that run produced, and
prints the verdict on the run page. Locally it reads the coverage already on
disk, as the report does.

A function is judged when the change adds or rewrites a line inside it.

| Limit | Value | Languages |
| --- | --- | --- |
| CRAP | below 10 | TypeScript, Rust |
| Cyclomatic complexity | 8 | Rust |
| Lines per function | 30, blank lines and comments not counted | Rust |
| Parameters | 3, `self` not counted | Rust |
| Nesting depth | 3 | Rust |
| Lines per file | 300, tests, blank lines and comments not counted | Rust |
| Duplication | no production pair at 0.8 or above | TypeScript, Rust |

The size limits are one table for both languages, the one
[`CONVENTIONS.md`](../CONVENTIONS.md#code-limits-are-lint-errors) sets. For
TypeScript the lint already holds them, so the gate adds only CRAP and
duplication there. Rust has no lint for them, and the gate is where they are
held. A test reads `.oxlintrc.json` and fails when the gate's numbers and the
lint's differ, so the two languages cannot drift apart.

A Rust `?` is not a decision for the complexity limit: a function that only
hands errors up is straight-line code. crapper counts each one, so the CRAP
score still includes them.

The gate fails on what a change is answerable for:

- a function the base did not hold, over a limit;
- an older function the change makes worse: longer, more complex, more
  parameters, deeper;
- a Rust file the change takes past 300 lines, or makes longer when it was
  already past;
- a duplicate pair where one side is code the change adds.

An older function that was over a limit and is no worse is listed under
"Touched, and still over a limit from before", and does not fail. The tree
holds too much of it to clear in the pull request that happens to pass by,
and the weekly report is where that backlog is read.

Three things to know when a verdict looks wrong:

- **"The same function" is a name.** A function is matched to the base by its
  name inside the same file. Rename a long function and it is a new function,
  over the limit. A file the branch moves stays the same file: git's rename
  detection (half the lines unchanged) pairs it with the path it had, only the
  lines the move rewrote are judged, and they are judged against that path's
  base. A move that rewrites more than half of a file reads as a new file.
- **CRAP has no base.** The base version is not run under coverage, so an
  older function's CRAP counts as worse when its complexity rose. Falling
  coverage on new lines is Sonar's to catch.
- **No coverage, no CRAP.** A kind of file nothing measures is named in the
  verdict and judged on its sizes alone: no source file of the same area and
  extension has a coverage record. `clients/desktop/src-tauri` is always in
  that state, and so is every `.tsx`, which the coverage run leaves out as
  Sonar does.
- **A new file reads 0% until a coverage run has seen it.** A file with
  measured siblings and no record of its own is scored at 0%, since no test
  loaded it. Locally that is also a file written after the last
  `bun run test:coverage`: run it again before trusting a CRAP finding on new
  code. At 0% a function fails from complexity 3 up.

Test files, test support, stories and demos are not judged, nor is any Rust
item under `#[cfg(test)]`.

To fix a CRAP finding, test the function or split it. To fix a size finding,
extract a named function. To fix a duplicate, extract the shared code.

The job is not part of `required`. A red `Quality gate` is a finding to read
before the merge, and it joins `needs` and `LANE_OF` of the `required` job
when it should block.

## The pins

`packages/quality-tools/pins.txt` holds one line per tool, `name url commit`.
`requirements.txt` beside it holds their Python dependencies at exact
versions. `python/functions.py` is the one Python file of this repository's
own: crapper's snapshot names a function without its file or its lines, so
the gate asks crapper for them as a library, and counts a Rust function's
parameters and nesting with the parser crapper already loads. It imports
crapper's modules, so read it again when crapper's pin moves. `quality:setup` checks out exactly those commits, and every other
command refuses to run when either file changed since the last setup.

To move a pin:

1. Put the new commit in `pins.txt`. `git ls-remote
   https://github.com/unclebob/crapper HEAD` prints the current one.
2. Run `bun run quality:setup`.
3. If the tool's `pyproject.toml` asks for something new, install it and copy
   the versions from `target/quality-tools/venv/bin/pip freeze` into
   `requirements.txt`.
4. Run `bun run quality:report packages/core` before and after, and say in the
   pull request what moved. A new commit can count complexity differently, and
   the numbers then change with no change to the code.

mutator takes its function names from crapper, so the two move together.

## What the report cannot see

- **Files git does not track.** The tools walk the disk when handed a
  directory and would score generated output such as `apps/www/src/paraglide/`.
  They are only ever handed the tracked source list, minus tests, benchmarks,
  fixtures, declarations and generated files. A new kind of generated file
  that is committed has to be excluded in `src/sources.ts`.
- **Rust in the weekly run.** The workflow measures no Rust coverage, so its
  Rust section is complexity only. For Rust CRAP, run `bun run ci rust test`
  and then `bun run quality:report` on a machine with room for the build, or
  pass the Rust report of a CI run with `--lcov`.
- **`clients/desktop/src-tauri`.** No coverage run includes it, so every
  function there reads 0% when Rust is measured. The summary lists it, and any
  other area in that state, under "Read as 0% because nothing measures them".
- **`packages/lint-rules`.** Its tests run under `node --test`, not vitest, so
  it reads 0% unless its own report is passed with `--lcov`.
- **A second report for the same TypeScript file.** crapper reads
  `coverage/lcov.info` by itself as well, after the merged file. For a file
  that report holds, a better count from another report passed with `--lcov`
  is not the one it keeps.
- **Where a function lives.** crapper names a function by namespace and name,
  not by path, and a TypeScript namespace is the path below `src/`. Two files
  with the same path below `src/` in two packages share a namespace.
- **Test code inside a Rust file.** dryer skips `mod tests` by itself. Other
  `#[cfg(test)]` items are found from rustfmt's layout: the item ends at the
  first later line that is a lone `}` at its own indentation.
- **Slow mutants.** A mutant that runs past its timeout counts as killed, as
  mutator counts it. The timeout is a multiple of the warm baseline: ten times
  the TypeScript tests that reach the file, at least 10 seconds, and three
  times an incremental Rust build with its tests, at least 60.
- **Tests the engine has not loaded.** A TypeScript mutant runs the tests that
  import its file and that the engine has seen: its package's, and those of
  packages run earlier in the same run. A mutant that only a test elsewhere
  would catch is reported as a survivor. A Rust mutant runs its own crate's
  unit tests only.
- **History.** A renamed or moved function is a new entry. Nothing matches one
  run against the last.

The first analysis on a machine downloads the tree-sitter grammars it needs
into the user's cache directory.
