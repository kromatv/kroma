# The pipeline

Every workflow step is a command of `packages/ci-tools`, run as
`bun run ci <command>`. A job is a list of those commands, so the same list
runs on a laptop, and the path tables, retention rules and version logic are
TypeScript with tests rather than YAML and shell.

```
bun run ci lanes [--json] [--lane rust]   which jobs a change can reach
bun run ci typecheck [--jobs N]           every workspace's typecheck, N at a time (the root `typecheck` script)
bun run ci test [--since origin/main]      the unit tests, or only those a change since that commit can affect
bun run ci test --shard 2/4 | --merge     vitest shards (blob + coverage), then one report
bun run ci rust clippy | test [--part P]  every cargo workspace; `test` runs under cargo llvm-cov
bun run ci lcov merge <out> <report or folder...>   one lcov from several, a file two reports carry counted once
bun run ci build <target> [--slice]       a fleet build, with its dist path as a step output
bun run ci version                        version, triplet, channel, build number, canary name
bun run ci canary publish [--rename] ...  files onto the rolling `canary` prerelease, with retention
bun run ci testflight changed | feed | crashes  whether an Apple app changed since its last upload; a TestFlight group fed; the crashes testers shared
bun run ci cache prune --prefix X         retire older Actions cache entries under a key prefix
bun run ci tools ffmpeg | tauri-deps      apt installs, from another mirror after a stall
bun run ci unstarted                      starts again the jobs of an ended run that never got a runner
bun run ci sonar prepare                  the tree as the scanner wants it
bun run ci advisories                     bun audit of bun.lock, as SARIF for code scanning
bun run ci snyk code [--publish]          Snyk Code, as SARIF; --publish adds the Snyk dashboard
```

## ci.yml: the gate

```
lanes ─┬─ checks (typecheck + lint, js; else format)    code
       ├─ test 1..n (unit tests, a report each)         code
       ├─ build (web, site, tizen, webos, tv-native)    fleet, off on a push to main
       ├─ android (Kotlin compile)                      android
       ├─ ios (phone app, simulator build)              ios, off on most pushes to main
       ├─ desktop (cargo check, Linux mpv path)         desktop
       ├─ sdk (the npm package, staged and smoked,
       │       the pages of kromatv/modules on it)      sdk, off on a push to main
       ├─ rust (server, module host, server clippy)     rust
       ├─ modules (kromatv/modules on this SDK)         modules
       ├─ sonar ◄── checks + test + rust (one lcov)     SONAR_TOKEN present
       └─ required ◄── lanes + every job above but sonar,
                       then the requirement index       spec
```

The one required check on `main` is **Required** (`bun run ci required`). A
job whose lane is off is skipped, and `required` passes a skip only then: a
docs-only pull request passes in a minute without building anything, and a
`lanes` that failed or was cancelled turns it red. That second half is why it
exists. GitHub reports a skipped required check as a pass, so when the
required checks were the jobs themselves, a failed `lanes` skipped all three
and the pull request could merge with nothing run. Adding a job means adding
it to `required`'s `needs` and to its `LANE_OF` map; branch protection stays
as it is. The `main` ruleset also requires **Branch name**, which is why that
check stays a job of its own. It accepts any name from a fork: that branch never
lands here, and its author cannot rename it without opening another pull
request.

