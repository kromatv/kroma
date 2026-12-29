# Module reference

What a module is made of, and where the full reference of each part lives. The
APIs are documented where they are written, so this page points to those
references instead of copying them.

## The generated references

| Part | Where to read it |
| --- | --- |
| The Rust API: `Module`, `Ctx`, `User`, the route attributes, `Jobs`, `Events`, `kroma::testing` | the `kroma` crate's documentation: in the module's `server/` folder, run `cargo doc -p kroma --no-deps --open` |
| The page's API: `defineModule`, the hooks, the kit | the declarations in `node_modules/@kromatv/sdk/types/`, which your editor reads when you hover a name |
| The page's client for the module's routes | `ui/src/api.gen.ts`, written from the component; `cargo run -- --api` in `server/` prints the route table it comes from |
| `module.json` | its JSON Schema, named in its `$schema`, which an editor uses to complete and check the fields |
| A point contract, and the slots its definer opens | `points/<definer>.json`, with its own `$schema` |
| The core's points | [`server/crates/kroma/points/core.json`](../../server/crates/kroma/points/core.json), and `kroma::points` in the crate's documentation |
| The CLI | `bun run kroma --help`, and `bun run kroma <command> --help` for each command |

## The project

```
tv.acme.notes/
  module.json          the manifest
  server/              the component: a cargo workspace of its own
    src/lib.rs         the type implementing kroma::Module
    src/main.rs        kroma::main!(...), the component's whole main
  ui/src/module.tsx    the page's entry, if the module has a page
  ui/src/api.gen.ts    the page's client, written by kroma
  locales/             en.json, fr.json, or one folder per language
  migrations/          the schema of the module's own database, if it has one
  points/              the contracts of the points it speaks
  audit.json           what kroma audit asks of it
  icon.svg             drawn in the icon studio, or by any tool
  package.json         the page's dependencies: @kromatv/sdk
  README.md
```

`ui/`, `locales/` and `package.json` travel together. A module with no page has
none of them: 7 of the 21 first-party modules have a page. A module with no
`src/main.rs` and no `[[bin]]` is a library module: a manifest and Rust code
that other modules link, with no component. `tv.kroma.scene`, the
release-name parser, is one.

## The crate

The component is a type implementing `kroma::Module`. Every method has a
default, so a module writes only what it has:

