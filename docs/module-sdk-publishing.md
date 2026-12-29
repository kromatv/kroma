# Publishing `@kromatv/sdk`

One package leaves this repository, public on npm: **`@kromatv/sdk`**. It is the whole
of what a module written elsewhere depends on, and the only thing published.
It is AGPL-3.0-or-later, like the rest of the repository, so a module built on
it is too.

| Inside it | From |
|---|---|
| `dist/cli.js`, the `kroma` bin | `packages/cli`, bundled with its workspace imports inlined |
| `types/<pkg>/` declarations | `packages/{module-sdk,ui,core,client,registry,i18n,spatial-nav}` |
| `types/react-native/` | the declaration files of the React Native fork the kit is typed against, so a module installs no React Native (it and its toolchain are most of a 250 MB `node_modules`; the runtime is the host's) |
| `tsconfig.module.json` | `packages/cli/tsconfig.module.json` plus `paths` mapping every `@kromatv/*` specifier and `react-native` onto `types/` |
| `testing/` | what a page test runs against: the packages of `SHARED_MODULES`, built once from source by `packages/module-sdk/vite.testing.config.ts`, and the Vitest preset that points a test at them |
| `studio/` | the page `kroma icon` opens, built, with the Tabler icons and the third-party notices of both |
| `rust/` | the thirteen crates a module links and the four `kroma audit` runs it on, out of `server/crates` (the SDK's own, not the server's) |
| `templates/` | what `kroma create` renders |
| `examples/` | the complete modules `kroma create --example` copies, out of `packages/cli/examples` |
| `table_versions.json` | the core schema's history per table, out of `server/crates/kroma-db`, which `kroma build` reads a module's `engines.core` from |
| `points/` | each first-party definer's point contract, `modules/<id>/points/<id>.json`, and the core's, `server/crates/kroma/points/core.json`: what `kroma point add` copies outside this repository |

Every workspace package stays `private: true`; `bun run ci sdk stage` assembles
the package under another name from their output.

## Types only: the KROMA app injects the runtime

A module's page never carries React, the kit, the SDK, `@kromatv/core` or
`@kromatv/client`. `kroma build` rewrites every import of a package the host
provides (`SHARED_MODULES` in `@kromatv/module-sdk`; `@kromatv/sdk` itself is read as
the SDK) into a read of one global, and the KROMA app fills that global before
it imports `remoteEntry.js`. So what a module is built against is `.d.ts` files
and nothing that runs: `tsc` reads the declarations through the preset's `paths`, Vite
never resolves the packages, and a `@kromatv/*` import the host does not provide
fails the build with the list of what it does. The kit's `#ui/*` alias resolves
through the package's `imports` map, also under a `types` condition.

`testing/` is the one exception, and no bundle carries any of it. It is the host
itself, for a page test to run against, and only the Vitest preset resolves to
it. It is one build, so a test and the page it draws share each context. It
leaves out what no test reads: the drawings of the icons, the flags, the intro
film and every language but English.

## Versions move in lock-step with the server

In git every package is `0.0.0`. The stage step stamps the run's version on
the package: a module written against `@kromatv/sdk@0.1.40` targets a server
`>=0.1.40`, and `module.json`'s `engines.server` says the same thing. A push
to `main` publishes `0.1.40-canary.<build>` under the `canary` dist-tag; the
promotion of `X.Y.Z` publishes `X.Y.Z` as `latest` (`deploy.yml` asks
`release.yml` for it at the new tag, see [docs/ci.md](ci.md)).

## The Rust half rides in the package

Cargo cannot read npm, but it follows a `path` dependency into `node_modules`.
The stage step copies the crates a module links out of `server/crates` into
`rust/` with every `{ workspace = true }` replaced by the concrete version or a
sibling path, the `[dev-dependencies]` dropped, and a `[workspace]` file so
cargo does not walk up looking for one. The scaffolded `Cargo.toml` reads
`path = "../node_modules/@kromatv/sdk/rust/kroma"`, so one `bun install`
delivers both halves at one version.

The closure a module links is `kroma`, `kroma-macros`, `kroma-module-sdk`,
`kroma-module-runtime`, `kroma-module-host`, `kroma-module-manifest`,
`kroma-module-macros`, `kroma-module-wire`, `kroma-media`, `kv1`, `kv1-sound`,
`kv1-subtitles`, `kroma-sqlite`, `kroma-sqlite-guest`, `kroma-http`,
`kroma-i18n`, `kroma-primitives`, `kroma-testing`.

Four more ride along for `kroma audit`, which starts a module the way the
server does: `kroma-module-audit`, `kroma-module-supervisor`, `kroma-wasm-host`
and `kroma-egress`. No module links them. Cargo builds them on the author's
machine the first time `kroma audit` runs, wasmtime included, into the module's
own target directory, with optimisations: the host compiles each component it
starts, and without them that takes many times longer. `kroma test --component`
builds `kroma-wasm-test-runner` the same way, on the same host and in the same
directory.

The last three are the core's own: `kroma-domain` (its shapes), `kroma-db` (its
schema and the queries over it) and `kroma-requests` (the request and monitoring
workflows). A module needs none of them to run on a server. What the two agree on
is `kroma-module-wire` (the JSON both sides exchange) and `kroma-sqlite` (the WAL
pool, the SQLite authorizer behind a `storage` grant, and a module's own
migrations), which the server's crates re-export.

