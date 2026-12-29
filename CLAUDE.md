# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# KROMA

Self-hosted, direct-play media stack: a Rust server (axum + SQLite + modules run
as WebAssembly components) and a Bun workspace monorepo of web, TV, mobile and desktop clients
sharing one universal component library.

See [`README.md`](README.md) for the product overview, [`ARCHITECTURE.md`](ARCHITECTURE.md)
for the structural north-star, and [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup.

## Read before writing code

- [`CODE_STYLE.md`](CODE_STYLE.md) for how code is written here. **The default is no
  comment.** Document exported API only; never private functions or fields. The one
  exception is a kit component's props, which are its public API.
  Never narrate your work in a source file.
- [`CONVENTIONS.md`](CONVENTIONS.md) for cross-file house rules (zod at trust
  boundaries, where secrets live, the values that are never written raw).
- [`packages/ui/src/components/README.md`](packages/ui/src/components/README.md) for
  the component hierarchy: the six levels, what earns a place at each, and the
  three doors out of the kit.
- [`packages/ui/src/components/DESIGN.md`](packages/ui/src/components/DESIGN.md) for
  **how a component's API is shaped**: the part vocabulary, when a `data` prop
  beats children, the controlled/uncontrolled signature, prop naming, and what
  `asChild` means here (`<Slot>`, with a written-down merge). Read it before
  adding a component or changing one's props.
- [`packages/ui/src/components/SCREENS.md`](packages/ui/src/components/SCREENS.md) for
  **how a screen is laid out**: what gets a card, which button goes where, how a form
  and a setting are written, what a long text does. Read it before changing a screen.
- [`modules/README.md`](modules/README.md) for authoring a module.
- [`docs/feature-flags.md`](docs/feature-flags.md) for putting a feature behind a
  switch the owner holds: `bun run flags new` declares it everywhere, `useFlag` and
  `flags::is_on` ask for it.
- [`docs/command-menu.md`](docs/command-menu.md) for adding a page or an action to the
  web client's `⌘K` / `Ctrl+K` menu.
- [`docs/tv-pairing.md`](docs/tv-pairing.md) for the three roads a television
  takes to an account, what "the same network" means, and which shells can hear
  a television on the link rather than being told about it.
- [`docs/writing-docs.md`](docs/writing-docs.md) for how the setup guides in
  [`docs/setup/`](docs/setup/README.md) are written, and how the website renders
  the same files at kroma.tv/docs. A change to a screen, a setting or a default
  they describe updates them in the same pull request.
- [`docs/performance.md`](docs/performance.md) for what the server measures
  about itself (every request, job, SQL statement and instrumented function),
  how to put a function or a call in the reports, the export a model can read,
  and the CI test that fails a route running one statement per title.
- [`docs/ui-performance.md`](docs/ui-performance.md) for `bun run perf:ui`, which
  says what each component of the kit costs on a desktop, a phone and a
  television, and what a branch changed, and for `bun run perf:build`, the same
  for the web client's build, first page and hot reload.
- [`docs/direct-connection.md`](docs/direct-connection.md) for the route a
  signed-in client takes straight to its server, on the same network or at its
  public address, what proves it is the same server, and what each shell does
  with it.
- [`docs/relay.md`](docs/relay.md) for the KROMA+ relay: how a visitor reaches a
  server through it, what it may learn, its limits and how to run one. It is the
  other half of [`docs/kroma-plus.md`](docs/kroma-plus.md), the licence.
- [`docs/cryptography.md`](docs/cryptography.md) for every place the code uses
  cryptography, which of them a quantum computer would break, the TLS
  provider a new endpoint or client goes through, and the rule for a relay: it
  carries what it cannot read, sealed with `kroma-seal` and `@kromatv/seal`.
- [`docs/kroma-plus.md`](docs/kroma-plus.md) for the KROMA+ licence: what the
  server, the licence service and the relay each hold, the pass between them,
  and what none of them may learn.
- [`docs/tv-simulators.md`](docs/tv-simulators.md) for running the native TV app
  on a simulated Samsung or LG television, on a Mac or on a Linux computer with
  no display, with the remote, screenshots and real video.
- [`docs/third-party-licenses.md`](docs/third-party-licenses.md) for how each
  build lists the third-party code it ships, what to do when a crate has no
  license text, and the `third-party.json` a vendored font or sound needs.
- [`docs/inspecting-a-screen.md`](docs/inspecting-a-screen.md) for reading
  what the kit has on screen, by component name, with each box and the focus:
  `await __KROMA_UI__.screenText()` in any page, and the two admin routes that
  ask a signed-in television over its event socket. Read the screen this way
  before changing code to fix what it shows. `__KROMA_UI__.act()` changes what
  a control holds, by the ref the text gives it. In a Chrome with WebMCP on,
  the page offers the same as three WebMCP tools: `read_screen`,
  `list_controls` and `change_controls`.

## Checks

These are the CI hard gates (`.github/workflows/ci.yml`, see
[`docs/ci.md`](docs/ci.md)):

```bash
bun run typecheck        # every TS workspace (= `bun run ci typecheck`, a bounded pool of `bun check`)
bun run test             # vitest (web + native, each shared and isolated)
bun run check            # oxlint with types + the Sonar mirror + the lint debt list + `bun fmt --check`  (check:fix to write)
bun run ci rust clippy   # server workspace + every module workspace
bun run ci rust test     # the same, under coverage (cargo llvm-cov)
bun run modules:test:wasm  # every module's tests again, each one a component
```

`bun run ci <command>` is `packages/ci-tools`, the CLI every workflow step
runs; `bun run ci lanes --json` tells you which jobs a branch will trigger.
The Rust commands walk the module workspaces too: modules are separate cargo
workspaces, so `--workspace` from `server/` does not reach them (see below).
`cargo clippy --workspace --all-targets` and `cargo test --workspace` in
`server/` are still the quick local loop for the server alone.

`bun run i18n check` (catalog rules, stable languages complete, locks current)
runs inside `bun run test`. `bun run i18n` alone prints how far every language
has come.

`bun run modules:check` (`kroma check` over every module: manifests valid,
frontends typed, clippy clean) and `bun run deadcode` (knip) are **not** wired
into any workflow today. Run them by hand after touching a module.

`bun run quality:gates` is the merge gate the `Quality gate` job runs on a pull
request: CRAP below 10, the Rust size limits and no new structural duplicate,
judged on the functions the branch touched. Run it before a push; it needs
`bun run quality:setup` once and reads the coverage on disk.
`bun run quality:mutate --changed` mutates the lines the branch changed and
fails on a mutant the tests miss; run it before a push too.
`bun run quality:report` and `bun run quality:mutate <path>` measure the
whole tree and are a report: see [`docs/quality.md`](docs/quality.md).

Rust is pinned by `rust-toolchain.toml` (1.101.0, with clippy + rustfmt), and
every manifest's `rust-version` floor is that same 1.101. `cargo fmt --check` is
non-blocking: the codebase uses a custom import grouping, so do not reformat
files wholesale.

## Running things

```bash
bun install
bun run dev              # server:watch (:4040) + web (:3000) + tizen shell (:5174)
bun run dev:webonly      # server + web only
bun run dev:web          # web alone (Vite proxies /api -> :4040)
bun run dev:tizen        # :5174   Samsung   (arrow keys + Enter act as the remote)
bun run dev:webos        # :5175   LG
bun run simulate:tizen   # the native TV app on a simulated Samsung TV, signed in
bun run simulate:webos   # the same on a simulated LG TV
bun run dev:kit          # design-system workbench
bun run server           # cargo run  (no feature flags: the ML backends are the
                         # whisper and vector modules' own build choice)
```

With no media configured the server seeds demo titles. Point it at real files with
`KROMA_MEDIA_DIRS=/path/to/media`. Full env-var table in
[`server/README.md`](server/README.md); `RUST_LOG=debug` for logs.

Every root script is `<verb>:<target>` (`dev:` / `build:` / `deploy:` / `kit:`);
`bun run` with no argument lists them all. Anything targeting one workspace is
`bun run --filter '@kromatv/<name>' <script>`.

### Running a single test

`bun run test` is `vitest run` over the whole repo. To narrow:

```bash
bun run test packages/core/src/hevc.test.ts        # one file
bun run test --project 'web*' -t 'rejects a range' # one test name, one universe
cd server && cargo test -p kroma-scene             # one Rust crate
cd server && cargo test --workspace parse_episode  # one Rust test filter
```

There are **two module-resolution universes**, so two kinds of vitest project:
`web` (`.web.*` files win, mirrors the shells' Vite config) and `native`
(Metro precedence, plain file wins). A test that must run under Metro resolution is
named `*.native.test.ts`; the include globs are derived from the web list so the two
cannot drift. A `.test.tsx` has a page to draw on (jsdom); a `.test.ts` runs in
`node`, and one that needs a DOM opts in with `// @vitest-environment jsdom`.

Each universe is four projects, `web`, `web-page` for the `.test.tsx`, and the
`-isolated` half of each. The first two share one module graph per worker
(`isolate: false`), which is what makes the suite fast; a file that calls
`vi.mock` or `vi.doMock`, or imports a `*.fixture` that does, would leak its
mock into the next file, so `vitest.config.ts` moves it to the isolated half on
its own.
`vitest.setup.ts` starts every test clean (timers, spies, stubbed globals and
env, what was rendered, web storage, a pending touch, the window's size, the
`<link>`s of the head), so a test cleans none of that up. It cannot empty
`document.head`, where react-native-web keeps its rules for the whole worker, so
a test removes only the elements it added there. `--project 'web*'` selects all four.

## Architecture

### Server (Rust): layered, compiler-enforced

`server/` is a cargo workspace. The layers are crates, so the inward-only dependency
rule is enforced by the compiler, not by a CI grep.

```
server/
  src/            kroma-server BINARY: main.rs + api/ (router + handlers only)
  crates/
    kroma-domain      entities + pure rules: serde ONLY, no axum/rusqlite/reqwest
    kroma-primitives  timestamps · short hashes · random tokens
    kroma-copy        comparing, copying and filling memory, in place of musl's
    kroma-config      env-parsed Config
    kroma-sqlite      the WAL pool, the storage grant, a module's migrations
    kroma-db          all SQL on top of it, one shared Pool
    kroma-engine      infra + services + state + model, the business logic
    kroma-media       ffprobe · the ffmpeg budget · the HLS engine and the
                      per-request program over it. No db, no domain, so the
                      published SDK carries it and a module transcodes too
    kv1               a film repackaged in this process, read by its index:
                      Matroska and MP4 in, fragmented MP4 out, no ffmpeg
    kv1-sound         the sounds of a film made into stereo AAC
    kv1-subtitles     its subtitles made into WebVTT and PNG files
    kroma-requests    the request and monitoring workflows, with no engine
                      under them, so the acquisition component runs them
    kroma-http kroma-i18n kroma-push kroma-egress
    kroma-tls         the HTTPS listener's certificates: its own for the house,
                      one an authority signed for the public address
    kroma-module-*    the module host: manifest, macros, sdk, runtime,
                      host, supervisor, store, wire. It carries the
                      MECHANISM and never the meaning: nothing here names a
                      module's domain (see docs/module-plugin-model.md)
    kroma-pass        what KROMA+ signs and checks: passes, challenges, reports
    kroma-tunnel      a server's connections to a KROMA+ relay
    kroma-relay       the relay itself, a BINARY of its own, not in the server
    kroma-wasm-host   wasmtime and the WIT world every module is built against
    kroma-sqlite-guest  rusqlite's API for a component; the host runs each statement
modules/<id>/       NOT in this workspace, see below
modules/lib/        shared Rust libraries, not modules: naming, weights (and scene, in its own dir)
```

A module links a strict subset: `kroma-module-{sdk,runtime,host,manifest,
macros,wire}`, `kroma-sqlite`, `kroma-http`, `kroma-primitives`,
`kroma-testing`. A module that reads the core database may go further through
three features of the SDK, off by default: `core` and `domain` link `kroma-db` and
`kroma-domain`, which build for wasm, and `requests` links `kroma-requests`. The
published SDK carries them, with no promise from one version to the next. What a
module and the server agree on lives in `kroma-module-wire` (the JSON) and
`kroma-sqlite` (the pool), and the core crates re-export both.

`api/` translates HTTP↔services and holds no business logic; `main.rs` and the
engine's `state.rs` are the only composition points. Integration tests live beside
the handlers as `src/api/it_*.rs`.

### Modules are WebAssembly components

KROMA's core is playback + catalog; everything else (downloads, indexers,
acquisition, VPN, whisper, vector, mDNS, remote, scene, trailers) is a **module** with a
reverse-DNS id like `tv.kroma.torrents`.

No module is a dependency of the server binary, and no crate under `server/`
names a module's domain in a type, trait or function. A module reaches a peer by
asking the host which modules answer a POINT name and speaking the JSON its
contract describes. The definer writes the contract in `points/<definer>.json`
and each side owns its pinned copy of the contract, because the two ends ship on
separate tags; `kroma point add|sync` pins and refreshes a copy and `kroma check`
fails a copy that drifted or a breaking change with no new major.

A point is named by whoever defines it: a module writes `definesPoints` for what
it invents (`<its id>/<local name>`), `contributes` for what it answers, and
`consumes` for what it calls. The eight the CORE calls, `acquisition`,
`transcriber`, `embedder`, `network`, `network-policy`, `trailer`, `importer`
and `home-row`, are bare because the core has no manifest to define one in and nothing else may;
their contract is `server/crates/kroma/points/core.json`. See [`docs/module-plugin-model.md`](docs/module-plugin-model.md)
for the model and what is still missing from it, and
[`modules/README.md`](modules/README.md#calling-another-module) for how to write
one end.

Nothing is compiled into the server: this is the zero-module base build. Every
first-party module ships as an installable `.kmod` (a zstd bundle of
`module.json`, `module.wasm`, the icon, `locales/` and `fe/`, the frontend the
web client loads at runtime), built once for `wasm32-wasip2`: one bundle for
every platform. `kroma-module-supervisor` scans `<data>/installed/*`, runs each enabled
module as a component inside the server (wasmtime, `kroma-wasm-host`), serves it
on a Unix socket under `<data>/run`, and reverse-proxies `/api/module/<id>/*` to
it. A component reaches the core's token-authed `/api/_host/*` API
(settings/events/jobs/session) and its peers only through its `host-api` import,
on `<data>/run/host.sock`, and the network, files and programs only through the
host imports its `permissions` grant (see
[`docs/module-security.md`](docs/module-security.md)). A server refuses a bundle
whose manifest schema is not 3 or that carries a native `module` binary. A
database is a **declared capability**, not something every module gets: a module
with no `storage` in its `module.json` has none, and one that has it gets its own
file plus whatever slice of the core database it declared, both held by the host,
the slice enforced per connection by SQLite's authorizer. See
[`docs/modules-as-kmod.md`](docs/modules-as-kmod.md) and
[`modules/README.md`](modules/README.md#storage).

Modules release **independently of the server**, each on its own tag
`<module-id>@<version>`, from kromatv/modules and its `release.yml`. **The release
stamps the version, so a change to a module bumps nothing by hand**: `kroma
stamp` builds each module at its published version, and one whose bundle bytes
moved takes the next version from the squash titles that touched it since its
tag (below 1.0 a breaking change bumps the minor, anything else the patch).
`module.json` keeps an earlier version in git; write a later one there only to
force it (a 1.0, or a floor a peer's `dependencies` must reach).

**Each module at `modules/<id>` is its own cargo workspace** (explicit package
metadata, its own `Cargo.lock`, its own `release-kmod` profile), so it builds and
tests standalone (`cd modules/<id>/server && cargo build`). Cargo members must be
hierarchically below their workspace root, which is exactly why modules cannot be
members of `server/`. A module reaches the server's crates as path deps across
the workspace boundary, which cargo *does* allow, and the server links no module.

Consequences worth knowing: features are **bare** (`--features local`, never
`kroma-whisper/local`, inside its own single-package workspace that names a
dependency); one `cargo build` cannot select every module, so
`bun run kroma build` runs one per module for `wasm32-wasip2` against a shared
`CARGO_TARGET_DIR` (`target/kmod`); and any container that builds the server or a
module must mount the **whole repo**, not `server/`.

Every module chore is the `kroma` CLI (`packages/cli`; `bun run kroma
<command>` here). A module written outside this repository is the same
project: `bunx @kromatv/sdk create`, depending on the one public npm package `@kromatv/sdk`
(the SDK and the kit as declarations only, the Rust crates it links, and the
CLI), assembled at release time from the private workspace packages
(`docs/module-sdk-publishing.md`).

```bash
bun run kroma create tv.kroma.notes   # scaffold under modules/
bun run kroma check                   # manifests, frontend types, clippy
bun run kroma audit                   # each module alone: what it attempts vs declares
bun run kroma build                   # every .kmod into dist/modules
bun run kroma dev modules/tv.kroma.notes  # install on a server, rebuild on save
bun run kroma icon modules/tv.kroma.notes  # draw its icon in the browser
bun run kroma stamp                   # every .kmod at the version its release takes
bun run kroma release --dry-run --repo <owner/repo>   # CI's publish verdict
```

A module's frontend is a bundle the web client loads at runtime. It takes
`react`, `@kromatv/ui`, `@kromatv/module-sdk`, `@kromatv/core`, `@kromatv/client` and
the query cache from the host (`SHARED_MODULES` in `@kromatv/module-sdk`), so a
page renders inside the host's theme with one React on the page; nothing in
`clients/web` names a module.

Modules install from **registries**: one pinned official catalog plus any the
operator adds under Admin → Modules → Registries. Official always wins an id
clash, an added catalog must be https, and every artifact is sha256-verified
before it is unpacked. See [`docs/module-registries.md`](docs/module-registries.md).

### Frontend: one component library, thin shells

Three workspace roots, and the split is what each one is FOR:

```
packages/  libraries, consumed by name and never by path
  client/   one KromaClient namespace per domain (src/api/<domain>/), whose zod
            schemas ARE the wire types; the transport and events in src/core/
  core/     the rules on top of the client: HEVC detection, direct-play, i18n,
            remote map. It re-exports nothing
  ui/       @kromatv/ui: the design system, authored against React Native
  tv/       the whole 10-foot experience (spatial focus nav, home, detail, player)
  app/      the phone, tablet and desktop screens the web and mobile shells share
  workbench the component atelier + the story SDK the kit's stories are written in
  bundler   the shared Vite/Metro pipeline (rnw, mdx, shell, props-docs, site)
  kromies   the mascots as a live React Three Fiber component
  site-kit site-meta module-sdk cli push-relay ...
clients/   the product's shells, thin: web · tizen · webos · tv-web · tv-native ·
           mobile · desktop (Tauri+mpv) · synology · tv-build + expo-build (pipelines)
apps/      the web properties, deployed to Cloudflare unless their line says otherwise
  demo/     @kromatv/demo: demo.kroma.tv, the TV app, the web app and the admin, each
            visitor on a throwaway copy of the released server (Cloudflare Containers)
  www/      @kromatv/site: kroma.tv, prerendered marketing + blog
  kit/      @kromatv/kit: the workbench, as a site and as a phone/TV app
  modules/  @kromatv/modules-site: the official .kmod catalog
  packages/ @kromatv/package-source: the release listing DSM downloads from
  lingua/   @kromatv/lingua: lingua.kroma.tv, translate the catalogs and send
            each contributor's edits as a pull request (`lingua.json` at the root)
  status/   @kromatv/status: status.kroma.tv, how every service is, from the two
            watchers in packages/status-watch. On GitHub Pages, not on Cloudflare
  open/     @kromatv/open: open.kroma.tv, the address of the links that open in the
            app, whichever server they lead to
```

A client ships the product; an app is a website about it. The two never import
each other, and both reach a library by its `@kromatv/*` name.

- `@kromatv/ui` is authored **against React Native** and renders natively on Apple TV /
  Android TV / iOS / Android, and through **react-native-web** on Tizen, webOS, the
  Tauri desktop shell and the web client. Components are consumed as source: no
  build step; `react`/`react-native` are peer deps. One component per file,
  kebab-case, named after its export; every component is a folder holding its code,
  story, demos and tests. Six levels, each knowing only the ones below it:
  `src/core/tokens/` → `src/components/{atoms,molecules,organisms,templates}/`.
  **Pages are not in the kit**: they live in `packages/tv/src/features/*` and
  `clients/*/src`. See `packages/ui/src/components/README.md`.
- **Components are composed, not configured.** A component that is a set of
  parts exposes them by name in Radix's shape (`<ChoiceList.Root>` /
  `.Item` / `.Label`), with the Root owning state, semantics and behaviour.
  **A face a part exists for is never also a prop**: there is one spelling and it
  is the part. `icon` stays a prop, and so does a name nothing draws.
  Two rules Radix does not have to carry: the **whole row is the control** (one
  D-pad stop, a pointer-sized hit area), so indicators are non-pressable faces;
  and a control's shape comes from the one shell table in `lib/field/field-shell`,
  never from its own paddings.
- **One code, every device.** Nothing in `packages/ui/src/components` or
  `packages/tv/src` branches on the platform: no `WEB ?`, no `Platform.OS`, no
  `.web.*` / `.ios.*` / `.native.*` twin. The engine (`packages/ui/src/core`,
  `packages/ui/src/lib`) owns every platform difference behind a primitive, so
  the developer writes one code path and it renders right everywhere.
  `kroma/no-platform-branch` enforces it.
- **Clients stay thin.** UI belongs in `@kromatv/ui`, logic in `@kromatv/core`, the TV
  experience in `@kromatv/tv`, the screens the web and the phone both draw in
  `@kromatv/app`. Write platform code once.
- `clients/web/src`, `packages/tv/src`, `packages/admin/src` and `packages/app/src` are
  **feature-sliced**
  (`features/{catalog,playback,accounts,admin,…}` + `shared/` + `app`/`routes`).
  Dependency rule: `routes → app → features/* → shared/* → @kromatv/ui →
  @kromatv/core → @kromatv/client`. A feature **must not import a sibling
  feature**: lift shared code to `shared/`, and put what composes several
  features (the web sidebar, the TV shell) in `app/`.
- **Three doors, and each thing is behind exactly one.** Nothing re-exports
  another, so the import path says where a symbol comes from:
  - `@kromatv/client/<domain>` — what one domain owns: its zod schemas, its ids,
    its response types. `ItemId` is media's, `CastReceiver` is cast's.
  - `@kromatv/client` — what no single domain owns: `KromaClient`, the transport,
    the session store, and the ids two domains share (`DeviceId` names a
    television on the cast roster AND on a handoff beacon).
  - `@kromatv/core` — what is not a wire type at all: the rules built on top,
    and shapes derived from one (`DiscoveredTv` extends the handoff domain's
    `HandoffDevice` with fields the server never sends).

  Wire types are never hand-redefined; adding or changing a payload means
  editing the zod schema in `packages/client/src/api/<domain>/`. Nothing lists
  the domains: the package's `exports` maps `./*` onto `src/api/*/index.ts`, so
  **adding a domain is adding a folder**.
- Subpath imports: `#ui/*`, `#tv/*`, `#web/*` (see `tsconfig.base.json`).
- Design tokens live in TypeScript only. `kromaUI()` (`@kromatv/ui/vite`) expands
  `@import "@kromatv/ui/css"` into them at build time, so there is no generated CSS
  to commit and nothing to keep in step.
- Static style declarations (`styles()`, `sv()`) compile ahead of time on the
  browser targets: `kromaUI()`'s `kroma-atomic` plugin emits atomic classes into
  the token sheet and rewrites the call site (StyleX's shape, react-native-web's
  compiler). React Native resolves at runtime as before. See
  `packages/ui/src/core/atomic/README.md`, including what the engine's pure
  core owes the plugin (Node loads it natively).
- `react-native` is aliased repo-wide to `react-native-tvos` via root `overrides`
  **and** a root dependency: both entries are load-bearing (the long comment in
  `package.json` explains why); do not "clean them up".

### TV shells

Each shell is driven by its `tv.target.ts` (platform, dev port, engine floors)
through the shared pipeline in [`packages/bundler/src/shell/shell.ts`](packages/bundler/src/shell/shell.ts).
webOS additionally ships a **legacy tier** (ES2015 + flattened CSS,
runtime-gated) for Chromium 53–94 TVs; `build:webos` runs a compat guard that fails
the build on anything a legacy engine cannot parse.

## Conventions worth knowing up front

- **File size:** hard-split files > 300 LOC; split 200–300 only at a natural seam.
  Cut at a domain/layer seam, never at an arbitrary line. Generated, vendored,
  locale-JSON and irreducible-adapter files are exempt.
- **Code limits are lint errors** ([`CONVENTIONS.md`](CONVENTIONS.md#code-limits-are-lint-errors)):
  30 lines per function, 3 parameters, complexity 8, nesting 3, braces on every
  body, no boolean flag parameter, no `as`, no `!`, no floating promise. New code
  meets all of them. Older code is held by a debt list that only shrinks: when you
  fix a finding in a listed file, run `bun run lint:debt --update` and commit it.
- **zod at every trust boundary**: HTTP bodies, stored blobs, third-party JSON,
  cross-process messages. No `typeof` chains, no `as Record<string, unknown>`.
  Bound the body size by hand *before* parsing.
- **Secrets never live in the server or the app**: the server's source is public and
  self-hosted, so anything Apple or Google issued to the published app lives in the
  relay Worker's secrets (`packages/push-relay/`).
- **An image in a PR or issue is a GitHub attachment.** `bun run shots:attach
  <file...>` uploads it with the gh CLI's token and prints the markdown (see
  [`packages/shots/README.md`](packages/shots/README.md#attaching-any-image)).
  Never commit an image, push a branch or create a release to host one.
- **English for code, comments, identifiers and commit messages.** User-facing copy
  is written in English, the source language, and kept complete in French.
  That is content, not code. No emoji in the product.
- Every user-visible string is a translation key. The core catalogs are one
  folder per language under `packages/core/src/locales/`, a file per namespace
  or a folder of files where one is split, and `i18n.json` beside them is the
  policy (source language `fr`, fallback, each language's stage). Write a new
  message in `fr` and `en`, then run `bun run i18n sync`; no other language has
  to change. Keys and their variables are typed from the `fr` files. See
  [`docs/i18n.md`](docs/i18n.md), and [`docs/translating.md`](docs/translating.md)
  for adding or translating a language. Modules ship their own
  `locales/{en,fr}.json`, resolved against the module's catalog first.