| Method | What it gives the host | Guide |
| --- | --- | --- |
| `routes` | the routes under `/api/module/<id>/` | [Routes](routes.md) |
| `reads` | the paths of the `GET` routes answered while its one instance is busy | [Instances](runtime.md#instances) |
| `points` | the `/_port` routes answering the points it contributes | [Points](points.md) |
| `jobs`, `events` | its scheduled jobs and the bus topics it takes | [Jobs and events](jobs-and-events.md) |
| `state` | the one value it keeps while it runs, reached with `ctx.state` | [Routes](routes.md#keep-state-between-calls) |
| `migrations`, `steps` | the schema of its own database | [Store data](storage.md) |
| `on_enable`, `on_disable` | what runs when the module is enabled and disabled | [How a module runs](runtime.md#when-the-hooks-run) |

Its component's whole `main`, in `src/main.rs`, is one line:

```rust
kroma::main!(kroma_notes::Notes);
```

The module's id and version are the ones `module.json` names. Code that
reports them reads `kroma::id!()` and `kroma::version!()`, never
`CARGO_PKG_VERSION`.

The crate depends on `kroma` alone, never on the core's crates. `kroma`
re-exports what a module may reach: axum, tokio, serde, serde_json, anyhow,
tracing, `kroma::http`, `kroma::host`, `kroma::i18n`, the database helpers
(`kroma::db`) and, in tests, `kroma::testing`:

```toml
[dependencies]
kroma = { path = "../node_modules/@kromatv/sdk/rust/kroma" }
serde = { version = "1", features = ["derive"] }

[dev-dependencies]
kroma = { path = "../node_modules/@kromatv/sdk/rust/kroma", features = ["testing"] }
```

`serde` is named because its derive writes code that names that crate.
`kroma` has five features:

- `storage`, for a module that declares a database;
- `testing`, for the tests, which brings `storage` with it;
- `transcode`, for `kroma::media`, which reads and encodes one media input;
- `peer-keys`, for a module that trusts a device by the key its certificate
  carries; see [How a module runs](runtime.md#a-device-with-its-own-certificate).
- `lan-notices`, for a module that finds a device by what it announces on the
  network; see [How a module runs](runtime.md#a-device-that-only-announces-itself).

Built for any target but `wasm32-wasip2`, the crate still compiles, so its
tests run on your computer, but the module refuses to start. Run with
`--api`, it prints its route table as JSON.

The SDK carries no description of what a module is for. A module reaches
another through a point name and the contract its definer publishes; see
[Points](points.md).

## The CLI

| Command | What it does |
| --- | --- |
| `create [dir]` | Scaffold a module, under `modules/` in a repository that holds several. `--yes` takes every default; `--kind full`, `server` or `ui`; `--storage`. |
| `init [dir]` | Start a repository that holds [several modules](publishing.md#several-modules-in-one-repository). |
| `login [server]` | Sign in once with a code approved in a browser. `--email` and `--password` sign in with a password; `--no-browser`. |
| `dev [dir]` | Build, install, and install again on every save; see [Iterate on a server](dev-loop.md). `--server`, `--token`. |
| `icon [dir]` | Open the icon studio on the module's `icon.svg`, or change it with options; see [Draw the module's icon](icon.md). `--search`, `--no-open`. |
| `check [dirs]` | Validate the manifest, its `ui` and the migration lock, write the page's client and slot types, typecheck the page, and run clippy for the computer and for `wasm32-wasip2`. `--fix` locks new migrations; `--no-rust`, `--no-ts`. |
| `build [dirs]` | Pack the `.kmod` into `dist/modules`. `--out`, `--debug`. |
| `audit [dirs]` | Start the module alone and list what it attempted; see [Audit a module](audit.md). `--json`. |
| `i18n` | The module's translations; see [Translate a module](strings.md). |
| `install [id]` | Upload a packed bundle to a server. `--file`, `--from`, `--server`, `--token`. |
| `serve` / `registry` | Serve the packed bundles as a live registry, or write them as a static one; see [Publish a module](publishing.md). |
| `stamp [dirs]` | Build every module at the version its release takes, from what the repository publishes. `--published`, `--out`. |
| `release` | Decide which packed modules release on their own tags, against the live catalog. |
| `cargo` | Run one cargo command in every module workspace. |

With no folder given, `build`, `check` and `cargo` run over the module in the
current folder, or over every `modules/*` below it.

## The manifest

| Field | What it is | Guide |
| --- | --- | --- |
| `id` | a reverse-DNS id, lowercase, unique: `^[a-z0-9]+(?:\.[a-z0-9-]+)+$` | |
| `version` | semver; a changed bundle needs a new one | [Publish](publishing.md) |
| `name`, `description`, `tagline`, `translations` | what the Store shows | [Translate](strings.md#describe-the-module-in-the-store) |
| `author`, `license`, `repository`, `homepage`, `category` | who made it, under which licence, where its source is, and its shelf in the Store | [Publish](publishing.md#say-who-made-it) |
| `engines` | what the module needs from its host | [below](#engines) |
| `dependencies`, `optionalDependencies` | other modules, as `{ "<id>": "<range>" }` | [below](#dependencies) |
| `definesPoints`, `contributes`, `consumes` | the points it defines, answers and calls | [Points](points.md) |
| `storage` | its own database, and its slice of the core one | [Store data](storage.md) |
| `config` | its settings, drawn as a form by the admin | [Settings](settings.md) |
| `settings` | the core settings it reads and writes | [Settings](settings.md#reach-a-core-setting) |
| `notifications` | the kinds of notification it sends | [Notify people](notifications.md) |
| `permissions` | the network, files, programs and variables it reaches | [Module security](../module-security.md) |
| `component` | `instances`, `memoryMib` and `cpuSeconds` | [How a module runs](runtime.md#limits) |
| `helpers` | the pinned builds of the programs it runs | [How a module runs](runtime.md#helpers) |
| `feRemote` | the page's entry, `{ "module": "./remoteEntry.js" }` | [Build the page](frontend.md) |
| `ui` | the places it fills, by slot name: a panel its page draws in a page of the app or of another module, or the actions it adds to a title's menu | [Fill a place in the app](frontend.md#fill-a-place-in-the-app), [Open a place for other modules](frontend.md#open-a-place-for-other-modules), [Add an action to a title](actions.md) |

`kroma check` refuses an `id` or a `version` that breaks these rules, and
`kroma release` one it cannot order against what is published.

### Engines

`engines.server` is the lowest server the module runs on, such as
`">=0.1.39"`. The server checks it when it installs the module and each time it
starts it, so a bundle that is too new fails with a clear message instead of
errors on its routes. The floor names a released server or the one being
prepared (the version of your SDK, or of `server/Cargo.toml` in the KROMA
repository), never a later one, which no server could run: `kroma check` and
`kroma release` refuse it. A canary build is a prerelease of the release being
prepared, so a floor of `0.1.39` already covers the `0.1.39-canary` servers.

The two others are written by `kroma build`, for a module whose server floor
is `0.1.40` or later, and `kroma check` refuses them written by hand:

- `engines.host` is the `kroma:module` interface the component imports. The
  server reads it from the component at install and at start, and refuses one
  built for an interface it does not implement, by name. Recording it lets a
  Store judge a version before it downloads it.
- `engines.core` is, for a module with a `storage.core` grant, the newest core
  schema version that changed a table the grant names, read from
  [`table_versions.json`](../../server/crates/kroma-db/src/schema/table_versions.json).
  A floor cannot name it, because every canary of a release reports the same
  version. A server whose core schema is older refuses the module, and the
  Store offers the newest version it runs. A server that later drops or alters
  a column, or rewrites data, in a table the grant names refuses a module built
  before that step, by table, until it is rebuilt. Adding a column or an index
  breaks no module, so name the columns you select and insert.

### Dependencies

- `dependencies` must be installed. The server enforces it, and the Store's
  install plan installs a missing one. An automatic or batch update that would
  bring one waits for the operator.
- `optionalDependencies` start first when they are there, and are not
  required.
- Prefer a `consumes` entry to a module id: it says what has to happen, not
  who has to do it.

## The build

`kroma build` compiles the crate's binary, `src/main.rs` or its first
`[[bin]]`, for `wasm32-wasip2` with the `release-kmod` profile: release, thin
LTO, stripped, and `panic = "abort"`, so a panic loses that instance and the
next call gets a new one. It passes the profile to cargo itself, so the crate
declares none. The project's `rust-toolchain.toml` installs the target.

Cargo features the bundle needs go in `Cargo.toml`, not on the command line,
because `kroma build` reads them there:

```toml
[package.metadata.kmod]
features = ["local"]
```

## Inside the KROMA repository

A checkout of KROMA can hold a module too, on its own crates and packages
instead of the published ones. Use it to try a change to the SDK before it is
released: git ignores the folder (not the lines it adds to `bun.lock`, which stay
out of your commit), and the official modules are in
[kromatv/modules](https://github.com/kromatv/modules). It is written the same
way, with these differences:

- Every command is `bun run kroma`, run from the repository root with the
  module's folder: `bun run kroma dev modules/tv.acme.notes`.
  `bun run kroma create` puts a new module under `modules/`.
- The crates are path dependencies on `../../../server/crates/`, and the page
  depends on `@kromatv/module-sdk` and `@kromatv/ui` from the workspace.
- Each module is a cargo workspace of its own, with its own `Cargo.lock`, so
  `cd modules/tv.acme.notes/server && cargo build` builds it as any crate.
- Every module shares one build folder, `target/kmod`, so the dependencies
  they have in common compile once. Cargo locks it, so module builds run one
  after another.

Code that several modules compute with, and that cannot be a call through the
core, is an ordinary crate its users link: in kromatv/modules,
[`modules/lib/naming`](https://github.com/kromatv/modules/tree/main/modules/lib/naming)
holds the naming engine, `kroma-naming`, and the release parser `kroma-scene` is
the library module `tv.kroma.scene`. A function called once per imported file or
once per scored release cannot be a round trip through the core.

A module written on `kroma-module-sdk`'s `ServerModule<S>` and `module_main!`,
before the `kroma` crate, still builds and runs. It turns on `storage` on both
`kroma-module-sdk` and `kroma-module-runtime`.