They ship for a module that reads the core database, behind three features of the
SDK that are off by default: `core` (a grant test then prepares against the real
tables), `domain` and `requests`. With them, a module such as acquisition or
torrents builds on the published package alone, at one version with the rest of
its SDK. They follow the core and promise nothing from one version to the next, so
a module that turns one on moves to a new SDK with more care.

Every crate a shipped crate depends on ships too: the stage step refuses a
dependency that is not in the closure.

`transcode` needs none of the three. `kroma-media` is reading and re-encoding one
input and nothing else: a module that holds a media file gets ffprobe, the HLS
engine and the per-request program over it without the database those used to
arrive with. The crate's own dependency list is what proves it:
`kroma-module-wire`, `kroma-module-host`, `kroma-primitives`, `kv1`, axum, tokio,
serde, tracing, time and walkdir. No `rusqlite`, so `cargo tree` on the SDK with
`transcode` alone finds no SQLite at all.

## The changelog is written from the titles

`CHANGELOG.md` in the package lists what each release changed for a module, and
`kroma upgrade` prints the part between two versions. Only what breaks is
written by hand, in the notes of the next section. For the rest, the
stage step reads the titles of the commits between the release tags, and keeps
a `feat`, a `fix` or a `perf` whose scope is `sdk`, `cli`, `kit` or `modules`.
A `!` after the scope puts it under Breaking. What no release holds yet is
listed under the release being prepared.

So the title of a pull request is what a module's author reads. Give it one of
those scopes when it changes something they can see, and say what changed for
them.

The step needs the history and the tags, and stops without them: a job that runs
it checks out with `fetch-depth: 0`.

## A break needs a note

`bun run ci sdk breaks` compares the staged package with the last release on npm
and stops on what a page would lose:

- a name that is gone from any `@kromatv/*` entry a page may import;
- a prop or an option that a part of `@kromatv/ui/kit` or `@kromatv/module-sdk`
  no longer has;
- a value one of them no longer takes, an icon that is gone included. A new icon
  is no break.

It installs both versions side by side and lets TypeScript compare them, one
question a line. TypeScript gives one reason for each export and each question,
so a second one can show once the first is gone.

Then keep what the page used, or write in
[`docs/modules/breaking-changes.md`](modules/breaking-changes.md) what breaks and
what to write instead, under the version being prepared. Name each thing the
check lists in backticks. The note goes in the changelog, so `kroma upgrade`
prints it. A name that is gone from the kit or from `@kromatv/core` is gone for
the modules already installed too, because a page draws with the packages of the
app that opens it. Where you can, mark it `@deprecated` for a release first.

A hotfix breaks nothing: on a pull request to a `release/X.Y` branch the check
compares with the last `X.Y` release, and a note does not help.

The check does not read the Rust crates. Building the modules is what tells
whether those still hold.

## A release is never removed

A module pins the SDK it builds with, so a release must stay installable for as
long as someone builds with it. Never run `npm unpublish` on `@kromatv/sdk`: npm
does not give a version number back, and refuses to remove a package others
depend on after 72 hours. For a release that should not be used, publish the
fix, then `npm deprecate` the bad version: it stays installable, and the install
prints why to move.

## The lane

```bash
bun run ci sdk stage --version 0.1.40        # dist/sdk/kromatv-sdk-<version>.tgz
bun run ci sdk breaks                        # what a page made for the last release would lose
bun run ci sdk smoke                         # scaffold a module from it alone, install, check, build
bun run ci npm publish dist/sdk/kromatv-sdk-<version>.tgz --tag canary --dry-run
```

`release.yml` runs stage and smoke on every push and uploads the tarball as the
`kroma-sdk` artifact. Its **npm packages** job then publishes that tarball:
`canary` when the candidate is a push to `main` and `latest` when a promotion
dispatches it at the new tag, through `bun run ci npm publish`, and waits for
npm to serve that version as `latest`.

## npm access: trusted publishing only

There is no `NPM_TOKEN` anywhere. The **npm packages** job authenticates to npm
with GitHub's OIDC token (`id-token: write`), which needs npm 11.5.1 or later:
it runs Node 24 and fails early if `npm --version` is older. The jobs that
install the workspace and build the tarballs have no such permission, so no
dependency's build code runs where a publish token can be asked for.

For each of `@kromatv/sdk` and `@kromatv/ui`, on npmjs.com open the package,
then Settings, Trusted publisher, GitHub Actions, and enter organization
`kromatv`, repository `kroma`, workflow filename `release.yml`, environment
`npm`. The job runs in that environment, on `main` and on a `v*` tag alone, so
npm refuses a run of a branch's copy of the workflow (`docs/ci.md`, Secrets).

`@kromatv/ui` does not exist on npm yet, and a trusted publisher can only be
attached to an existing package. Its first version is published by hand: stage
it (`bun run kit:stage --version X.Y.Z`), then `npm login` and
`npm publish packages/ui/dist/*.tgz --access public` from a machine with
publish rights on the `@kromatv` scope. Attach the trusted publisher afterwards.

## When a canary publishes

A `canary` is published only when the package's content changed. The command
fetches the tarball behind `<name>@canary`, hashes both, and skips the publish
when the hashes match, saying so in the log and the run summary. The hash is a
sha256 over every file's path and bytes in sorted path order, with
`package.json` parsed, stripped of `version` and re-serialised with sorted keys,
so the build-stamped version alone never makes a canary. A missing package or
tag counts as nothing published. Any other tag always publishes.