The ruleset **branch names** refuses to create a branch under any other name. It
restricts creation on every branch but the allowed ones, because GitHub's own
rule for names needs an Enterprise plan. A new type goes in three places: that
ruleset, `.githooks/pre-push` and the `Branch name` job. `release/X.Y` is
allowed too, for [a hotfix](#hotfixes).

The org runs on GitHub's Team plan: 60 jobs at once across every workflow, 5
of them on macOS, and a merge to main starts Build & Release, Synology and
the CI run below together. Until 2026-12-30 it was the Free plan and its 20: on
the day before, 50 jobs were in line all afternoon and a pull request took 57
minutes to turn green, 11 of them work. With 60, the longest job sets the time,
so a job that runs for more than about six minutes is worth splitting. A job
still earns its own runner only when it runs long enough to gain from one. A Mac
costs more than its minutes: GitHub serves about one at a time, and a job that
waits for a Mac holds one of the 60 places until it gets one or is given up. So
both Mac builds of the TV installer share one job, and only what needs a Mac
asks for one. The five fleet builds share one job, a step each, since each built
in under a minute behind half a minute of `bun install`; every step runs when an
earlier one fails, so the log names each target that broke. The requirement
index is a step of `required`, and the Rust coverage is merged by the scan that
reads it.

`checks` also reads every shell script with shellcheck (`.shellcheckrc`) and
every workflow, with the scripts inside it, with actionlint
(`.github/actionlint.yaml`, which names what the release workflows are still
excused). `clients/synology/ffmpeg/check.sh` is left out: a change to it builds
ffmpeg again.

`lanes` lists the changed files through the GitHub API (pull request files, or
the push's compare) and matches them against `packages/ci-tools/src/lanes/lanes.ts`.
A change to `.github/workflows/ci.yml` opens every lane; so does a push with no
earlier green run, or a manual run. A change to the tools of `packages/ci-tools`
it runs opens them all but the app compiles (**android**, **ios**, **tvos**),
whose jobs call none of them. The folders only another workflow
runs (`release`, `testflight`, `notes` and the others `ELSEWHERE` names in
`lanes.ts`) open **code** and **js** alone.

`bun.lock` counts as changed only when it installs something else than before.
A workspace that starts to use another one, or a package that is installed
already, writes a line under its own name in the lock and nothing else: the
manifest beside it then says which jobs and which tests to run. That was 10 of
the 16 changes to the lock in 300 pull requests of December, each of which ran
every test and compiled every app.

A GitHub that answers 5xx or 429 is asked again, four times in all, and a change
that still cannot be listed opens every lane with a warning: one failed API call
costs a longer run, not a red one. Another workflow, or a script only a release
workflow calls, cannot change what CI checks: it is linted as code and builds
nothing (`synology.yml` reaches the synology lane).

On a push to main, `ci.yml` and `synology.yml` list everything since the commit
of their own last run that passed, not since the push's parent. Neither cancels
the run in progress there: GitHub keeps that run and the newest push waiting
behind it, and drops the pushes in between. A change whose run was dropped or
failed is therefore in the next run's list, whatever that next push touched.
Until 2026-12-22 a push cancelled the run before it and looked at its own files
alone, so a documentation merge cancelled the package of the code merged before
it, built nothing and passed. An old run started again compares with the last
one that passed before it, so it still builds its own commit.

A push to main turns **fleet** and **sdk** off (`forPush` in `lanes.ts`). The
pull request built them already, and the same push builds them again from
that commit elsewhere: Build & Release the TV clients and the SDK package,
Synology the web SPA, `site.yml` the site. A break still turns a run red.
**android** and **desktop** stay on: their jobs write the Gradle, ccache and
cargo caches the pull requests read, and only main writes a cache.

**ios** and **tvos** run on main only when `bun.lock` or `patches/` change, which
are what their ccache entries are named after. Build & Release archives both apps
from the same commit, and there are too few Macs for both: on the afternoon of 27
December 2026 a push to main asked for eight and GitHub gave one to four at a
time, so the archives and the pull requests waited for compiles that proved
nothing new. A new Xcode on the image starts an empty entry too: run `ci.yml` by
hand on main to fill it, since a manual run opens every lane.

Prose opens no lane, with three exceptions. `docs/spec/**` opens **spec**, which
runs `bun run spec:check`. The requirement index is generated and committed, so
a chapter edited without regenerating it is one way a prose change can be
wrong. The script imports nothing, so it runs as a step of `required`,
which installs nothing more for it.

The setup guides are the other: `docs/setup/**` and their translations in
`apps/www/content/docs/**` open **site**, because kroma.tv compiles them into
its `/docs` pages, and a guide that does not compile breaks the site build.
`site.yml` deploys on them for the same reason.

The release notes are the third: `releases/**` opens **synology**, and Build &
Release builds on it too. The server embeds `releases/<version>/` as its in-app
history, and `deploy.yml` reads the Release body at the candidate's sha, so a
note merged without a new candidate would ship the old one.

Every other lane excludes prose, including the markdown that lives inside a code
tree. A module's README used to open the rust lane, where the shard list is
computed from the cargo graph a file reaches: a README reaches none, the matrix
came out empty, and the job that aggregates the shards read that as a failure.
A docs change cannot build anything, so now it matches nothing either.

A unit test (`*.test.ts`, `*.test.tsx`, and the fixtures of `packages/ci-tools`
and `packages/cli`) opens **code** alone, which lints, types and runs it: no
build reads one. Until 2026-12-25 seven tests under `packages/ci-tools` and
`clients/tv-native/modules` sent a pull request of 755 files to the two Mac
jobs, which waited hours for a runner.

`bun run typecheck` is `ci typecheck`: every workspace's own script, one per
core at a time. `bun run --filter '*'` starts all thirty-seven at once, and
thirty-six native `tsc` processes on a four-core runner took the runner itself
down ("The runner has received a shutdown signal") twice in three runs.

**js** opens on a source, a stylesheet or a JSON file. Without it the same job
checks the formatting and leaves out the typecheck and the lint, which read
nothing the change touched: 110 of 300 pull requests in December had none.

Unit tests run in shards, each with coverage. `required` waits for the shards
themselves, so one that failed or never ran turns it red. The two jobs that read
the coverage, `SonarCloud` and `Quality gate`, each merge the blobs into one
`coverage/lcov.info` and one summary, in 12 to 30 seconds. Until 2026-12-30 a job
of its own merged them and `required` waited for that one: with 50 jobs in line
for 20 machines, it added 7 minutes to every pull request.

A push to main runs every test file, on eight machines. A pull request runs the
ones its change can affect, on one machine per 300 of them, eight at most: 600
to a machine took nine minutes and set the time of every second pull request.
Vitest shares files between machines by number and at random, so each machine met
a few files of every project and prepared the modules of all of them again, about
100 seconds of its time. `ShardByCost` gives each machine neighbours instead,
files of one project and one folder, and counts a file that mocks a module for
four to eight others, which is what it takes.

Until 2026-12-27 every run took four machines for twelve minutes each, a third of
the runner time of the whole repository, and most of it went to tests that load
nothing the change touched. `packages/ci-tools/src/affected/` picks them:

- A test is affected when it names a changed file, directly or through other
  files. Any string literal counts, so an import, a mock, a glob and a
  `new URL('./x', import.meta.url)` are all links. Both halves of a file split
  by platform answer to one import.
- A catalog of the core is linked by message: `t('player.resume')` links a file
  to `player.json`. The core globs every catalog, so its import would link them
  all to everything.
- A test that touches the file system and works out the paths by itself always
  runs, about 310 of 3,860. No literal says what it reads.
- Data, like the messages a generator reads, counts as a change to its whole
  workspace. Rust, SQL and prose do not.
- The install, the vitest config, any plugin it imports, what those plugins read
  or add to a source, and the pipeline's own tools run every test.

The rules were checked against what each test file really imports and reads when
it runs. They find every link but those of one audit test, whose compiled styles
load the whole kit and use none of it. When a pull request passes and the same
test fails on main, a link is missing: add it to `links.ts` with a test. `bun run ci test --since origin/main`
runs the same selection on a laptop.

Each shard uploads its blob as `vitest-blob-<shard>-attempt-<n>`, and the
merge keeps the newest attempt of each shard, so re-running the failed jobs
merges the rerun's report rather than the one that failed. The download gives
each artifact a folder of its own, except when there is only one: the merge then
finds the blob itself in `.vitest-attempts`.

A worker that keeps its modules hands over, after each test file, the counters
of every module it has loaded so far. Most were all zero and already handed
over, and joining them kept each machine busy for three to six minutes after its
last test. `patches/@vitest%2Fcoverage-istanbul@5.1.2.patch` leaves those out:
on a quarter of the suite the join went from 329 s to 67 s, for the same report.
An upgrade of vitest takes the patch along.

Each module-resolution universe is four vitest projects: `web` for the
`.test.ts` files, `web-page` for the `.test.tsx` ones, which have a page to draw
on, and the same for `native`. They share one module graph per worker
(`isolate: false`), so a worker imports React, react-native-web and the kit once
instead of once per file. A file that calls `vi.mock` or `vi.doMock`, or imports
a `*.fixture` that does, would hand its mock to the files after it, so
`vitest.config.ts` reads every test file and moves those to the `-isolated` half
of its project, which keeps the per-file isolation and runs after the shared
ones. `vitest.setup.ts` takes back what a test can leave behind, after every
test: fake timers, spies, stubbed globals and env, the DOM body, the window's
size, the `<link>`s of the head, web storage and a touch still waiting for its
mouse events, during which react-native-web ignores the mouse.
It cannot take back `document.head`, where react-native-web writes its rules
into one style element per worker, so a test removes only the elements it added
there and never empties the head. On a four-core machine the whole suite with coverage
went from 869 s to 701 s.

Rust runs clippy and then every test under `cargo llvm-cov`, but only for the
crates a change can reach. `lanes` reads the path dependencies of every crate of
the server from the `Cargo.toml` files, its `workspace = true` entries resolved
through `server/Cargo.toml`. `server/Cargo.toml` is every crate's, since each
inherits its dependencies from there, and `server/Cargo.lock` reaches them all.
The work splits into four parallel `Rust (...)` jobs
(`CARGO_PROFILE_DEV_DEBUG=0` keeps debug info out of their caches).
`Rust (server clippy)` lints it, `Rust (server)` runs its tests (`--part core`),
`Rust (media)` runs the tests of the five crates that read a film and repackage
it (`--part media`): `kroma-media`, `kv1`, `kv1-sound`, `kv1-shrink` and
`kv1-subtitles`. `Rust (module host)` runs the tests of the four crates that build
and run WebAssembly components (`--part host`): the supervisor, the wasm host, the audit host and the
test runner. Cargo runs one test binary after another, and the films took three of
the six minutes the server's tests ran for. The last two jobs run only when one
of their crates is reached, which leaves both out of a change to the engine or
to the server's own handlers. A push to main that reaches any crate runs all
four: SonarCloud reads the whole of main, and counts the lines of a part nobody
ran as lines without a test. `bun run ci rust test` runs the same on a laptop,
the whole server when no `--part` is given. Each job keeps a cache entry of its
own, `rust-server` for the core one and `rust-server-<part>` for the others.
Clippy checks every dependency in a mode the test build does not share: without
its entry it checked all of them again on every run (five and a half minutes).
For a few crates, cargo turns on fewer features of a dependency than for the
whole workspace, so what the core job keeps is of no use to the other two: the
module host built 144 crates again on every run, wasmtime among them (three
minutes). `required` waits for
every Rust job, and the scan merges their coverage into `server/lcov.info`
(`bun run ci lcov merge`): every test job measures all the server's code its
tests reach, and a file two reports carry is counted once, with the hits of
both.

The dev profile builds Cranelift and the wasmtime runtime optimised
(`[profile.dev.package.*]` in `server/Cargo.toml`). A debug Cranelift took up
to a minute to compile one component, and the supervisor's tests, the module
audit and a dev server each compile dozens.

`wasm-host.yml` runs `cargo test -p kroma-wasm-host` on macOS and Windows, because
that crate's claim (RFC 480) is that a WebAssembly component is isolated the
same way on each system; `Rust (module host)` runs the same suite on Linux.
Its tests build a guest component for `wasm32-wasip2`, so the job and the
server's two test jobs install that target. A pull request runs it for what can
move that claim: the crate itself, `server/Cargo.lock` (wasmtime), the toolchain
and the workflow, on Windows alone. Main runs both systems once a night and not
on a push, since a Mac it holds is one the archives wait for. It keeps no cache,
since two more entries would push the 10 GB budget below over, and it is not
part of `required`. Locally, run `rustup target add wasm32-wasip2` once before
`cargo test --workspace` in `server/`.

`Mobile iOS compile` builds the phone app for the iOS simulator, Debug and
unsigned, on `xcode-27`, the image the archives build on, so both compile
against the same SDK. It ran on `macos-26` until GitHub ran short of those: from
10:10 to 13:30 UTC on 27 December 2026, 11 of the 27 jobs that asked for one got
it, and 5 of the 6 that asked for `xcode-27`. Until the job existed the app's
Swift compiled only in the signed archive on main (`_release-mobile.yml`), so a
Swift error or an App Intents metadata error first showed up as a failed
TestFlight build. It prebuilds `ios/` under node and runs `pod install` as the
release job does, then compiles one architecture, arm64. It keeps that job's
Swift 6.2 floor. The pods' C, Objective-C and C++ go through ccache as in the
archives, in a `ccache-mobile-ios-sim-v1-*` entry written from main when the
packages change. Its lane, **ios**, is the app's Expo config (`app.json`,
`app.config.ts`, `package.json`), the folders that become the project or its
native code (`app-intents/`, `modules/`, `plugins/`, `assets/images/`), the two
packages its config imports (`clients/android-build`, `clients/build-info`), the
workspace packages it links (`app-icons`, `lan-beacon`, `lan-reach`, `media3-ffmpeg`,
`room-call`, `gl-film`) and the install. The app's TypeScript is left out: React
Native's `react-native-xcode.sh` skips the Metro bundle in a Debug build for the
simulator, so `src/` cannot change what this job compiles, and `src/` takes most
of the app's commits (123 since September, against 25 for the config, plugins
and modules). Each run holds one of the org's five macOS runners, so the lane
stays that narrow. It is part of `required`.

