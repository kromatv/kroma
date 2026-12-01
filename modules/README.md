# Modules

KROMA's core is playback + catalog. Everything else (downloads, indexers,
acquisition, VPN, transcription, embeddings, discovery, remote access,
trailers) is a module: a WebAssembly component with a reverse-DNS id
(`tv.kroma.torrents`) that the server installs, runs and reverse-proxies.

Modules are NOT compiled into the server: the base build carries none, and a
module reaches users as a `.kmod` bundle installed from Admin → Modules, either
from a registry or by upload. A module is written the same way inside this
repository (under `modules/`) and outside it (`bunx @kromatv/sdk create`, against the
public `kroma` package).

A module reaches the network, the filesystem and the core only through what it
declares. Read
[module security](../docs/module-security.md) for the permissions it declares and
how they are enforced, [networking](../docs/networking.md) for how its
connections are decided and recorded, and
[network modules](../docs/network-modules.md) to provide a network (a VPN, Tor)
or to sit in the decision path as middleware.

## Layout

Every module is one directory here, and its own cargo workspace: it builds
standalone, with its own `Cargo.lock`, outside the server tree:

```
modules/<id>/
  module.json      manifest: id, version, engines, dependencies, points, config
  server/          the Rust backend: a src/main.rs makes it a component
  ui/src/module.ts optional React frontend (a KromaModule: pages, nav, slots)
  locales/         optional en.json, fr.json (or en/, fr/), this module's own catalog
  package.json     with a frontend: its dependencies (@kromatv/module-sdk, @kromatv/ui)
  icon.svg
  README.md
```

`ui/`, `locales/` and `package.json` are optional and travel together: 5 of
the 13 first-party modules have a frontend.

## Build one

Every module chore is one `kroma` command (`packages/cli`). Inside this
repository it is `bun run kroma <command>`, from the root; a module of your own
gets it with the `@kromatv/sdk` package it depends on, as `bunx kroma <command>`.

```bash
bun run kroma build modules/tv.kroma.remote   # -> dist/modules/<id>.kmod (+ .sha256)
bun run kroma build                           # every module under modules/
bun run kroma check                           # manifests, frontend types, clippy
bun run kroma audit modules/tv.kroma.notes    # what it attempts, beside what it declares
cd modules/tv.kroma.remote/server && cargo build   # a normal standalone crate
```