`Apple TV compile` does the same for the Apple TV app: prebuild, `pod install`,
then a Debug, unsigned compile of arm64 for tvOS, with `SKIP_BUNDLING` leaving
the Metro bundle out. It builds for the device and not the simulator, because
the call engine and libVLC ship one library per system and the archive links the
device's. A library that does not compile for tvOS, or a pod that wants a later
tvOS than the app's, stops here and not in `_release-appletv.yml` on main. Its
lane, **tvos**, is the app's Expo config, its `modules/`, `plugins/` and
`targets/` without the modules' Android sources, the packages it links and the
install. It is part of `required`.

`Modules on this SDK` runs the checks of
[kromatv/modules](https://github.com/kromatv/modules) against the SDK a change
would publish. The official modules live there, on a pinned `@kromatv/sdk`, so
nothing here would otherwise say that a change breaks them. A job stages the
SDK, clones that repository beside this one, installs the package in it and runs
one leg of its CI:

- `pages`: the manifests, the types of the pages and their tests. It is a step of
  `SDK package`, which has staged the SDK already.
- `crates`: clippy and `cargo test` in every module.
- `components`: the same tests, each built for `wasm32-wasip2` and run as a
  component on the server's own host. A native build follows an absolute
  symlink and starts threads where a component cannot, and this leg is where
  that difference fails a test. Then `kroma audit` starts each component alone
  behind a network that records every connection and lets none out, and fails when
  a module attempted something its manifest does not declare. See "Auditing a
  module on its own" in [`module-security.md`](module-security.md).

The last two run when a change reaches a crate the SDK carries, or the `kroma`
CLI, and `components` also when it reaches the test runner or the audit host.
Each keeps what the modules link, so a run compiles the SDK and the modules
alone: `crates` takes 5 and a half minutes in place of 9, and `components` 7 in
place of 16. A leg that fails here is run a second time on the SDK of `main`:
when that fails too, the change did not cause it, and the job passes with a
warning. It also passes with a warning when the title says the change breaks
something (`feat!:`), since kromatv/modules follows a break in the pull request
that raises its SDK. These jobs hold no secret, for they run code of another
repository. Locally:

```bash
bun run ci sdk stage --version 0.0.0-ci.1
git clone https://github.com/kromatv/modules ../modules
bun run ci sdk modules pages --dir ../modules   # or crates, components
```

Sonar reads the two lcov files the gates produced. Nothing runs twice. Rust
coverage is absent on a change that touched no Rust, which is fine: the
quality gate scores new code, and such a change has no new Rust lines.

`Quality gate` reads the same two lcov files on a pull request and runs
`bun run quality:gates --base origin/<base>`: CRAP, the Rust size limits and
structural duplication, judged on the functions the pull request touched
([`quality.md`](quality.md#the-merge-gate)). It installs three pinned Python
tools first and compares every source file of the changed languages, which
takes a few minutes. It is not part of `required`.

### What changed, and why

Measured over the last forty runs before the rebuild:

| | before | after |
|---|---|---|
| PR, required checks green | 6 to 8 min (one job: typecheck 60 s, vitest 250 to 344 s, lint) | 3.5 min measured on #126 (typecheck + lint 1:12, four shards merged at 3:40) |
| PR, Sonar done | 9 to 10 min (its own workflow, vitest with coverage again: 274 to 424 s) | about 5.5 min on a JS change (the scan itself is 1:45 and reads the shards' coverage); a Rust change waits for the Rust job |
| main, Sonar done | 12 to 21 min | about 10 min (the Rust job, then a 4.5 min main-branch scan) |
| Android compile (6 min) | every fleet PR | only `clients/tv-native/**` and install changes |
| Rust warm / cold | 4.5 min / 10 min | same build, but the cache stops being evicted (below) |
| `bun install`, setup | 23 copies of `setup-bun` + a pinned version in 15 files | `.bun-version`, read by every job |

The cold Rust builds were not a build problem. The repository's Actions cache
stood at 11.9 GB against a 10 GB quota, so GitHub evicted by LRU and the
`server` entry was gone more often than not. What filled it: two DerivedData
entries per Apple app (keyed by run id, 813 MB and 620 MB each, twice), three
Gradle dependency sets (about 3.5 GB), and a separate instrumented Rust tree
for Sonar (1.75 GB) beside the plain one (1.4 GB). Now the Apple jobs retire
their previous DerivedData entry (`ci cache prune`), the CI Android job reads
the Gradle home without writing a copy, and there is one Rust tree.

## codeql.yml and snyk.yml: the security scans

`codeql.yml` runs on a pull request that changes JS/TS, a workflow or a lockfile,
and on main once a day, for advisories published against unchanged code. CodeQL
reads the JS/TS and the workflows, `cargo audit` every shipped `Cargo.lock`, and
`bun audit` the `bun.lock`. A push to main that is not prose runs the two audits
alone: CodeQL read the same change in its pull request, and its six minutes on
each of the 28 pushes of one afternoon kept other jobs waiting. An alert a merge
fixed closes at the next daily scan, or when the workflow is run by hand.

The two audits fail on different things. `cargo audit` fails on any advisory
its known list does not name. `bun run ci advisories` fails only when `bun
audit` did not run: it writes the advisories as SARIF, a result per advisory
and package placed on that package's entry in `bun.lock`, and the job uploads
it to code scanning as `bun-audit`. A pull request's code scanning check then
lists the alerts the change adds against main's last analysis, the way Sonar's
gate scores new code, and a finding accepted as it is gets dismissed there.
`bun audit` reads the lockfile alone, so the job installs ci-tools and nothing
else.

`snyk.yml` runs Snyk Code over main once a day (05:30 UTC), or by hand. `bun
run ci snyk code --publish` puts the results on the Snyk dashboard
(`kromatv/kroma`) and the SARIF in code scanning as `Snyk/Code`, the category
Snyk's file names itself. Once a day and not per push, because of Snyk's free
plan: it counts this public repository's CLI scans as private, allows 100
Snyk Code tests a month, and CI runs over a thousand times a month. Snyk Open
Source costs one test per workspace manifest, 52 a run, against an allowance
of a few hundred a month, which is why the dependencies go through `bun audit`.
Snyk's Secure Developer Program lifts the limits for open source projects;
with it, both Snyk scans could run per pull request.

The findings in test code stay off code scanning: they are made-up tokens and
keys, and one that was dismissed comes back when its line moves. `ci snyk`
takes out of the SARIF every result whose rule id ends in `/test`, which is how
Snyk marks them. The dashboard, the job's log and the table on the run page
still count them.

Snyk's GitHub integration (the `security/snyk` check on pull requests) imports
the Dockerfiles, the Gradle modules and the dmg's `requirements.txt`, and draws
on the same monthly allowance: once it is spent, that check errors with "You
have used your limit of private tests" until it resets. It is not a required
check. Snyk Code is switched on per organization (Settings, Snyk Code); off,
`snyk code test` answers 403 (`SNYK-CODE-0005`).

## relay.yml: the relay as a machine installs it

A push that touches the relay packs its program, its unit and `install.sh` in one
archive, installs it on the runner, once with
[what carries a film far away](relay.md#visitors-far-away), once over itself and once without,
and asks the running relay for a host it does not know. On main the archive becomes a prerelease, `relay@<commit>`, and the run's
summary prints its address and SHA-256: the pin that says what new relays are made of.
See [the relay](relay.md#run-one).

## release.yml: candidates and the canary channel

Every push to `main` builds the whole fleet for the version its commits make, as
a **candidate** that publishes no Release. A push to a release branch does the
same for [a hotfix](#hotfixes). `ci version` takes the last `vX.Y.Z`
tag whose GitHub Release is not a prerelease (a prerelease is a canary of the
version it names, still to ship) and bumps it by the squash titles since: below
1.0 a breaking change (`!` or a `BREAKING CHANGE:` footer) bumps the minor and a
`feat`, `fix` or `perf` the patch; from 1.0 on it is semver. Maintenance alone
builds the last release's version again, which deploy then refuses to promote.

A push never cancels the candidate that is building. GitHub keeps one run of
the group in progress and at most one pending, and a newer push replaces the
pending one, so a burst of pushes builds its first commit and then its last.
Cancelling the run in progress meant that on a busy day nothing finished: the
Apple and phone jobs take 15 to 25 minutes, main took a push every 5 to 20, and
in the 24 hours to 2026-11-24 00:30 UTC 19 of 23 runs were cancelled and 3
succeeded. A cancelled run also never saved its compiler caches, so the next
one started as cold as the last.

A run can still lose a job. GitHub gives up on a job no hosted runner took after
about 25 minutes: the job ends cancelled, with no steps and the note "The job was
not acquired by Runner of type hosted even after multiple attempts". On
2026-12-22 one Mac job in four ended that way, and no run built the iPhone app
between 14:00 and 17:00 UTC. A push that waits behind the run builds what is
missing. When none does, `unstarted-jobs.yml` runs `ci unstarted`, which starts
the run's lost jobs again, three times at most. It does the same for CI and
Desktop auto-update on main: in the three days to 2026-12-23, 20 of the 26 red
CI runs there and all 9 red desktop runs had lost a Mac job and nothing else.
TV simulators and Wasm host are watched as well: the first run of each with a Mac
lost it.

It does so for a pull request too. Of its last 300 CI runs on 2026-12-27, 40
attempts ended red, and 28 of those had lost a Mac job and nothing else: each
waited until somebody looked and started it again. The run of a fork is left
alone, and so is a run that a newer push has replaced.

CI stamps that version into the server binary as `KROMA_VERSION` through
`server/build.rs`, and into every app the same way: each `_release-*.yml` sets
`KROMA_VERSION` and `KROMA_BUILD` for all its jobs, so the number an app shows
and names itself by to the server is the one on its package. A local build
cannot ask GitHub which tags are prereleases, so it reads `server/Cargo.toml`,
which names the version main is heading for and moves by hand when a release
ships. The candidate records the version it stamped as the `candidate-version`
artifact, and `deploy.yml` promotes that version with the run's exact bytes,
behind the `production` environment approval, and writes the Release body
(`releases/<v>/en.md` unless it is still a draft, then `ci
changelog`). A version whose tag already carries a prerelease on another commit
is refused: release tags cannot move, so that prerelease and its tag are
deleted first. The Release also carries `SHA256SUMS`, written from the bytes
it attaches, so `sha256sum -c SHA256SUMS` checks a whole download folder.
`CHANGELOG.md` is written by hand after a release: `bun run ci changelog
--version <v> --write`.

A promotion also moves the npm packages, `@kromatv/sdk`, `@kromatv/ui` and
`@kromatv/installer`, to `latest`. npm trusts one workflow to publish them,
`release.yml`, and only from a job in the `npm` environment (see
[Secrets](#secrets-only-protected-branches-can-read-them)). The tag `deploy.yml` makes with
the workflow token starts no run, so `deploy.yml`'s `packages` job dispatches
`release.yml` at that tag with `targets=packages`. `ci version` reads a
`packages` dispatch at a `vX.Y.Z` tag as stable: the three package jobs build
and smoke-test the tag, the `npm` job publishes it under `latest`, and
`npm-latest-is.sh` fails that job when npm still serves another `latest` ten
minutes later. Every other job of the run is skipped. A prerelease
promotion moves nothing, and a `packages` dispatch on a branch builds the three
packages and publishes none.

A stable promotion ends on the public stores. `deploy.yml` calls
`public-stores.yml`, which releases the run's two bundles on the public tracks
of [Google Play](play-store.md#production) and sends the run's two builds to
[App Review](app-store.md#a-release). The run's `candidate-version` artifact
carries its build number, by which each store knows the build. Each store has a
repository variable, `PLAY_PRODUCTION_READY` and `APP_STORE_READY`, and is
skipped until it is `true`. Once one is, `verify` refuses a candidate whose
[store texts](release-notes.md#the-store-texts) are missing, before anyone
approves it. A store that refused is tried again alone, with `gh workflow run
public-stores.yml -f build_run_id=<id>`: it takes only a run that a published
stable Release was made from, and does nothing twice.

`ci version` resolves one version, one `triplet`, and one `build` number
(minutes since 2020) for the run; every store-bound package in the run carries
that same number. It fails the run on a version that is not `X.Y.Z` or
`X.Y.Z-<prerelease>`, whether it came from the tag, the dispatch input or the
commits. Every job hands the version to its scripts through `env:`, never as
`${{ }}` text inside a `run:` script.

What a candidate does publish is the **canary channel**: the `canary` job
copies the sideloadable installers (Samsung `.tpk` and `.wgt`, LG `.ipk`,
Android TV and Android `.apk`, the macOS, Windows and Linux installers) onto
the rolling `canary` prerelease, with the dated version in the name
(`KROMA-tizen-0.1.39-canary.3493975.tpk`). Each platform lands on its own: the
job runs whatever the builds ended as and publishes the installers that exist,
so a platform whose build failed keeps its previous canary and holds back
nobody else's. The Synology `.spk` lands on the same tag from `synology.yml`. `ci canary publish` keeps, per kind of file, the
newest five whatever their age and anything younger than two weeks; the rest
is retired. That window stays above the seven-day stale copy
`packages.kroma.tv` serves when the GitHub API is down, which is what made an
older, count-based retention hand out 404s.

The two `.ipa` bundles are not on the channel: TestFlight is the only way onto
an Apple device. The channel is not a gate either: a failed upload does not
make a candidate unpromotable.

Both ship without the names of their private functions and without the debug
information of their JavaScript. Each run keeps them for 90 days, as
`mobile-ios-symbols` and `appletv-symbols`: see
[The names an Apple build leaves out](reference/apple-app-symbols.md).

Both archives compile their pods' C, Objective-C and C++ through `ccache`:
about 1,200 compile steps for Apple TV and 600 for the phone, and most of
each archive. `bun install` writes every source with a fresh mtime, so Xcode
recompiles them whatever DerivedData holds; ccache matches them by content.
`USE_CCACHE=1` at `pod install` makes React Native point the projects' `CC`,
`CXX`, `LD` and `LDPLUSPLUS` at its ccache wrappers, and Expo re-anchors the
wrappers' path for targets CocoaPods does not integrate, the Top Shelf
extension among them. Those settings live in the cached `ios/` project, so
`brew install ccache` runs on every run. The ccache entry is keyed on the
Xcode version and `bun.lock`, and written once per key.

The wrappers run `$CCACHE_BINARY clang`. React Native writes `CCACHE_BINARY` as
a build setting, and Xcode exports build settings to script phases but not to
the compiler: the first Apple TV archive with ccache ran 1,188 compiles through
the wrapper and left ccache's statistics at zero, because an empty
`CCACHE_BINARY` runs `clang` itself. The archive step therefore exports
`CCACHE_BINARY` before `xcodebuild`, and the keys moved to `v2`, since the `v1`
entries were saved empty and an exact hit is never saved again.

### Hotfixes

A **hotfix** is the last release plus the fixes it needs, without the rest of
`main`: v0.1.42 is v0.1.41 with one fix, whatever `main` has become since. It
ships from a release branch, one per `X.Y`:

1. Land the fix on `main` first, with its notes in `releases/<version>/` and the
   [store texts](release-notes.md#the-store-texts) beside them. `deploy.yml`
   reads the store texts from `main`, and the next release needs the fix too.
2. Cut the branch at the tag, once per line: `git push origin
   v0.1.41:refs/heads/release/0.1`. That push builds nothing. A branch that is
   already there, and holds the last release, is used again.
3. Cherry-pick the fix and its notes on a `fix/<slug>` branch cut from the
   release branch, and open a pull request against the release branch. It passes
   the same checks as one against `main`.
4. The merge starts Build & Release and Synology, which build the hotfix as a
   candidate, signed as on `main`.
5. Promote that run with `deploy.yml`, as any other. The public stores follow.

`ci version` numbers the branch, and stops the run before anything is built when
the branch holds more than a hotfix: a `feat` or a breaking change, or a change
to a database migration or an upgrade task. An installed server keeps its data
as it is through a hotfix, so going back to the release before it stays safe.

`verify-candidate.sh` refuses a version below the latest release, so only the
latest release takes a hotfix. It also refuses a candidate that was built before
that release: after a hotfix `main` needs a newer candidate, because Google Play
refuses a build number below the one it has.

A push to a release branch leaves alone what belongs to `main`: the canary
channel and its Synology package, the `canary` packages on npm, and the image's
`latest` tag. The promotion moves the stable channels, as it does for `main`.
The testers on Google Play and TestFlight do get the hotfix.

### TestFlight: Canary on a push, Beta each night

The two `.ipa` bundles go to TestFlight instead, through two external groups
that testers join by their public link, with no invitation:

- **Canary** gets a build from every push that changed the app. The upload
  step asks `ci testflight changed`, which finds the last Build & Release run
  whose `Upload to TestFlight` step succeeded and lists the files changed
  since its commit. A file counts when it sits in the app's workspace or in one
  it depends on, through `workspace:` dependencies, or is `bun.lock`, the root
  manifest, the iOS build scripts or the app's own workflow. Tests and prose do
  not count. A run that cannot list the files uploads. When a Build & Release
  run ends, cancelled ones included, `testflight.yml` runs `ci testflight feed
  --group Canary --settle`: it waits until Apple has processed every build of
  the app, puts the newest valid build of each platform in the group, and
  submits it to Beta App Review when it waits on one. It is a workflow of its
  own so that waiting on Apple, which takes longer than the build, does not
  hold the next Build & Release run.
- **Beta**, the group behind `testflight.apple.com/join/ZjgQdunW`, gets the
  newest build once a night from `testflight.yml` (02:17 UTC, or `gh
  workflow run testflight.yml`). A group that already has the newest build
  is left alone, so a night after a day with no app change sends nothing.

Apple can refuse an upload after `altool` has validated and sent it, and says so
by mail alone. Both jobs therefore end by printing the newest upload App Store
Connect holds of each platform with its state, and fail with Apple's reason when
it refused one. They give out the builds they have first.

A crash a tester shares from TestFlight is read with `gh workflow run
testflight-crashes.yml -f days=3`, which runs `ci testflight crashes`: the
date, build, device and system of each crash shared in that window, with what
its log says, how long the app had been open, the exception, the reason (where a
React Native fatal writes the JavaScript error), the crashed thread's name and
the first frames of each backtrace. Times are in UTC, and it never asks Apple
for the tester's email or comment, since a public repository's run logs are
public.

The App Store page itself, texts and screenshots, is sent by `app-store.yml`: see
[app-store.md](app-store.md).

The internal group still gets every upload. What Apple documents about groups,
review and the API calls is in
[reference/testflight.md](reference/testflight.md).

Android TV builds in `_release-androidtv.yml`, apart from the other TVs, so
that the Google Play job waits for the Android TV bundle alone: a Samsung or
LG package that fails to build does not hold the Play drafts back.

Then `Android apps open and play` installs the phone `.apk` and the TV one on
an emulated phone, opens each for a minute, and fails when one closes by itself
or draws next to nothing (`.github/scripts/android-opens.sh`). A second step
starts the newest released server with a film of its own, signs the phone app
in with a password and the TV app with a code, and fails when one of them does
not play the film (`.github/scripts/android-plays.sh`). Google Play and
the candidate gate both wait for it. A release build is the only one R8 shrinks, so an app that has
lost a class it needs passes every other check and closes at launch: see
[reference/android-release-shrinking.md](reference/android-release-shrinking.md).
The run keeps the screen and the logs of each app as the `android-opens`
artifact. A class that only another page needs is still missed there.

The second step presses what the screen says (`.github/scripts/android_screen.py`)
and takes the words from the English catalog. A button that reads another key,
or a page that asks for something more, changes that script too.

Both Android release builds, and the pull request's Android TV compile, run
their C++ through `ccache`. React Native, Reanimated, worklets and the Expo
modules compile once per ABI, three ABIs in a release, and Gradle's build
cache does not cover native tasks. The `CMAKE_C_COMPILER_LAUNCHER` and
`CMAKE_CXX_COMPILER_LAUNCHER` variables reach every library's CMake build;
React Native's own app CMake also finds `ccache` on the `PATH`, and the
doubled launcher is harmless. Every one of those sources comes from the
install, so each entry is keyed on `bun.lock` and the patches and written
once per key: from the release jobs, and from main for the debug compile.
The Android Gradle plugin installs the NDK on every run, so its `clang` has a
new mtime each time, and ccache's default compiler check (the mtime) missed
every one of the 231 compiles on the runs that restored an entry. The builds
set `CCACHE_COMPILERCHECK=content`, which hashes the compiler itself.
Each build prints `ccache --show-stats`, which is where the hit rate shows.

Samsung and LG ship the native app first: `KROMA-tizen-<v>.tpk` and
`KROMA-webos-<v>.ipk`, built from `clients/tv-native` by the `tizen-native`
and `webos-native` jobs of `_release-tv.yml`. Neither job installs an SDK. The
Samsung job fetches two Tizen packages by the SHA-256 Tizen's package lists
give, the IoT Headed 6.0 armv7 rootstrap and the GCC 14.2 runtime, unpacks
them into `$TIZEN_SDK_DIR`, and signs with a self-signed pair made for the
run, which the installer replaces per TV. The LG job needs nothing from LG:
`rn-webos` downloads its sysroot and writes the `.ipk` itself. Both keep
`ccache` and the packages' downloads in one cache entry each, pruned to the
newest.

`tv-simulators.yml` compiles the same app for the
[simulators](tv-simulators.md), for Apple silicon, for Linux on x86-64 and
aarch64, and for Windows, which a Linux machine compiles. It adds what is new to
the `vendor-tv-simulators` prerelease. A runtime's file name is a hash of its
native code, so a push that changes none builds nothing. Each system is a run of
`_tv-simulator.yml` and publishes its own as soon as they are built. The build
jobs run the install scripts of dependencies and only read the repository; the
`publish` jobs, which write the release, run none.

`steamdeck.yml` compiles the same app for the
[Steam Deck](setup/steam-deck.md) with `rn-tv linux package`, on a push to main
that changes it, and swaps the result in as the `steamdeck-latest` prerelease:
one `.AppImage`, the `latest.json` an installed app updates itself from, and an
install script. The version is `<X.Y.Z>-<build>`, as for the desktop's canary. It
is not part of a release or of its candidate. The compiler cache is one entry,
written on main and pruned to the newest: a first build takes over an hour, the
next ones a few minutes.

`windows.yml` does the same for Windows with `rn-tv windows package`, which a
Linux machine compiles too: one installer on the `windows-latest` prerelease.
The app takes only an update signed with the desktop update key, so a job apart,
which runs no script of a dependency, signs the installer and writes the feed
with `bun run ci desktop-feed publish --platform windows-x86_64`.

`macos.yml` does it for Apple silicon Macs with `rn-tv macos package`, which needs
a Mac: a disk image, and the `.app.tar.gz` an installed app updates itself from,
on the `macos-latest` prerelease. Its second job signs the app with the Developer
ID when there is a valid one, packs the styled disk image of `clients/desktop`,
starts the app from it, and signs the update. It runs at night and on a push that
changes `clients/tv-native`, not on every push: a pull request waits for the same
few Macs.

The web apps are still built beside them. Samsung's ships as four files from
one build (`clients/tizen/scripts/package-all.ts`): `KROMA-tizen-<v>.wgt` with
every engine tier for the Store, and one package per Tizen version for
sideloading (`KROMA-tizen8-`, `KROMA-tizen4to7-`, `KROMA-tizen3-`), each
floored at its own `required_version`. The site offers `KROMA-tizen-<v>.wgt`
for the 2017-2020 sets the `.tpk` cannot reach, and matches no per-version
file, so those are on the tag and in the candidate but not on the page. LG's
web `tv.kroma.webos_<v>_all.ipk` is on the tag for `--web` in the installer
and not on the page: the native `.ipk` reaches every set it did.

### How the site reads the channels

`apps/www` (kroma.tv) is prerendered. At build time `vite/releases.ts` fetches
the releases feed once: `vX.Y.Z` tags become the stable downloads
(`lib/releases.ts`, one file per platform, the newest release must carry every
platform or the build fails), and the assets on the `canary`,
`desktop-latest` and `steamdeck-latest` tags become the archive's canary builds (`lib/channels.ts`,
grouped by the version each file name carries). `lib/release-targets.ts`
classifies an asset by its file name, so the files the `canary` job uploads
appear on `/download/archive` with no site change.

At run time the site's Worker also serves `/api/canary` from the Build &
Release run artifacts, with a token, because run artifacts are the one thing a
public repository refuses to serve anonymously. With the channel on a release
tag that path is redundant: the tag's `browser_download_url`s need no token,
no zip wrapper and no thirty-day expiry.

`site.yml` deploys it: on a change to the site's own sources, on a
`workflow_run` after Build & Release, Synology, Steam Deck, Windows app or Mac app, and
from Deploy's `site` job as soon as the Release is published, because each of
those changes what a visitor sees. Deploy dispatches it rather than waiting for its own run to end:
a `workflow_run` deploys only after a green run, and v0.1.39's red TestFlight
job, after the Release was out, left the page on 0.1.38 for 75 minutes. Until it existed nothing did, and the live
page sat on 0.1.30 while main shipped 0.1.39.

Before the deploy, `bun run ci kept-files apps/www` copies the hashed files of the build
to a KV namespace. A deploy takes up to a minute to reach every Cloudflare server, and the
Worker reads that store when a page asks for the files of the other version. The step may
fail without holding the deploy back. `open.yml` and `kit.yml` do the same for `apps/open`
and `apps/kit`, and `packages/ci-tools/src/site/kept-sites.ts` says how long each site keeps
its files. See [`apps/www/README.md`](../apps/www/README.md#deploy).

One thing still stands between a push and a visitor seeing it on /download:
the page offers **stable only**. The data is there (`canary` from
`virtual:kroma-releases`, which is what /download/archive renders); the page
needs a channel switch the way the archive already has one, and a "last
canary, built N hours ago" line under each platform.

### The Synology package source

`repo-worker.yml` deploys `apps/packages` (packages.kroma.tv) on a change to
its sources, and from Deploy's `site` job as soon as a stable Release is
published. The Worker reads GitHub live, but GitHub refuses many of its
requests, so it also carries the stable package of its last deploy. Without
that dispatch, a NAS could go on being offered the release before for days.

### The status page

status.kroma.tv is the one site that does not run on Cloudflare, so that it
opens while Cloudflare is down. `status.yml` builds `apps/status` and publishes
it on GitHub Pages, through the `github-pages` environment, and deploys the
`kroma-status` Worker, the watcher that stands on Cloudflare. The second
watcher and the Worker's migrations go out by hand: see
[`packages/status-watch`](../packages/status-watch/README.md).

### The public demo

`demo.yml` deploys `apps/demo` (demo.kroma.tv). A push to `main` ships its page,
its Worker and the TV app, and keeps the server visitors get a copy of. A run by
hand with `server` ticked makes that server again from the last stable release,
and `deploy.yml` asks for one after each release: see
[`apps/demo`](../apps/demo/README.md).

### The app links

`open.yml` deploys `apps/open` (open.kroma.tv), the address of the links that
open in the app, and checks that its `assetlinks.json` names the key Google Play
signs the Android app with: see [`apps/open`](../apps/open/README.md).

### The desktop update feeds

The installed desktop apps poll one of two feeds, by the channel of the server
they are signed into.

**`desktop-stable`** serves the promoted candidate's own bytes. The release
build writes an update signature beside every installer (`createUpdaterArtifacts`)
and uploads them as `desktop-updater-<os>`, apart from the `kroma-*` artifacts
the Release attaches. On macOS the update bundle is packed from the app the
dmg carries, after libmpv is embedded and the bundle signed and stapled; the
AppImage is signed again after `fix-appimage.sh` repacks it. On a stable
promotion, `deploy.yml` downloads the installers and their signatures, and
`bun run ci desktop-feed publish` writes `latest.json` and swaps the release
in (staged on `desktop-stable-staging`, so a failed upload leaves every app on
the previous feed). Nothing is rebuilt on promotion, and a candidate without
the `desktop-updater-*` artifacts is refused before the approval.

Stapling on macOS depends on Apple's ticket service, which macOS runners can
lose the connection to. `macos-staple.sh` retries an unreachable
service for about ten minutes per target, keeping a ticket once it is attached,
then continues with a warning in the job summary. Notarization is already
`Accepted` by then, so Gatekeeper fetches the ticket online: the one cost is
that an unstapled build needs a network on first launch. A rejected or revoked
ticket still fails the job, and so does any notarization verdict but `Accepted`.

**`desktop-latest`**, the canary feed, is still its own build:
`desktop-autoupdate.yml` builds the three installers again per desktop-facing
push. Each push needs a strictly newer version than the last, and the
candidate is stamped with the release's X.Y.Z; a `-<build>` suffix cannot go
into the candidate because the .msi's fourth version field stops at 65535,
and the build number is past three million. The macOS canary also still lacks
libmpv, since tauri-action packs its bundle before anything could be embedded.

### A macOS build of a pull request

`desktop-preview.yml` builds a pull request's dmg on demand: add the
`preview:mac` label, and every push after rebuilds it until the label comes
off. It is the release's macOS leg (libmpv embedded, the styled dmg, the
launch check) stamped `<X.Y.Z>-pr.<number>`, without an updater bundle and
publishing nothing. The dmg is a run artifact kept seven days, and one comment
on the pull request links the newest. The dmg is unsigned, because the job
runs the pull request's own scripts and the signing secrets are out of its
reach (see [Secrets](#secrets-only-protected-branches-can-read-them)); a fork's run also
gets no comment. It reads the release build's Rust cache and never writes one.

## release-list.yml: every app tried before a release

The list in [`packages/trials`](../packages/trials/README.md) is what a person does with KROMA:
opening the app, signing in, looking around, watching, and what happens when the server goes away.
`release-list.yml` goes through it on every app, with the packages of one Build & Release run and the
server of the Synology run of the same commit:

```bash
gh workflow run release-list.yml -f build_run=<id>
```

Apple's simulators can't open the package of a store, so the run builds the iPhone and Apple TV apps
for them from the same commit. It ends with `release-list`, one page with a mark and a picture for
each app.

`verify-candidate.sh` refuses a release whose build has no such run that passed. A prerelease needs
none. `-f apps=` and `-f checks=` go through a part of the list, which is for finding a fault and
does not count: the title of such a run says what it tried. GitHub sometimes loses a Mac in the
middle of a run: start its failed jobs again, the run keeps the marks of the others.

## The modules release from their own repository

The official modules are built, signed and published by
[kromatv/modules](https://github.com/kromatv/modules), from its `release.yml`.
Its `modules` release holds the catalog that `modules.kroma.tv` serves: the
worker in `apps/modules` reads it from there (`GITHUB_REPO` in
`wrangler.jsonc`). Nothing in this repository publishes a module.

The bundles released before the move keep their address, on the
`<id>@<version>` releases of this repository, and the version history of the
new catalog names them.

## Secrets: only protected branches can read them

A repository secret reaches a workflow on any branch, so anyone who can push
a branch can print it. The signing and publishing secrets are therefore
environment secrets. Every environment allows `main` alone, but two: `npm` also
allows the version tags, and `release` the release branches (`release/*`). The
rulesets protect those branches as `main` is, a pull request that passed the
same checks and no rewrite, and only an administrator can cut one:

| environment | holds | read by |
|---|---|---|
| `release` | the Apple certificates, profiles and App Store Connect key, the Android keystore, the desktop update key, the Play service account | the build and TestFlight jobs of `release.yml` and `deploy.yml`, `testflight.yml`, `testflight-crashes.yml`, `app-store.yml`, `public-stores.yml`, `desktop-autoupdate.yml`, `windows.yml`, `apple-signing-doctor.yml` |
| `sites` | `CLOUDFLARE_API_TOKEN` | `kit.yml`, `site.yml`, `demo.yml`, `repo-worker.yml`, `status.yml`, `open.yml` |
| `production` | nothing: it is the approval before a Release | `deploy.yml`'s `publish` |
| `snyk` | `SNYK_TOKEN` | `snyk.yml` |
| `npm` | nothing: npm's trusted publisher names it | the `npm` job of `release.yml` |

A job that needs one declares it the same way everywhere:

```yaml
environment:
  name: ${{ github.ref == 'refs/heads/main' && 'release' || '' }}
  deployment: false
```

A job that signs a build also accepts `startsWith(github.ref,
'refs/heads/release/')`, because [a hotfix](#hotfixes) is built there.

On `main` the job gets the environment and its secrets. Anywhere else the name
is empty, so the job runs with no environment and every secret reads as empty,
which each workflow already treats as "build unsigned" or "skip the deploy". A
branch that writes `environment: release` itself is refused before it starts:
`Branch "x" is not allowed to deploy to release`. `deployment: false` keeps
those jobs from filling the repository's deployment history.

A secret is named on the step that uses it, never in the `env:` of its job, so
`bun install`, a build and the actions beside them run without it. A deploy
builds in one step and hands `CLOUDFLARE_API_TOKEN` to `wrangler` in the next.

`npm` holds no secret. npm accepts an OIDC token only from a job in that
environment, so the environment's deployment rule decides who can publish
`@kromatv/sdk`, `@kromatv/ui` and `@kromatv/installer`. It allows `main` and
the tags `v*`, because `deploy.yml` publishes a stable release by dispatching
`release.yml` at the new tag. One job names it, `npm`: the `sdk`, `kit` and
`tv-installer` jobs install the workspace and build the tarballs without a
permission to ask for a token, and `npm` publishes what they uploaded. Write
access to the repository is therefore the right to publish, and the tag ruleset
keeps a `v*` tag from being moved or deleted once it exists.

Two secrets stay at the repository level because pull requests need them:
`SONAR_TOKEN`, and the `SCCACHE_R2_*` four if the cache below is ever turned
on. Neither signs or publishes anything. A new secret goes in an environment
(`gh secret set NAME --env release`) unless a pull request has to read it.

## Caches and the 10 GB budget

The quota has since become 20 GB: the caches page read 19.57 GB of 20 GB in
November 2026, of which a few GB were copies an older `Cargo.lock` or key
left behind. GitHub evicts the least recently used entry first, so those
copies go before anything a run still reads.

| entry | size | written by |
|---|---|---|
| `rust-server` (instrumented) | ~1.0 GB | ci.yml on main |
| `rust-server-media`, `rust-server-host` | measured on their first save | ci.yml on main |
| `desktop-check` | ~0.4 GB | ci.yml on main |
| `desktop-release` x4 (both Macs, Windows, Linux) | ~1.6 GB | _release-desktop.yml, desktop-autoupdate.yml |
| `dd-tvnative-v1-*`, `dd-mobile-v1-*` | ~0.8 + 0.6 GB, one each | the Apple jobs, pruned to one |
| `ios-tvnative-v4-*`, `ios-mobile-v5-*` | ~0.2 GB each | the Apple jobs, keyed by the config and the local native sources |
| `ccache-tvnative-v2-*`, `ccache-mobile-ios-v2-*` | measured on their first save | the Apple jobs, keyed by Xcode and `bun.lock` |
| Gradle dependencies + build cache, per app | ~0.9 GB each | the release Android jobs |
| `ccache-androidtv-release-v2-*`, `ccache-mobile-release-v2-*`, `ccache-androidtv-debug-v2-*` | measured on their first save, at most 1 GB each | the release Android jobs, ci.yml on main |
| `ccache-mobile-ios-sim-v1-*`, `ccache-tvnative-debug-v1-*` | measured on their first save, at most 1 GB each | ci.yml on main |
| `synology-v4`, `synology-aarch64-v1` | measured on their first save | synology.yml |
| `steamdeck-v1-*` | at most 0.8 GB, one entry | steamdeck.yml on main |
| `windows-app-v1-*` | at most 0.8 GB, one entry | windows.yml on main |
| `macos-app-v1-*` | at most 0.8 GB, one entry | macos.yml on main |
| `rust-server-clippy` | measured on its first save | ci.yml on main |
| `modules-crates`, `modules-components` | at most 1.3 GB each | ci.yml on main |

About 9 GB with every entry warm, down from 11.9 GB, and the run that used
to evict the Rust tree no longer does. Half of what is left is two pairs
that earn their space: the Apple DerivedData entries (1.4 GB, worth about
ten minutes per archive) and the Rust target dirs (2.6 GB across the
server, the desktop check and the three desktop release builds).

What went, and why it was not worth its space:

- Gradle transforms (0.6 GB per app, and two copies of each while the old
  entry aged out): extracted AARs and instrumented jars, derived from the
  dependencies in about a minute. Excluded through `gradle-home-cache-excludes`.
(The phone build keeps its own `./gradlew`. Running it on the `gradle`
setup-gradle installs would save the 130 MB wrapper zip, and it cost four
minutes and a fresh 798 MB dependency set instead: the generated project's
wrapper is the version its task outputs were built with.)
- `~/Library/Caches/CocoaPods` inside the iOS project entries (about 0.25 GB
  each): a hit skips `pod install`, and a miss on an exact key restores
  nothing, so nothing ever read it.
- CodeQL's overlay base database (190 MB per push to main, two copies at any
  time): `CODEQL_OVERLAY_DATABASE_MODE=none`; the scan is three minutes
  either way.
- The Tizen Studio installer (259 MB): restored no faster than it downloads.
- The bun binary (20 to 37 MB per platform and version, five copies): a
  GitHub release download of the same size.
- Earlier: two DerivedData copies per Apple app and a separate instrumented
  Rust tree for Sonar (see above).

If usage climbs past 10 GB again, the Rust entry is the first to go (it is
the largest and the oldest between Rust pushes), and the symptom is a
ten-minute `rust` job. `gh cache list` shows what is there;
`bun run ci cache prune --prefix <key>-` retires duplicates.

The remaining 3 GB of Rust trees are the next step, and it leaves the quota
entirely: `sccache` with an R2 bucket (S3-compatible, no egress fees) caches
per object and is warm for pull requests too. The Rust test step is wired for
it and stays off until the bucket exists (the `lanes` job reads the secret,
the way it does Sonar's). To turn it on:

1. Create an R2 bucket, with a lifecycle rule that deletes objects after
   about 30 days: R2 never evicts on its own.
2. Create an R2 API token with Object Read & Write on that bucket alone.
3. Add four repository secrets: `SCCACHE_R2_BUCKET`, `SCCACHE_R2_ENDPOINT`
   (`https://<account id>.r2.cloudflarestorage.com`),
   `SCCACHE_R2_ACCESS_KEY_ID` and `SCCACHE_R2_SECRET_ACCESS_KEY`.

The credentials reach the test step alone, never `bun install`. clippy does
not go through sccache; its deps are check builds the test step would not
share anyway. Each Rust job prints `sccache --show-stats`, which is where a
hit rate shows. Once it is warm, the per-job Rust cache entries are the next
thing to retire.

## Bun

`.bun-version` is the one pin, read by every `setup-bun` through
`bun-version-file`, by `packageManager` in `package.json`, and by the server
Dockerfile. Jobs that only need the CLI run
`bun install --frozen-lockfile --filter '@kromatv/ci-tools'`, a few packages
instead of the workspace.