`kroma build` compiles the crate's binary (its `src/main.rs`, or its first
`[[bin]]`) for `wasm32-wasip2` with the `release-kmod` profile, which it hands
cargo itself (release, thin LTO, stripped, `panic = "abort"`: a panic loses
that instance, and the next call gets a fresh one), builds the `ui/` into `fe/` (see
[Frontend](#frontend)), and packs `module.json` + `module.wasm` + the icon +
`fe/` + `locales/` into a zstd tarball. The same `<id>.kmod` installs on every
platform a server runs on. The repository's `rust-toolchain.toml` installs the
target, and so does the scaffold's.

Every module workspace shares one build directory (`target/kmod`), so the
dependency graph they have in common (axum, tokio, candle) compiles once rather
than once per module. Cargo holds an exclusive lock on it, so module builds run
in sequence.

Declare cargo features the bundle needs in the manifest, not on the command
line, because `kroma build` reads them:

```toml
[package.metadata.kmod]
features = ["local"]
```

A module with no binary, neither `src/main.rs` nor `[[bin]]`, is a *library module*: manifest + frontend only, no
component. Whatever uses it links its Rust code (`tv.kroma.scene`, the
release-name parser, is one).

### Iterating against a server

```bash
bun run kroma dev modules/tv.kroma.remote      # build, install, rebuild on every save
```

When nothing listens on `http://localhost:4040`, `kroma dev` starts a throwaway
server: an empty data folder holding the demo titles, and an owner account the
CLI creates and signs in with. It prints the address, the username and the
password once the server answers. Ctrl+C stops the server and deletes the
folder. The demo videos are the exception: the first run writes them in about
fifteen seconds and keeps them in `~/.cache/kroma/demo-media`, so a later server
answers in about a second.

Inside this repository the server is built from source with
`cargo build -p kroma-server`, which takes a few minutes the first time. An
author outside it gets the server from the published Docker image,
`ghcr.io/kromatv/kroma:stable`, the release their SDK comes from, which only
this machine can reach. `--server-bin <path>` (or `KROMA_SERVER_BIN`) runs a
binary you already have instead, and `--server-image` another image. The server
built from source serves no web client until `bun run build:web` has run;
`kroma dev` prints the `bun run dev:web` command to use until then.

A server you keep needs a login once, and is used as it is:

```bash
bun run kroma login http://localhost:4040      # once; approve the code in a browser
bun run kroma dev modules/tv.kroma.remote --server http://localhost:4040
```

`kroma login` prints a four-digit code and the page that approves it, and
opens that page when it can (`--no-browser` skips it). Approve the code there,
signed in as an account with `settings.manage`, and the CLI keeps the session
token in `~/.config/kroma/cli.json`. A script or CI signs in with a password
instead: `--email` and `--password`, or `KROMA_EMAIL` and `KROMA_PASSWORD`.

`kroma dev` uploads a debug build to the server and re-uploads whichever half
changed on every save: the server replaces the running module and keeps its
database. The server can be this machine or the NAS
(`--server http://kroma.local:4040`), and the bundle is the same for both.
`kroma install` uploads a `kroma build` bundle the same way.

The debug build is cargo's `dev` profile at `opt-level = 1` without debug info,
named `dev-kmod` and passed to cargo on the command line, so no `Cargo.toml`
declares it. The upload is marked as a dev install, and the server compiles it
with Winch, wasmtime's baseline compiler, instead of optimising it with
Cranelift. On a four-core machine a one-line Rust change reaches the server in
about two seconds: one for cargo, half a second for the compile. A save that
touches only a catalog or the icon keeps the compiled copy and takes
under half a second. The module runs slower than an installed one, which a dev
loop does not notice. Where Winch refuses a component, as it does for SIMD on an
x86 CPU without AVX, the server compiles it with Cranelift and says so in the
module's log. Any later install that is not a dev install compiles the module
again, optimised.

The frontend does not wait for an install. `kroma dev` also serves `ui/` with
Vite on `127.0.0.1`, and tells the server to hand your account, and only yours,
the module's entry from there instead of from the installed bundle. Reload the
page once after `kroma dev` prints `ui served live`; from then on a save under
`ui/src` swaps the module in the open page in about a third of a second, and nothing
is sent to the server. The swap remounts the module's pages, so their local
state starts over. A save in `locales/` or `module.json` still reinstalls, so
the server's copy keeps up, and the page gets it live too. When `kroma dev`
stops, the server forgets the entry, and the last UI is installed if the
installed copy lacks it. The browser has to run on the machine that runs
`kroma dev`; a server older than 0.1.39 does not load the entry, and there
every UI save rebuilds and installs.

## Write one

```bash
bun run kroma create tv.kroma.notes          # a few questions; lands in modules/
```

The scaffold is the layout above: a manifest, a page, a server crate with one
admin route, both locales, and the `package.json` that links the SDK. A module
that keeps a database also gets `migrations/0001_notes.sql`, already locked, read
by `kroma::migrations!()` (see
[Changing the module's own schema](#changing-the-modules-own-schema)). Outside
this repository `bunx @kromatv/sdk create` produces the same project against the one
public package, `@kromatv/sdk`, declarations only (`docs/module-sdk-publishing.md`).
`modules/tv.kroma.import.emby/` is a real one written this way.

The crate is a type implementing `kroma::Module`. Every method has a default,
so a module writes only what it has: `routes`, `points`, `jobs`, `events`,
`state`, `migrations`, `steps`, `on_enable` and `on_disable`.

```rust
use kroma::prelude::*;

pub struct Notes;

impl Module for Notes {
    fn routes(&self) -> Routes {
        routes![list, add]
    }

    fn jobs(&self) -> Jobs {
        Jobs::new().cron("notes.prune", "0 4 * * 0", prune)
    }
}

#[kroma::dto]
pub struct Note {
    id: i64,
    body: String,
}

#[kroma::get("/notes/{item}")]
async fn list(ctx: Ctx, user: User, item: String) -> Result<Vec<Note>> {
    let sql = "SELECT id, body FROM notes WHERE user_id = ?1 AND item_id = ?2";
    Ok(ctx.store().all(sql, (user.id.clone(), item)).await?)
}
```

Its component's whole `main`, in `src/main.rs`, is one line:

```rust
kroma::main!(kroma_notes::Notes);
```

The module's id and version are the ones `module.json` names. Code that
reports them reads `kroma::id!()` and `kroma::version!()`, never
`CARGO_PKG_VERSION`. The host applies the module's migrations to its own
database and registers its jobs and event topics first, once, however many
instances it runs (see [Instances](#instances)). Each instance then builds the
module's state, runs `on_enable` and answers its routes through the
component's `route` export.

A handler takes `Ctx` for the host, `User` for the signed-in caller (or
`Option<User>` on a route anyone reaches) and returns `kroma::Result`.
`user.require(Permission::SettingsManage)?` refuses with the host's `403`. An
`Error::bad_request("notes.empty")` goes out with its status and a key the
client translates; any other error a `?` lifts is logged and answered as a
`500` without its text. A point handler returns `Reply<T>`, the envelope a
peer's `call` reads, from `.into()` on its `Result`. Blocking work other than a
query runs in `kroma::blocking(|| ...)`.

### Routes

A route is an `async fn` under `#[kroma::get]`, `post`, `put` or `delete`, and
`routes![..]` mounts the ones it names. The arguments are plain types, told
apart by what they are:

- a name the path holds (`item` in `/notes/{item}`, `rest` in `/files/{*rest}`)
  is that parameter, parsed as its type;
- `Ctx` is the host, `User` the signed-in caller, `Option<User>` one who may be
  absent;
- anything else is the JSON body: one at most, and only on a `POST` or a `PUT`.

The handler returns a type serialized as JSON, `()` for a `204`, or a `Result`
of either. `requires = "settings.manage"` answers `403` to an account without
that permission before the handler runs; a misspelled permission does not
compile.

```rust
#[kroma::dto]
pub struct NewNote {
    body: String,
}

#[kroma::post("/notes/{item}", requires = "settings.manage")]
async fn add(ctx: Ctx, user: User, item: String, note: NewNote) -> Result<Note> {
    let sql = "INSERT INTO notes (user_id, item_id, body) VALUES (?1, ?2, ?3) RETURNING id, body";
    Ok(ctx.store().one(sql, (user.id.clone(), item, note.body)).await?)
}
```

Every type a route takes or returns derives `kroma::Wire`, the JSON Schema the
CLI writes the page's client from. `#[kroma::dto]` is the short form: it derives
`Serialize`, `Deserialize`, `Default` and `Wire`, with camelCase fields and a
default for any field the JSON leaves out. A type the module only sends, holding
a field that has no `Default`, derives `Serialize` and `kroma::Wire` instead.
`Wire` follows serde's `rename_all`, `rename`, `skip` and `transparent`, and
refuses generics, `flatten`, an enum carrying data and a type that contains
itself.

A plain axum route still mounts, beside the others, with
`routes![list].merge(Router::new().route(..))`. It gets no hook in the
generated client.

What only the running host knows, such as its data directory, or what outlives
a request is the module's state, built once and reached from every `Ctx`:

```rust
fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
    Devices::new(ctx.data_dir())
}

let devices = ctx.state::<Devices>()?;   // in a handler, a job or a hook
```

Built for any target but `wasm32-wasip2` the crate still compiles, so its tests
run natively, but the module refuses to start.

The crate depends on **`kroma`** alone, never on core crates directly. It
re-exports what a module is allowed to touch: axum, tokio, serde_json, the
database helpers (`kroma::db`), and with the `testing` feature
`kroma::testing` (`TestApp`, `FakeUpstream`, `StubHost`, `ctx`, `with_state`,
`serve`, `temp_dir`, see [Tests](#tests)):

```toml
[dependencies]
kroma = { path = "../../../server/crates/kroma" }
serde = { version = "1", features = ["derive"] }

[dev-dependencies]
kroma = { path = "../../../server/crates/kroma", features = ["testing"] }
```

`serde` is named because its derive expands to code naming that crate. In this
repo the path leads back into `server/crates/`; outside it, to the same crates
under `node_modules/@kromatv/sdk/rust`. The release profile is `kroma build`'s,
so the crate declares none. A module written against `kroma-module-sdk`'s
generic `ServerModule<S>` and `module_main!` still builds and runs.

What the SDK does NOT carry is any description of what a module is for. To reach
a peer, ask the host for a POINT name and speak JSON both sides declare
themselves. See [Calling another module](#calling-another-module).

Shared *computation* is different. `modules/lib/naming` holds the naming engine
`kroma-naming`, and the release parser `kroma-scene` is the library module
`tv.kroma.scene`. Both are ordinary crates their consumers link, because a
function called once per imported file or once per scored release cannot be a
round trip through the core.

### Calling another module

A module never names a peer. It asks the host which modules answer a point, and
POSTs JSON:

```rust
// The consumer. The point is a NAME; which module answers is the supervisor's
// business, and changes as modules are installed. `Some(kind)` picks one
// contribution when several are live at once.
const ENGINE: &str = "tv.kroma.indexer/engine";

let resolve = pinned_resolver(host, ENGINE, Some(kind))
    .ok_or_else(|| anyhow!("no module answers {ENGINE} as {kind}"))?;
let releases: Vec<Release> = call(&resolve, &format!("{ENGINE}/search"), &body)?;
```

```rust
// The contributor, in its own crate, with its own structs. The route path is
// `/_port/<point>/<method>`, the point's full name included, which is the same
// string the consumer resolved with.
pub fn routes<S: Clone + Send + Sync + 'static>() -> Router<S> {
    Router::new().route("/_port/tv.kroma.indexer/engine/search", post(search))
}
```

The POST leaves through the component's `host-api` import and reaches the
answering module through the core's `/api/module/<id>` proxy, with the port
token the core handed the caller for that point.

Three manifest verbs, and any module may use all three:

- **`definesPoints: [{ name, version?, methods? }]`** invents a point. `name` is
  local: the full name is `<this module's id>/<name>`, so ownership reads off the
  name and two authors cannot collide. The seven the CORE calls (`acquisition`,
  `transcriber`, `embedder`, `network`, `network-policy`, `trailer`, `importer`)
  are bare, and nothing but the core may define one. What the core sends an importer is written out
  [below](#answering-the-importer-point).
- **`contributes: [{ point, version?, id?, label?, fields?, flow? }]`** answers a
  point, its own included. `id` is the instance name for a point several modules
  answer at once, the way a download client is picked, and absent for a point
  that takes one answer. `label` / `fields` / `flow` drive the admin's add-form,
  so an engine the console can add an instance of declares them here and nowhere
  else.
- **`consumes: [{ point, version?, id?, optional? }]`** calls a point. It names
  what has to answer, never which module answers it, which is what a marketplace
  can resolve. An unmet non-optional entry makes the admin call a running module
  INERT.

#### The contract

What crosses a point is written down once, by the module that defines it, in
`points/<definer>.json`: each point's major (`version`) and `revision`, who
answers it (`one`, `named` or `every`), and each method's ask, answer and
envelope, with examples. Every other module that speaks the point keeps a copy of
that file in its own `points/`. **Each side owns its pinned copy of the
contract**: the two ends ship on separate tags, so what a module was built
against is the copy in its tree, and the copy changes only when its author
refreshes it.

An excerpt of `modules/tv.kroma.indexer/points/tv.kroma.indexer.json`:

```json
{
  "$schema": "https://modules.kroma.tv/schemas/1/points.json",
  "definer": "tv.kroma.indexer",
  "points": {
    "engine": {
      "version": 1,
      "revision": 1,
      "answers": "named",
      "methods": {
        "caps": { "ask": "Endpoint", "answer": "Caps" },
        "search": { "ask": "EngineSearchAsk", "answer": "[Release]" }
      }
    }
  },
  "types": {
    "Caps": { "fields": { "search_tmdb": "bool", "search_imdb": "bool", "server_title": "string?" } }
  }
}
```

Keys are the names on the wire. A type is a struct (`fields`), a string enum
(`enum` with the `other` an unknown value reads as) or a union (`union`, with a
`tag` key or externally tagged). A type expression is a primitive (`string`,
`bool`, `u8` to `u64`, `i32`, `i64`, `f32`, `f64`, `json`, `unit`, `bytes`), a
type name, `T?` (may be null), `[T]` or `{T}` (a map with string keys). A method
without an `ask` is sent `{}`.

```sh
bunx kroma point add tv.kroma.indexer   # pin the definer's file, print the manifest entries
bunx kroma point sync                   # refresh every pin; a breaking refresh needs --major
```

`point add` copies the file from the definer in this repository, or from the
copy `@kromatv/sdk` ships under `points/` (`--from <path|url>` takes one from
anywhere else). The core's seven points are in `server/crates/kroma/points/core.json`
and need no pin.

`kroma check` holds it all together:

- every file in `points/` parses, names only types it defines, and has no
  recursive type;
- `definesPoints` lists the definer's points, their majors and their required
  methods;
- each `contributes` and `consumes` entry names a point its pin has, at the
  pin's major, with an `id` exactly when the point is `named`;
- a pin is never ahead of its definer, never differs from it at the same
  revision, and is noted when it is behind;
- the definer's file, against the one at its latest `<id>@<version>` tag, takes
  a new `revision` for an additive change and a new `version` for a breaking one.

Additive means a reader of the old file still reads the new one: a field, an
optional method, an enum value or a variant of a tagged union added, an ask limit
raised. Everything else on the wire is breaking. Documentation and examples are
neither. The wire rules every reader relies on are in
[`docs/module-plugin-model.md`](../docs/module-plugin-model.md#the-wire).

### Answering the `importer` point

An importer is a module that reads another media server and describes its
household: libraries, users, watch state and plays. It writes nothing to KROMA.
The core decides what each thing becomes and does every write, so an importer
declares no slice of the core database and never sees an account.

```jsonc
// module.json
"contributes": [
  { "point": "importer",
    "label": "Other server",
    "fields": [
      { "key": "url", "label": "field.url", "type": "string", "required": true },
      { "key": "username", "label": "field.username", "type": "string", "required": true },
      { "key": "password", "label": "field.password", "type": "string", "secret": true }
    ] }
],
// Its own database, for the sign-in. No `core` grant.
"storage": {},
"permissions": {
  "net": { "connect": [{ "purpose": "import", "to": ["lan", "public"] }] }
}
```

`label` is the name the owner picks the importer by. `fields` is the sign-in
form, and the host draws it: an importer ships no frontend. An importer whose
sign-in is a page of the other vendor declares no field and answers `pending`.

The core calls eight methods at `POST /_port/importer/<method>`, each with the
port token. Each answers the usual envelope, `{ "Ok": ... }` or
`{ "Err": "why" }`. These rules hold for all eight:

- **An id is an opaque string of the other server.** It is never empty and at
  most 512 bytes, and the core sends back exactly what the importer gave. A
  sign-in, a pending sign-in, a server, a library, a user, a title and a play
  each have one. A cursor may be 2048 bytes.
- **A name says its unit.** A field ending in `Ms` is milliseconds. A field
  ending in `At`, and `changedSince`, are unix seconds.
- **Every field but an id may be left out.** A missing boolean is false, a
  missing list is empty, and a missing number or string is unknown. The core
  ignores a field it does not know. An importer must do the same, because a
  later core sends more.
- **The core bounds an answer before it parses it**, and refuses the whole
  answer past the bound: 16 KiB for `discover`, 64 KiB for `connect`, 2 MiB for
  `survey`, 4 MiB for a page and 4 KiB for `unlock` and `forget`. `discover`
  has 10 seconds, `connect` and `unlock` 60, `forget` 30, and the others 120.
- **The sign-in is the importer's to keep.** Store it in the module's own
  database. The core holds the `signIn` reference and nothing else, so removing
  the module removes the sign-in.

#### `discover`

The core asks which servers of its kind the importer finds on the local
network, and how long to look:

```json
{ "waitMs": 1500 }
```

```json
{ "servers": [{ "id": "srv", "name": "Living room", "address": "http://192.168.1.2:8096" }] }
```

`address` is required here, a plain `http://` or `https://` address, and the
core refuses an answer with more than 32 servers. When the importer's form has
a field keyed `url`, the owner can pick a found server to fill it in. A server
a sign-in later lists under the same `id` is marked as found on the network.
An importer that cannot look answers `Err` with the reason, and the owner sees
no server and types the address. Looking needs a `net.connect` entry with a
`proto`, see [raw sockets](#raw-sockets):

```jsonc
{ "purpose": "discovery", "to": ["lan"], "ports": [7359], "proto": ["udp"] }
```

`modules/lib/lan-probe` sends one question to a broadcast address or a
multicast group and collects the answers until the wait runs out. Take the
answer's host from the address it came from rather than from what it says, so
a device on the network cannot point the owner's password somewhere else.

#### `connect`

The core sends the form the owner filled, by field key:

```json
{ "fields": { "url": "http://nas:8096", "username": "ana", "password": "..." } }
```

or the id of a sign-in in progress, to ask how it stands:

```json
{ "pending": "p-7" }
```

The importer answers one of three:

```json
{ "status": "ready", "signIn": "s-1",
  "servers": [{ "id": "srv", "name": "Living room", "address": "http://nas:8096" }] }
```

```json
{ "status": "pending", "pending": "p-7",
  "url": "https://account.example/link?code=ABCD", "expiresAt": 1700000900 }
```

```json
{ "status": "refused", "reason": "credentials", "message": "wrong password" }
```

- **`ready`**: the importer has stored the sign-in and names it `signIn`.
  `servers` are the servers that sign-in reaches. `address` is where the
  importer reaches the server, so that the owner recognises it, and may be left
  out.
- **`pending`**: the owner has to finish on a page of the other vendor. `url`
  must be a plain `https://` address, or the core refuses the answer. While the
  owner waits, the core calls `connect` again with that `pending` id, and the
  importer asks the vendor at that moment: a component does not run between
  calls. `expiresAt` says when to stop asking.
- **`refused`**: `reason` is one of the keys below, and the core reads a reason
  it does not know as `other`. `message` is for the owner, in the importer's
  words. The core keeps 300 characters of it.

| `reason` | Means |
| --- | --- |
| `credentials` | the other server refused the name, the password or the token |
| `unreachable` | nothing answered at the address |
| `notAdministrator` | the sign-in works, and is neither the owner nor an administrator |
| `expired` | the sign-in in progress ran out, or the importer does not know that `pending` id |
| `unsupported` | the other server is a version the importer cannot read |
| `other` | anything else |

A sign-in the other server refuses is a `refused` answer. `Err` is for a failure
of the importer itself.

#### `survey`

```json
{ "signIn": "s-1", "server": "srv" }
```

```json
{
  "libraries": [
    { "id": "1", "name": "Films", "kind": "movies", "folders": ["/data/movies"] }
  ],
  "users": [
    { "id": "42", "name": "Ana", "email": "ana@example.org", "signedIn": true,
      "allLibraries": false, "libraries": ["1"],
      "finerLimits": ["rating"],
      "stateLocked": true, "stateNeeds": "pin" }
  ],
  "counts": { "titles": 1204, "states": 311, "plays": 5020 },
  "leftBehind": ["playlists", "collections"]
}
```

- A library's `kind` is `movies`, `shows`, `mixed` (films and shows together) or
  `other`. `other` is every kind KROMA does not play, and the core reads a kind
  it does not know as `other`. `folders` are the paths as the other server sees
  them. The core takes none of them as a path of its own machine: the owner
  confirms where each one is, and the core reads a title's `paths` through the
  folder that holds them.
- `signedIn` marks the one user the sign-in belongs to.
- `allLibraries` says the user could see every library. Otherwise `libraries`
  lists the ids of the ones they could see. A user with neither saw none, which
  is why a missing `libraries` is never read as "all".
- `finerLimits` names what limited the user beyond libraries: `rating`, `label`,
  `tag`, or a key of the importer's own. One entry is enough for the import to
  give that user no library until the owner chooses.
- `stateLocked` says the importer cannot read this user's watch state.
  `stateNeeds` names what would open it, as a stable key such as `pin`, which
  the owner gives through [`unlock`](#unlock). Leave `stateNeeds` out when
  nothing the owner can give opens it.
- `counts` are what the review screen shows. Leave a count out when it is not
  cheap to get: a missing count is "not counted", and 0 is "none".
- `leftBehind` holds stable keys for what the server holds and an import does
  not bring: `playlists`, `collections`, `watchlist`, `liveTv`, `plugins`. Name
  only what is there. A key in `finerLimits` or `leftBehind` is at most 64
  bytes.

#### `titles`

```json
{ "signIn": "s-1", "server": "srv", "library": "1", "cursor": "c-1", "limit": 500 }
```

No `cursor` asks for the first page. Answer at most `limit` rows: the core
refuses a page with more, and a page has to fit a module call's own limits.

```json
{
  "titles": [
    { "id": "t1", "kind": "movie", "paths": ["/data/movies/Heat (1995)/Heat.mkv"],
      "title": "Heat", "year": 1995, "ids": { "tmdb": "949", "imdb": "tt0113277" } },
    { "id": "t2", "kind": "episode", "paths": ["/data/shows/The Wire/S01E03.mkv"],
      "title": "The Buys", "season": 1, "episode": 3,
      "series": { "title": "The Wire", "year": 2002, "ids": { "tmdb": "1438" } },
      "ids": { "tvdb": "127396" } }
  ],
  "next": "c-2"
}
```

- `kind` is `movie`, `episode` or `series`. The core skips a title of any
  other kind.
- A `series` is a whole show. Its `title`, `year` and `ids` are the show's, and
  it has no `paths`. List one where the other server lets a person mark a show
  as a favourite: `states` then answers a row for it, and the core reads
  `favourite` alone from that row.
- `paths` are the title's files as the other server sees them. A title kept in
  two versions has two.
- `title`, `year` and `ids` are the title's own. For an episode they are the
  episode's, `series` holds the show's title, the year it started and the show's
  ids, and `season` and `episode` are numbers.
- `ids` holds `tmdb`, `imdb` and `tvdb`, each a string as that catalogue writes
  it (`"949"`, `"tt0113277"`).
- The core keeps a film's `ids`, and for an episode the `ids` of its `series`,
  as what each file in `paths` is, and matches the file to that title ahead of
  its name. One id is enough. Without `tmdb` the core asks TMDB by `imdb`, then
  by `tvdb`. An episode whose `series` has no id keeps nothing.
- `next` is the cursor of the next page. Leave it out on the last one. A page
  may be empty and still carry `next`.
- A cursor names one page. When a read gives a `next` it already gave, the core
  ends the import with an error instead of reading the same pages again.

#### `states`

```json
{ "signIn": "s-1", "server": "srv", "user": "42", "library": "1",
  "cursor": "c-1", "changedSince": 1700000000, "limit": 500 }
```

```json
{
  "states": [
    { "title": "t1", "watched": true, "playCount": 3, "positionMs": 1234000,
      "durationMs": 10200000, "lastPlayedAt": 1700000000, "favourite": true }
  ],
  "next": "c-2"
}
```

One row per title the user has a state for, by the `id` that `titles` gave.
A favourite on a `series` goes to the person's list on the show here that has
its ids, or failing that its title and year. A series that matches no show here
is counted as unmatched in the report, like any other row.
`positionMs` is where the user stopped, and `durationMs` is the length of the
title as the other server knows it. `changedSince` asks only for the states that
changed at or after that time. An importer that cannot filter answers every
state, and the core's merge makes a repeat harmless. The paging is the same as
for `titles`.

`lastPlayedAt` is what the merge compares. A state newer than the one KROMA
holds for the same person and title comes over, and KROMA's wins a tie. A state
with no `lastPlayedAt` only fills what KROMA does not hold, so give the time
wherever the other server records one. The core reads a time more than five
minutes ahead of its own clock as no time, and a time ahead by less as its own
clock's, so a server whose clock runs ahead moves nobody back. It drops a
`positionMs` past `durationMs`.

`watched: false` removes nothing: a title KROMA has as watched stays watched. A
`watched: true` newer than the resume point KROMA holds takes that resume
point's place, as it does when the person marks the title as watched on KROMA.

What a person removed on KROMA, a watched flag, a resume point or a favourite,
does not come back with a `lastPlayedAt` at or before the removal. So answer the
time the other server recorded, and not the time a row last changed: a row that
changed for another reason must not look like a new play.

The core sends `changedSince` once it has read the same states to their last
page. It is the time that read began, less a day, so a server whose clock runs
behind the core's loses no change. The core skips a row that comes back as it
was.

#### `plays`

```json
{ "signIn": "s-1", "server": "srv", "cursor": "c-1", "changedSince": 1700000000, "limit": 500 }
```

```json
{
  "plays": [
    { "id": "p1", "user": "42", "title": "t1", "playedAt": 1700000000, "durationMs": 9000000 }
  ],
  "next": "c-2"
}
```

One row per play, for every user of the server. `id`, `user`, `title` and
`playedAt` are required. The `id` of one play must be the same on every call,
because it is how a second import skips that play. `durationMs` is how long the
play lasted. Leave it out when the server kept none.

The `id` is all that makes a play the same play. Two rows with two ids are two
plays in watch history, also when they name one user, one title and one second.
A play KROMA already has is never written again, so a row that comes back with
the same `id` and another `playedAt` changes nothing: a server that keeps only
the last play of a title puts the time in the `id`. The core reads a `playedAt`
before 1970, or more than five minutes ahead of its own clock, as no time and
does not bring that play. A time ahead by less is logged as its own clock's
time. A play with no `durationMs`, or one longer than a week, counts for the
runtime of its title wherever KROMA adds up time watched.

#### `unlock`

```json
{ "signIn": "s-1", "server": "srv", "user": "44", "pin": "4821" }
```

The owner typed `pin` on the review screen for a user `survey` listed with
`stateLocked` and `stateNeeds: "pin"`. The core sends it once and keeps it
nowhere, and an importer must do the same: keep what the PIN opened, under the
sign-in, so that a later `survey` lists the user without `stateLocked` and
`states` reads them. Never echo the PIN in an answer or an `Err`; the core
masks it anyway.

```json
{ "status": "unlocked" }
```

```json
{ "status": "refused", "reason": "pin", "message": "..." }
```

| `reason` | Means |
| --- | --- |
| `pin` | the other server did not take that PIN |
| `notLocked` | this importer locks nothing for that user, so there is nothing to open |
| `credentials` | the other server no longer takes the sign-in |
| `unreachable` | nothing answered |
| `other` | anything else |

A wrong PIN is a `refused` answer, which the review screen shows. An importer
whose server locks no user answers `notLocked` to every `unlock`. The core
refuses an empty PIN, or one past 64 characters, without calling the importer.

#### `forget`

```json
{ "signIn": "s-1" }
```

The importer deletes the sign-in and answers `{ "Ok": null }`. A sign-in it does
not hold is already forgotten, so that is `Ok` too.

### Reacting to what happens

A module can also be woken by the bus instead of only being called. Declare the
topics on the `ServerModule` and handle them:

```rust
fn events(&self) -> Vec<&'static str> {
    vec!["item.updated"]
}

async fn on_event(&self, host: S, topic: String, payload: serde_json::Value) {
    // `payload` is the whole event, `type` included, so a module that took
    // several topics dispatches on it.
}
```

A topic is matched as a string against an event's `type`, so a name nothing
publishes is a subscription that never fires. These are the ones worth taking:

| Topic | Payload | Fires when |
| --- | --- | --- |
| `scan.started` | — | a library scan begins |
| `scan.completed` | `items`, `shows`, `libraries` | that scan finished syncing |
| `library.updated` | — | the catalog changed |
| `item.updated` | `id` | an item got its first probed file, or was re-matched or enriched |
| `show.updated` | `id` | the same, for a show |
| `probe.completed` | `total` | the probe pass finished |
| `job.started` | `key`, `runId` | a job run begins, core or module |
| `job.finished` | `key`, `runId`, `status` | that run ended |
| `request.updated` | `id`, `status` | a request moved |
| `report.updated` | `id`, `status` | a report moved |

The full set is `ServerEvent` in
[`kroma-engine/src/infra/events.rs`](../server/crates/kroma-engine/src/infra/events.rs);
it also carries playback, cast and progress traffic, which is high-rate and
rarely what a module wants. Another module's events arrive the same way, under
whatever name it published (`download.completed`, `vpn.status`).

The host registers them once when the module starts, and the runtime serves
`/_event/{topic}`. The core reads its bus and POSTs each matching event to every
subscriber. Three things to know:

- **Opt in one topic at a time.** The bus carries high-rate traffic (playback
  progress) and each delivery is an HTTP call into the module.
- **Delivery is best-effort and unordered.** A module that was restarting missed
  what fired. Anything that must not be missed belongs in a job that reconciles
  state, not in a handler.
- **Addressed events are not delivered.** An event published to one user is that
  user's business, and a module is not a user.

The design, and the parts of it not built yet, are in
[`docs/module-plugin-model.md`](../docs/module-plugin-model.md).

### Frontend

`ui/src/module.ts` default-exports the module. `defineModule` takes id / version /
dependencies from `module.json` (the build injects them, with the catalogs in `locales/`),
so they are never restated. Each page is a `path` + `component`; the nav URL is
derived from `section` + `path`, so a route and its link cannot drift:

```ts
const torrentsModule = defineModule({
  pages: [
    {
      path: 'downloads', // -> /admin/downloads
      component: lazy(() => import('./DownloadsPage')),
      nav: { label: 'nav.title', icon: 'download', section: 'acquisition', requires: 'library.manage' },
    },
  ],
});

export default torrentsModule;
```

`section` picks the nav group: an admin group (`management | media | acquisition
| system | maintenance`, or `admin` for the generic one) or `library` for the
main sidebar. `icon` is a name from `clients/web/src/modules/module-icons.ts`;
`requires` gates the link by capability.

`kroma build` bundles the frontend into `fe/` and `module.json` declares it with
`"feRemote": { "module": "./remoteEntry.js" }`. The web client imports the
entry of every enabled module at boot, from `/modules/<id>@<revision>/`, a URL
that moves with the bundle's bytes and is cached for a year. The bundle
carries none of `react`, `@kromatv/ui`, `@kromatv/module-sdk`, `@kromatv/core`,
`@kromatv/client`, `@tanstack/react-query` or `react-call`: it reads them from
the host at load time (`SHARED_MODULES` in `@kromatv/module-sdk`), so one React,
one design system and one query cache live on the page and a module's `<Text>`
renders inside the host's theme. Outside this repository those packages are
declarations only, and a `@kromatv/*` import the host does not provide fails the
build. Anything else a page imports (`zod`, an icon set) is bundled. Import
components from `@kromatv/ui/kit`; a deeper kit path is folded onto it.

Keep the entry to `defineModule` and `lazy()`. The build writes `fe/shared.json`
beside `remoteEntry.js`, naming what the entry and the chunks it imports
statically read from the host as they load; the server folds it into the module
list, and the host hands over only that at boot. The rest, the kit included, arrives when a module page, slot or panel
first renders. An entry that imports the kit at its top level makes every page
of the app load it, whether or not the module shows anything there.

A page reaches its server through `ui/src/api.gen.ts`, which `kroma dev`,
`kroma build` and `kroma check` write from the server's attribute routes. The
crate's binary prints them when run natively with `--api`. The file holds a zod
schema and a type for every `Wire` type, and a hook for every route, named after
the handler:

```tsx
import { useAdd, useList } from './api.gen';

export function NotesPage({ item }: Readonly<{ item: string }>) {
  const notes = useList({ item });
  const add = useAdd();
  return <NoteList notes={notes} onAdd={(body) => add.run({ item, body })} busy={add.busy} />;
}
```

A `GET` hook returns the parsed answer and suspends until it arrives; its query
key is the module and the route, with the parameters filled in. Any other
method's hook returns `run`, `busy` and `error`: `run` puts the path parameters
in the path and sends the rest as the body, resolves to the answer or to
`undefined` when the call failed, and refreshes every `GET` route whose path
begins the mutation's own. `error` is what the server said, or a translated
"the action did not go through". Commit the file: the frontend's typecheck
reads it.

The host renders every module page inside a loading state, the module's scope
and an error boundary. A page does not render `ModuleLoading` or `ModuleFailed`
itself: a `GET` hook that is still waiting shows the first, one that failed shows
the second with a retry, and a route that answered `403` shows the access-denied
panel.

### Strings

Every user-visible string is a key. Ship `locales/{en,fr}.json`; they resolve
against the module's own catalog first, then the core ones. English is the
language a module is written in, and any other may lack a message, which then
reads in English.

A module with many strings may keep one folder per language instead, laid out
as the app's catalogs are:

```
locales/
  en/
    nav.json          one file per namespace: the keys that start with nav.
    settings/         or a folder, where a namespace is split
      advanced.json
  fr/
    nav.json
    i18n.lock
```

Both layouts work everywhere: the front-end build, the server crate, `kroma
check` and `kroma i18n`. A `locales/` that holds a folder is read as folders.
The bundle does not change: `kroma build` packs one `locales/<code>.json` per
language either way, the files of a folder merged, and leaves out the locks.
See [`docs/i18n.md`](../docs/i18n.md#modules).

`kroma i18n` is the same translation tool the app uses, over this module:
`kroma i18n new page.empty "Nothing yet" fr="Rien pour l'instant"` writes a
message, `kroma i18n` shows how far each language has come, and `todo`, `fill`,
`rename`, `rm`, `unused` and `check` work as in
[`docs/i18n.md`](../docs/i18n.md). The keys are typed: `kroma dev` and `kroma
check` write `ui/src/messages.d.ts`, and `useT()` then refuses a key the module
does not have, or a call missing a variable its message names.

The server crate reads those same files, so a module has one store and not one per
half. `embedded_locales!()` finds every `locales/<code>.json` at compile time,
or every file of each `locales/<code>/` folder, which the engine merges by
language, and `i18n::engine` resolves them with the engine the core resolves its own
with, which is what makes a plural and a `{name}` behave the same in a row
title a backend shapes as on a page:

```rust
use std::sync::OnceLock;

use kroma_module_sdk::i18n::{self, I18n, Translator};

const CATALOGS: &[(&str, &str)] = kroma_module_sdk::embedded_locales!();

fn strings(locale: &str) -> Translator<'static> {
    static ENGINE: OnceLock<I18n> = OnceLock::new();
    ENGINE
        .get_or_init(|| i18n::engine(CATALOGS).expect("this module's catalogs"))
        .translator(locale)
}
```

English is the authoritative catalog: a key another locale has no entry for
falls back to it, and then to the key itself. Resolve for a person with the
session user's `language`, which is what every other surface reads.

A module whose strings also have to reach something that is not the web
frontend or the server crate, a device channel it installs, ships the same JSON
there rather than restating it in that language.

What a module says about itself lives in `module.json`, not in `locales/`: the
Store and the guided setup show a module before its bundle is on the server, and
the registry copies these fields out of the manifest. `name` and `description`
are English, `tagline` is one English sentence that says what the module does
for a household, and `translations` gives the three in each other language the
module speaks, by language tag. A word left out reads in English, and the setup
offers a module with no `tagline` by its description.

```json
{
  "name": "Remote access",
  "description": "Public HTTPS access through a Cloudflare Tunnel.",
  "tagline": "Watch your films and series away from home.",
  "translations": {
    "fr": {
      "name": "Accès distant",
      "tagline": "Regardez vos films et vos séries loin de chez vous."
    }
  }
}
```

Which modules the setup offers, and in what order, is the official registry's
list (`SETUP_OFFER` in `apps/modules/src/lib/setup-offer.ts`), not a manifest
field: a module cannot put itself in the setup.

### Notifications

A module tells people through the core's inbox, never one of its own. Declare
each kind it sends in `module.json`, in its own namespace, with the keys of its
wording in `locales/{en,fr}.json`:

```jsonc
"notifications": [
  {
    "type": "tv.kroma.torrents/download.completed",
    "category": "downloads",
    "push": false,
    "labelKey": "notifications.completed.label",
    "titleKey": "notifications.completed.title",
    "bodyKey": "notifications.completed.body"
  }
]
```

Then raise it by type. The host fills in the category and the keys from the
declaration:

```rust
host.notify(
    &Audience::permission(Permission::LibraryManage),
    &NotificationSpec::declared("tv.kroma.torrents/download.completed")
        .param("title", &row.release_title)
        .subject(NotificationSubject::new("tv.kroma.torrents/download", &row.id))
        .dedupe_key(format!("tv.kroma.torrents/download.completed:{}", row.id)),
);
```

- **`type`** is `<module id>/<name>`, and it is what a reader mutes in their
  settings. The host answers `403` to a type the calling module did not
  declare, and `kroma check` refuses one outside the namespace.
- **`category`** is one of `requests`, `media`, `reports`, `downloads` and
  `system`. The type is listed under it, and follows the reader's switch for it
  until they set the type on its own.
- **`push`** defaults to true. `false` keeps the type off a reader's devices
  until they turn it on.
- **`labelKey`** names the type in the reader's settings and defaults to the
  title, which suits a title with no `{param}` in it.
- The bundle carries `locales/`, and the server renders every key in the
  reader's language from the module's catalog first, then the core's. `kroma
  check` refuses a key that a catalog the module ships has no words for.
- **`subject`** says what the row is about. A repeat about the same subject
  folds into the row the reader already has; `group_key` names another fold,
  and `dedupe_key` drops a repeat the reader still holds.
  `host.resolve_notifications(&subject, NotificationEvent::Custom, by)` settles
  every row of the module about that subject, for every reader.
- **An `api` action** is a button the reader presses once, and the press sends
  the request with the reader's own session. It must `POST`, either to a
  request review (`/api/requests/<id>/approve` or `/deny`) or to a route under
  the module's own `/api/module/<its id>/`. The host answers `403` to any
  other, and the phone opens the app instead of running one.

`NotificationSpec::custom` still takes literal text, for a module built before
declared types. Every reader gets those words whatever their language.

## Runtime contract

The supervisor scans `<data>/installed/*`, runs each enabled module's
`module.wasm` as a component inside the server, and reverse-proxies
`/api/module/<id>/*` to it. A module calls back into the core over the
token-authed `/api/_host/*` API for settings, events, jobs and session lookup
(`AuthUser` resolves through the host, so authenticating a caller costs no
database).

A component reaches the core only through its `host-api` import: `/api/_host/*`
and a peer's `/api/module/<id>/*` on the core's own socket, `<run>/host.sock`,
which serves no route a client of the server reaches. The host adds the module's
token on the way out. The module itself is served on
`<run>/modules/<id>/module.sock`, in a directory only the server's user can open.
`<run>` is `<data>/run`. When `<data>` is too deep for a socket path to fit
(`sun_path` holds 108 bytes on Linux, 104 on macOS), it is a short private
directory under `/tmp` named after the data directory, and the server logs
which one at boot.

The component's environment holds only what the host puts there:

| Variable | What it is |
| --- | --- |
| `KROMA_MODULE_ID` | the module's id |
| `KROMA_HOST_TOKEN` | the port token the module's own routes accept |
| `KROMA_CORE_URL` | `http://core`, the base the runtime sends through `host-api` |
| `KROMA_CORE_PORT` | the port the core's web listener answers on: what a device on the LAN dials |
| `KROMA_DATA_DIR` | the server's data directory |
| `KROMA_DB_PATH` | `/kroma/core.sqlite`, the name the `sql` import answers for the core database. The runtime reads it only with `storage` |
| `TMPDIR` | `/tmp`, the module's private scratch folder |
| `KROMA_MODULE_LOG`, `RUST_LOG` | the server's log filters, when it has them |
| `KROMA_MODULE_ROLE` | `primary` or `worker`, see [Instances](#instances). A runtime that finds none runs its whole startup itself, as a server from before roles expects |

and each variable `permissions.env` names, when the server has it. The runtime
reads these: a module never does unless it has a reason of its own.

The primary instance starts when the module does, so `on_enable` runs without
waiting for a first call. Work a module leaves running advances on a 100 ms tick
between calls. Stopping runs `on_disable`, then stops every program the module
started. An instance lost to a panic or a limit takes the programs it started
with it. When that was the primary, the next call starts a new one, which runs
`on_enable` again.

The settings callback reads and writes the operator's preferences, and only
**the ones your manifest declares**. The core knows which module is calling (the
host adds the module's own token to every callback), so it answers a read of a key
in your `settings.read` and a write of a key in your `settings.write`, and refuses
everything else:

```jsonc
"settings": {
  "read": ["vpnLocalPort", "vpnWgConfig"],
  "write": ["vpnLocalPort", "vpnWgConfig"]
}
```

A read declaration is not a write declaration, and a module that declares no
`settings` reaches no setting. There is no namespace of your own that skips the
list: every key you touch is a core key, so every one is on it. A refusal is a
`403` whose error names the key and what to add
(`settings.read: "smtpHost" is not declared; add it to settings.read in
module.json`), and it goes on your module's log. `setting_str` and its siblings
then answer the default you passed, and `set_settings` writes nothing: a patch
naming one refused key is refused whole.

Some keys are the core's alone and are refused even when declared: the mail
password, the LLM API key, the Web Push / APNs / FCM private material, the key
that signs a media ticket, the registry list the Store installs from, the library
and download folders, every module's state and the identities the server mints
for itself. For a vendor credential the operator configured, ask
`GET /_host/secret?name=` by name. A credential a module is the thing that uses
(the WireGuard config the bridge brings up, the tunnel token the connector runs
on) is an ordinary declared key, and reaches the module that declares it.

An update that adds a key to `settings.write` asks for more, like one that widens
`permissions`: no automatic update takes it, and the operator accepts it from the
install plan.

### Raw sockets

`kroma_module_sdk::http::Fetch` is the way out for HTTP. A protocol that is not
HTTP (a discovery datagram, a tracker, a peer) uses plain `std::net`, and a
component holds a socket only for a transport a `net.connect` entry names in
`proto`. Ask for the narrowest one that does the job:

```jsonc
"permissions": { "net": { "connect": [
  { "purpose": "discovery", "to": ["lan"], "ports": [7359], "proto": ["udp"] }
] } }
```

An entry with no `proto` gives `Fetch` and no socket. With one, every connection,
datagram and name lookup is ruled before it happens, the way a fetch is, and a
refusal is `ErrorKind::PermissionDenied`:

- `to` decides where it may go. `lan` is the networks the server's interfaces sit
  on, their broadcast addresses, `255.255.255.255` and the multicast that stays
  on the link (`224.0.0.0/24`, `239.0.0.0/8`, `ff02::/16`). `public` is a public
  address, and never a broadcast or a multicast one. A host pattern or a setting
  covers an address only once your module resolved that name to it.
- `ports` holds both ends: what you send to, and what an answer may come from. A
  datagram from an address or a port no entry covers never reaches you.
- Bind `0.0.0.0:0`. A socket binds only an ephemeral port and never listens.
- Resolve a name with `std` (`ToSocketAddrs`), which asks the host. A name is
  looked up only when an entry with a `proto` names it, or reaches `public` and
  the name is not a local one. tokio resolves on a thread a component does not
  have.
- A broadcast needs nothing from you: the host's UDP sockets may broadcast, and
  the rules say where.
- A blocking `recv_from` with `set_read_timeout` works. So does a non-blocking
  socket polled in a loop.

Each socket is filed in the network journal under the purpose of the entry that
covers it. One the operator's rules block, or send through a VPN, is refused: a
raw socket goes direct. See [module security](../docs/module-security.md#raw-sockets).

- **`dependencies`** is a hard dependency, as a `{ "<id>": "<range>" }` map.
  The backend enforces it, and the Store's install plan installs missing ones.
  An automatic or batch update that would bring one waits for the operator.
- **`optionalDependencies`** is ordered first when present, not required.
- **`consumes`** is a POINT dependency, satisfied by any module whose
  `contributes` answers it. Prefer it to a module id: it says what has to happen
  rather than who has to do it.
- **`engines`** is what the module needs from its host (`{ "server": ">=0.1.4" }`),
  enforced at install **and** at spawn, so a stale bundle fails with a clear
  message instead of proxy errors. The floor names a released server or the
  release being prepared (the version in `server/Cargo.toml`, or the SDK's
  outside this repository), never a later one: no server could run that module,
  so `kroma check` and `kroma release` refuse it. A canary build is a prerelease
  of the release being prepared, so a floor of `0.1.39` already covers the
  `0.1.39-canary.<build>` servers.
  The other half is the `kroma:module` interface the component imports, which
  you never write. The server reads it from the component at install and at
  spawn, and refuses one built against an interface it does not implement, by
  name. `kroma build` records it in the bundled manifest as `engines.host` for a
  module whose server floor is `0.1.40` or later, so a Store can judge a version
  before downloading it, and `kroma check` refuses one written by hand.
  The third is the core schema, for a module with a `storage.core` grant. A
  floor cannot name it: every canary of a release reports the same version,
  and only the ones built after a schema step carry it. `kroma build` records
  `engines.core`, the newest core schema version that changed a table the grant
  names, read from `server/crates/kroma-db/src/schema/table_versions.json`,
  under the same `0.1.40` rule, and `kroma check` refuses one written by hand. A
  server whose core schema is older refuses the module, and the Store offers
  the newest version it runs. A server that later drops or alters a column, or
  rewrites data, in a table the grant names refuses a module built before that
  step, by table, until it is rebuilt. Adding a column or an index breaks no
  module, so name the columns you select and insert.
- **`settings`** is the core settings keys you read and write, as
  `{ "read": [...], "write": [...] }`. Absent is the same as empty: a module
  without it reaches no setting.
- **`component`** is what one module asks of the host: `instances` answering at
  once (default 1; they share no memory, so more than one suits a module whose
  state is in its database, see [Instances](#instances)), `memoryMib` one may
  grow to (default 512) and `cpuSeconds` one call may spend (default 60, its own
  CPU time, not the time it waits on the host).
- **`helpers`** pins the upstream build of a program `permissions.run` names, per
  `<os>-<arch>`: a `url`, its `sha256`, and the `member` to take out of a
  `.tar.gz`. The host fetches it and checks it against the pin, once at the fetch
  and again before every start. Only a first-party module starts a
  program at all; see [module security](../docs/module-security.md#what-the-component-does-not-contain).

### Instances

`component.instances` above 1 lets a module answer that many calls at once. The
first instance is the **primary**. The others are **workers**, started when a
call finds every instance busy.

- Before the primary starts, the host asks the module what it declares
  (`migrations()` and `steps()`, `jobs()`, `events()`), applies the migrations to
  the module's own database, keeps one copy of the file before an upgrade, and
  registers the jobs and topics with the core. This happens once per start,
  however many instances the module runs, and no worker starts before it is done.
- `on_enable` and `on_disable` run on the primary only. A worker runs `wire` and
  serves every route, jobs and events included.
- **Memory is per instance.** What `on_enable` starts or fills lives on the
  primary: a bridge, a download engine, an advertisement, a service it reaches
  through `register_service`. A worker builds the same services in `wire`, and
  they stay as `wire` left them, enabled by no one. Any instance may answer any
  call. The host hands a call to the primary when it is free, which is a
  preference, not a promise. So a module that keeps state in memory declares one
  instance, and a module that declares more keeps everything a call must see in
  its database.
- A worker is dropped once a minute has passed since its last call with
  nothing left running in it. The primary is kept.

A bundle built against an SDK from before this runs its whole startup itself, in
every instance. The host runs one instance of it until it is rebuilt, and says
so in the module's log.

## Settings

A module that needs something from the admin (an API key, a limit) declares it
under `config` in `module.json`. The host draws the form on the module's page in
Admin → Modules, keeps the values, and hands them to the module. The module
writes no page for it.

```jsonc
"config": [
  { "key": "limit", "label": "settings.limit", "help": "settings.limitHelp",
    "type": "number", "default": "10", "min": 1, "max": 50 },
  { "key": "mode", "label": "settings.mode", "type": "select",
    "options": ["fast", "slow"], "default": "fast" },
  { "key": "apiKey", "label": "settings.apiKey", "type": "string", "secret": true }
]
```

- `key` is a lowercase letter, then letters and digits, and appears once. The
  server keeps the value in its settings under `<module id>/<key>`.
- `label` and `help` are keys in the module's `locales/`. The server words them
  in the admin's language, so a module with no frontend still gets a translated
  form.
- `type` is `string`, `number`, `bool` or `select`. A select lists its
  `options`. Only a number takes `min` and `max`.
- `default` is a string whatever the type (`"10"`, `"true"`), and must read as
  its type and fall within its bounds or options. A server that predates
  settings still parses the manifest because of it.
- `secret` is for a string. The form masks it, the admin API never sends it
  back, and saving the form with the field left empty keeps the saved value. A
  secret has no default, since the manifest is public.

`kroma check` and the server's install both refuse a `config` that breaks one of
these rules, and name the setting.

The module reads its own values, defaults applied and secrets included, into
its own struct:

```rust
use kroma_module_sdk::host::config;
use serde::Deserialize;

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Settings {
    limit: Option<u32>,
    mode: Option<String>,
    api_key: Option<String>,
}

let settings: Settings = config::read()?;
```

`config::read` asks the core on every call, so the next call after a save sees
the new value. It blocks, so read once per request rather than in a loop. A
setting with neither a saved value nor a default is absent, which is why every
field above is an `Option` under `#[serde(default)]`. A server older than this
answers no settings at all, and the struct then holds its serde defaults.

A module reaches its own values and no other module's: `/_host/config` names the
module by the token the host puts on the call, and `/_host/setting` refuses a
`<module id>/<key>` to every module. Uninstalling a module deletes its values.

## Storage

**A module has no database unless it declares one.** `storage` in `module.json`
is that declaration, and leaving it out is the normal case: eight of the twelve
first-party modules never open a database. A component carries no SQLite either
way: the host holds the files and runs every statement.

```jsonc
"storage": {
  // The slice of the SHARED core database this module may reach. Anything not
  // listed is denied by SQLite's own authorizer, at prepare time.
  "core": { "read": ["requests", "users.username"], "write": ["wanted"] },
  // Tables this module used to keep in the core database and now owns. Moved
  // into its own file, once, before it is next spawned.
  "adopt": ["indexers"]
}
```

Declaring it is half the job: the crate enables the matching feature, or it
compiles without the API.

```toml
kroma = { path = "...", features = ["storage"] }
```

A module on the generic `ServerModule<S>` enables it on both
`kroma-module-sdk` and `kroma-module-runtime`.

The capability gives a module TWO databases, and they are not interchangeable:

- `host.store()` is the module's own database, `module.sqlite`. The host keeps
  it in `<data>/databases/<id>/`, a folder no module holds, so it is not a file
  in the module's own folder. The module owns it outright, `migrations()` are
  applied there, and nothing else reads it. This is where a table only that
  module uses belongs, especially one holding credentials.
- `host.db()` is the shared core database, and every statement prepared on it
  passes an authorizer built from the `core` grant above. A module that declared
  no grant still gets the pool. It answers nothing, and says which table it
  refused.

Both are held by the host. `kroma-sqlite-guest` is rusqlite's API for a
component: the SDK's pool runs on it, and every statement goes to the host's
`sql` import, which opens the files, enforces the grant, and refuses `ATTACH`
and every `PRAGMA` but a short allowlist on the module's own file. A module names
its databases and never a path: `sql.open` takes a file name of letters, digits,
`.`, `_` and `-` (or that name under the module's own folder, which is what the
runtime sends), and the host opens it in the folder it keeps for the module,
following no link. The copy a schema upgrade takes is kept there too, the last
two of them. A database a module kept in `<data>/modules/<id>/` before moves
there once, at its next start (see [module security](../docs/module-security.md)).
A crate that writes SQL through `rusqlite` itself depends on `kroma-sqlite-guest`
for `wasm32` and names it there with `extern crate kroma_sqlite_guest as
rusqlite;`, as `tv.kroma.indexer` does.

### Changing the module's own schema

The schema is a folder of plain SQL files beside `module.json`, numbered one
after another:

```text
migrations/
  0001_notes.sql       creates a new database
  0002_pinned.sql      applied once to every database made before it
  migrations.lock      the sha256 of every file above
```

`kroma::migrations!()` reads the folder when the crate compiles, so
nothing is read at run time and the bundle runs on any server that runs modules
with storage:

```rust
use kroma::db::{Migrations, Step};

const SCHEMA: Migrations = kroma::migrations!();

fn migrations(&self) -> &'static str {
    SCHEMA.baseline
}

fn steps(&self) -> &'static [Step] {
    SCHEMA.steps
}
```

`0001` is the baseline a new file is created from. Every later file is a step,
named by its file name, applied once, in order, each in its own transaction,
with the version kept in the file's `PRAGMA user_version`. A gap or two files
with one number fail the compile. A step that rebuilds a table (create the new
one, copy, drop, rename) starts with the line `-- kroma: rebuilds`, which turns
foreign keys off around it and checks them before it commits.

**A migration that shipped is never edited.** An installed database already ran
it and never runs it again, so a table added to `0001` after a release reaches
new installs only, and every existing one fails on the missing table. To change
the schema, add the next file. `migrations.lock` holds that rule:

```bash
bun run kroma check --fix   # locks every file the lock does not name yet
bun run kroma check         # refuses a locked file that changed or is gone, and an unlocked one
```

A locked file that changed fails the compile too, with the name of the file to
add instead, and the module release runs `kroma check` before it builds
anything. A file that never left your branch can still be rewritten: drop its
line from `migrations.lock`, then run `kroma check --fix` again. Lock a new file
before building it: cargo does not notice a new file in a folder, and the lock
it rewrites is what makes it look again.

The host applies the steps, through the same guard as every other statement on
the file. A store written before the module had steps runs its baseline once
more and then takes them, and a store a newer version of the module wrote is
refused at startup instead of read with the wrong shape. The core database works the same way; see
[`docs/database-migrations.md`](../docs/database-migrations.md).

Two rules about a grant come from SQLite rather than from us, and both have bitten:
a column named in a `WHERE` is reached as much as one that is projected, and a
foreign key drags its other table in, so writing a child row reads the parent
and a cascading delete writes the child.

A `write` entry scoped to a column (`"write": ["users.language"]`) authorises
UPDATE of that column and nothing else. INSERT and DELETE act on a whole row, so
they need the whole table (`"write": ["users"]`) and are refused otherwise. A
module that inserts or deletes under a column-scoped grant must widen it.

A module the official registry does not ship never gets the tables that hold a
credential, `settings`, `users` whole or `users.password_hash`, nor any write on
`users`: its install fails and an installed one does not start. The list is in
[`docs/module-security.md`](../docs/module-security.md#how-each-permission-is-enforced).

A table the core itself reads (`downloads`, for the progress overlay) or that is
a channel between the core and the module (`whisper_jobs`) is shared by
definition: it lives in the core schema, and the module holds a grant on it. A
module cannot create a table in the core database, which is the same statement
said in enforcement.

So a core schema step that changes a table a grant names changes the module
too: its next build records the step's version as `engines.core` (see
[`engines`](#runtime-contract)), the bundle's bytes move, and its `version` moves in the
same pull request as the step.

Points are unaffected: a consumer holds no capability just because a provider
does. A provider reads its OWN database and answers with what the caller needs,
which is why an indexer's `api_key` and a download's engine bookkeeping do not
cross. Name a row by id and let the provider read it.

## Publish one

`kroma build` output installs as it is: `kroma install` uploads it, or upload
the `.kmod` in Admin → Modules.

To try the packed bundles as a registry before publishing anything:

```bash
bun run kroma serve                        # dist/modules, on :4173
bun run kroma serve --from ./bundles --port 8080
```

It serves the RFC 110 documents live off the directory, re-read per request, with
artifact URLs taken from the origin each request arrived at, so the same tree is
right on localhost, on a LAN address and behind a tunnel. Add
`http://localhost:4173` under Admin → Modules → Registries to browse it.

To install a local build, upload it rather than pointing a server at that
registry. A server refuses an artifact URL that is not https, which a local
registry never is:

```bash
KROMA_TOKEN=<a token with settings.manage> \
  bun run kroma install tv.kroma.vpn              # -> http://localhost:4040
bun run kroma install tv.kroma.vpn --server http://192.168.1.20:4040
```

The server applies the same gates the Store does. It refuses a bundle built
against another manifest schema, or one that carries a native binary, with what
to do about it.

To serve modules to others, publish them from the module's own GitHub
repository:

```bash
bunx kroma publish             # build, release, serve the registry on GitHub Pages
bunx kroma publish --dry-run   # build and print every step, write nothing
```

It builds the `.kmod`, creates the release `<id>@<version>` on the repository
`origin` points at (`--repo owner/name` to name another) and uploads the bundle
and its `.sha256` to it. Then it commits the registry documents to the
`gh-pages` branch (`--branch` to name another), keeping every version published
before, turns GitHub Pages on for that branch if it is off, and prints the URL
an operator adds under Admin → Modules → Registries:

```
registry: https://acme.github.io/kroma-notes/registry.json
  add it under Admin > Modules > Registries
```

The token is `GH_TOKEN`, else `GITHUB_TOKEN`, else the one `gh auth login`
signed in. A version already released with other content is refused: bump
`version` in `module.json`. Running it again with the same bundle uploads
nothing and refreshes the registry. `--from dist/modules` publishes bundles
already packed, for a workflow that builds in a step of its own.

Every bundle it publishes is signed. The first `kroma publish` on a machine
creates an Ed25519 key at `~/.config/kroma/signing-key.pem`, readable by you
alone, and every later one signs with it; the registry carries each artifact's
signature beside its checksum. A server that installs a signed module keeps the
key, and from then on takes a version of that module only when the same key
signed it, so someone who takes over the registry or the repository cannot ship
an update to the servers that run it. Keep the key: with a new one, every server
that installed the module refuses your updates until its operator removes the
module and installs it again. To publish from CI, store the file's content in
the `KROMA_SIGNING_KEY` secret; on CI `kroma publish` creates no key and stops
when it has none. `kroma registry --sign` signs with the same key.

Any other static host works too: `bun run kroma registry --base <url>` writes
the same documents to disk (`catalog.json`, `registry.json`, `index.json`,
`m/*.json` and the schemas). The `modules.json` mirror comes from `kroma
release`. See [`docs/module-registries.md`](../docs/module-registries.md).

### List it on modules.kroma.tv

modules.kroma.tv gathers community registries into one: every registry in
[`apps/modules/community.json`](../apps/modules/community.json) is served again
at `https://modules.kroma.tv/community`, and shown in the Community section
under the official modules. A server reaches all of them with one switch, the
Community row under Admin → Modules → Registries, or by adding that URL. A
registry joins by pull request, as a plugin joins Obsidian's or Raycast's list.
Add one entry:

```json
{
  "id": "acme-notes",
  "name": "Acme Notes",
  "author": "Acme",
  "repo": "acme/kroma-notes",
  "url": "https://acme.github.io/kroma-notes/registry.json",
  "prefix": "io.acme",
  "publicKey": "ed25519-…"
}
```

`id` is a lowercase slug, `repo` the GitHub repository with the module's source,
and `url` the https URL `kroma publish` printed. `prefix` is the id space the
registry alone may serve: `io.acme` covers `io.acme` and every id that starts
with `io.acme.`, it has at least two labels, it is never `tv.kroma` or under it,
and no two entries reserve the same or nested prefixes. A module outside it is
not served, so no registry can take another author's ids. `publicKey` is
optional: the key `kroma publish` printed, and with it the community registry
serves only the versions that key signed.

The review reads the source, the manifest's permissions and what the module does
with them. After that the community registry reads each listed registry live,
keeps a copy for an hour, and falls back on a copy up to a week old when the
author's host does not answer, so a new version shows up within the hour and a
registry that is down for a day stays listed. It also drops an id the official
registry serves, an artifact that is not https, and an icon that is not a small
inline image. A server installs from it under the same checks as from any other
registry.

### Releasing this repo's modules

**Leave `version` in `module.json` alone: the release stamps it.** Modules
release on their own tags (`<module-id>@<version>`) from
`.github/workflows/modules.yml`, which builds them with `kroma stamp`:

1. Each module is built at its published version, or at a later one its
   `module.json` names.
2. A bundle whose bytes then differ from the published one takes the next
   version, from the squash titles that touched `modules/<id>` since its tag:
   below 1.0 a breaking change (`!` or a `BREAKING CHANGE:` footer) bumps the
   minor and anything else the patch, so a `^0.4.0` range keeps holding; from
   1.0 on, `feat` bumps the minor and a breaking change the major. A bundle that
   moved through a crate it links, with no commit of its own, takes a patch.
3. Only those modules are built again, and `module.json` in the tree is put back
   as it was: the version lives in the bundle, the tag and the catalog.

Write a version in `module.json` only to force one: a 1.0, or the floor a peer's
`dependencies` range has to reach (`kroma check` compares those ranges with the
versions in the tree). The Store decides "update available" by comparing
versions, which is why a bundle never moves under a published one.

`bun run kroma stamp && bun run kroma release --dry-run --repo <owner/repo>`
gives CI's verdict locally. Full shape in
[`docs/modules-as-kmod.md`](../docs/modules-as-kmod.md#the-release-train).

## Checks

```bash
bun run modules:check      # every manifest valid, every frontend typed, clippy clean
bun run modules:test       # cargo test in every module workspace
bun run modules:test:wasm  # the same tests built for wasm32-wasip2, each one a component
bun run modules:clippy     # cargo clippy --all-targets in every module workspace
```

`modules:test:wasm` runs every test the way the module runs: as a component on
the server's own host, in an instance of its own, with one thread, no socket,
a real database behind `sql`, and each folder at its own path (WASI refuses an
absolute symlink that a native build follows). `testing::serve` answers
in-process there, so a point's round-trip test still runs, and so does every
call to a [`FakeUpstream`](#tests). A test that still cannot run in a component
says why, and the reason shows in the report:

```rust
#[test]
#[cfg_attr(target_family = "wasm", ignore = "binds a test server, and a component holds no socket")]
fn every_call_carries_the_credential() {}
```

Every test binary built with the SDK's `testing` feature is also held to its
module's `module.json`: a `Fetch` made for a purpose that no
`permissions.net.connect` entry declares panics where it is made, naming the
purpose, because the host refuses every such call. Only the purpose is
compared, since a test server on loopback never matches a declared host.

### Tests

A route test serves the module the way the host does, then calls it:

```rust
use kroma::prelude::*;
use kroma::serde_json::json;
use kroma::testing::TestApp;

#[kroma::test]
async fn a_note_added_to_a_title_is_listed_for_its_author() {
    let app = TestApp::new(Notes).signed_in(User::fixture());

    app.post("/notes/movie-1", json!({ "body": "rewatch the ending" })).await.expect(201);
    let notes: Vec<Note> = app.get("/notes/movie-1").await.json();

    assert_eq!(notes[0].body, "rewatch the ending");
}
```

`TestApp::new` applies the module's schema (`migrations()` and `steps()`) to a
database of its own, builds its state, and mounts its routes and its point
routes. `signed_in` gives every call the session of the account it names:
`User::fixture()` is `ana`, holding no permission, `.with(Permission::SettingsManage)`
adds one, `.named("sam")` makes a second person, and `app.anonymous()` calls
with no session. `get`, `post`, `put`, `patch` and `delete` send JSON and read
the answer whole. `expect(201)` fails naming the call, its status and its body,
and `json()` reads the body as any `Deserialize` type. `app.ctx()` reaches the
database the routes wrote, `app.host()` what they published, and
`TestApp::with_host` starts from a `StubHost` the test set up first.
`#[kroma::test]` is `#[tokio::test]` on the runtime `kroma` re-exports, so a
module needs no `tokio` of its own.

A server the module calls is a `FakeUpstream`, answered inside the test process
with no socket:

```rust
use kroma::testing::{FakeUpstream, Received};

let sab = FakeUpstream::new().get("/api", |call: &Received| match call.query("mode").as_deref() {
    Some("version") => json!({ "version": "4.3.2" }),
    _ => json!({ "queue": { "slots": [] } }),
});
let engine = Sabnzbd::new(&ClientDef { url: sab.url(), api_key: "key".into() });

assert_eq!(engine.test().unwrap(), "SABnzbd 4.3.2");
assert_eq!(sab.requests()[0].query("apikey").as_deref(), Some("key"));
```

Every `Fetch` to `sab.url()` (`http://upstream-<n>.test`) is held to the
purposes `module.json` declares, recorded, and answered by the first route that
matches its method and path. A call no route matches answers `404` naming it,
unless a `fallback` catches it. A handler returns JSON, a string, a
`(status, body)` pair, or a `Response` with headers. A call made through a
SOCKS5 proxy is not answered, since it would reach the server only through that
proxy. Nothing binds a socket, so these tests run under `modules:test:wasm` too.
A module written on `kroma-module-sdk` reaches the same types as
`kroma_module_sdk::testing::{FakeUpstream, Received}`.

A module UI test imports `moduleHost` from `@kromatv/module-sdk/testing`
instead of mocking the SDK:

```ts
const host = moduleHost({ 'POST /acquisition/titles/show/1399/search': VIEW });
const { result } = renderHook(() => useTitleSearch('show', 1399), host);
```

The SDK's own hooks run for real under it. `useT` returns each key, followed by
its variables as JSON (`acq.short.score {"score":10,"need":50}`), and `echoT`
does the same for code that takes a translator directly. `useFetch` and
`usePoll` run on a fresh query cache that never retries. The module's API
answers from the object passed in, keyed by verb and path, and the caller's
schema parses each answer. An `Error` answers `500` with its message, and a
route left out answers `404`. `host.requests` lists what was sent as
`{ route, body }`, and `host.emit(type, fields)` delivers a server event to
`useServerEvents`. A test with no `vi.mock` runs in the fast shared vitest
project.

### Auditing your module

```bash
bun run kroma audit modules/tv.kroma.notes   # one module
bun run kroma audit                          # every module under modules/
```

`kroma audit` builds the component and starts it alone, with no server beside
it: the supervisor and component host the server uses, a network that writes
down every connection and lets none out, and a host that holds no library, no
account and no secret. Then it makes the module work, and prints what it
attempted beside what `permissions` declares:

```
tv.kroma.notes 1.2.0

Declared
  net.connect  {"purpose":"metadata","to":["api.example.org"]}

Connections attempted
  ok            metadata  api.example.org:443
  NOT DECLARED  telemetry  stats.example.org:443

1 attempt outside the declaration.
```

It exits non-zero on anything `NOT DECLARED`: a connection no `net.connect`
entry covers, a program `run` does not name, a file asked of the host outside
the folders the module holds. CI runs it on every module here (`Module audit`).

On its own an audit runs every job the module registers, sends every event
topic it listens on and calls every method of every point the module answers,
when the point is its own or is defined by a module in the folder beside it. A
point the core defines lists no methods anywhere, so those calls, and whatever
else the module should be asked, go in an `audit.json` beside `module.json`:

```json
{
  "settings": { "indexerUrl": "https://indexer.example.org/api" },
  "requests": [
    { "path": "/search?q=dune" },
    { "method": "POST", "path": "/_port/embedder/embed_batch", "body": { "texts": ["dune"] } }
  ]
}
```

`settings` are what the module finds set when it asks the host, and what a
`setting:<key>` destination in `net.connect` resolves to. `requests` are made
in order once the module is up, a `GET` unless one names a method. Nothing
leaves the machine: every connection is refused after it is written down, so a
request that needs an answer from the network sees a refusal, and the attempt is
what the audit is for.

An audit judges what the module did while it was driven. A path the requests
did not take is a path it did not see.

`id` must be reverse-DNS (`^[a-z0-9]+(?:\.[a-z0-9-]+)+$`) and unique, and
`version` semver: `kroma check` refuses a manifest that is not, and `kroma
release` refuses one it cannot order against what is published.
