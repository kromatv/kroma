# The module system

How a module extends KROMA, how a module extends another module, and why the
core knows none of it.

[`modules-as-kmod.md`](modules-as-kmod.md) covers packaging, running,
supervision and release. That layer works. This document is the contract layer,
which did not: the core compiled every module's vocabulary, and a module type
nobody had written yet had nowhere to declare itself.

## What a module has to be able to do

These are the acceptance tests for the whole design. A module can:

1. Add HTTP routes, user-facing UI and admin UI.
2. Own its data, and reach a declared slice of the core's.
3. Read and write settings, declare and run scheduled jobs, send notifications,
   publish events AND react to them, act as the signed-in user under the
   permissions it declares.
4. Call another module without naming it, without linking it, and without either
   one being installed when the other was built.
5. **Define an extension point of its own, and be extended by modules that did
   not exist when it shipped.** The download manager defines
   `tv.kroma.torrents/client`; qBittorrent, Transmission, SABnzbd and NZBGet
   answer it. Neither the core nor the download manager was edited to add the
   second one, and a client says which protocols it downloads through the point
   itself (RFC 721).
6. Ship, version and release on its own tag, with no core release.

And the constraint that shapes everything: **the core knows the mechanism and
never the meaning.** It routes calls between modules whose purpose it cannot
name.

## The kernel

Five primitives. None of them mentions a domain.

| Primitive | What the core does | Where it lives |
| --- | --- | --- |
| Lifecycle | install, enable, spawn, supervise, health, uninstall | `kroma-module-supervisor` |
| Declaration | read each manifest's defines / contributes / consumes | `kroma-module-manifest` |
| Resolution | point name to the live contributions answering it | `Supervisor::contributions` |
| Transport | an authenticated JSON call to one contribution | `kroma-module-host` |
| Host capabilities | settings, storage, events, jobs, notifications, session | `/api/_host/*` |

Everything a module does with another module is resolution plus transport.
Everything a module does to the server is a host capability. There is no third
thing, and no place for a trait describing what a module is for.

## The extension point

A point is a named, versioned place where behaviour can be plugged in. Its name
is namespaced by the module that defines it, so ownership is legible and two
authors cannot collide:

```
tv.kroma.torrents/client
tv.kroma.indexer/engine
```

The handful the CORE calls are bare: `acquisition`, `transcriber`, `embedder`,
`network`, `network-policy`, `trailer`, `importer`, `home-row` and `together`. The core has no manifest to define one in
and nothing else may define one. A bare name is the core's; a name with a `/`
belongs to the module before it.

Three manifest verbs, and every module may use all three:

```jsonc
// tv.kroma.torrents — defines a point, and answers it itself
"definesPoints": [
  { "name": "client",
    "methods": ["test", "add", "status", "pause", "resume", "reannounce", "remove"] }
],
"contributes": [
  { "point": "tv.kroma.torrents/client", "id": "rqbit" }
],
"consumes": [
  { "point": "tv.kroma.indexer/torrent-fetch" },
  { "point": "tv.kroma.vpn/proxy", "optional": true }
]
```

```jsonc
// tv.kroma.engine.qbittorrent — answers someone else's point
"contributes": [
  { "point": "tv.kroma.torrents/client",
    "id": "qbittorrent", "label": "qBittorrent", "fields": [ /* its own config */ ] }
]
```

`version` defaults to 1 on both sides, so it is written only when a point moves
past its first major.

This replaced three overlapping declarations that all said the same thing.
`provides` was the capability advertisement the admin UI read, `ports` was the
RPC advertisement resolution read, and `requires` was a capability KIND with no
owner. One fact, written three ways: an engine advertised `download-client`
under two of them and the third was the same fact a third time.

### Why this is recursive, and why that is the whole trick

The core resolves `tv.kroma.torrents/client` by matching a string against
installed manifests and answering with endpoints. It does not know that
the string means torrents, or downloads, or anything. So a module defining a
point is not a special case of the core defining one: **it is the only case, and
the core is just a module that happens to ship in the binary.**

The old model could not do this. `DownloadClientHost::register_engine` took a
`fn(&mut DownloadClientRegistry)`, so an engine plugged a factory into the
manager's process by function pointer. That requires one address space, which is
why qBittorrent and Transmission could not be modules of their own. Inverting it
fixes the break and removes the registry: an engine serves the methods, and the
manager calls whichever endpoints resolution hands it.

### How many answers a point has

A point that takes one answer is contributed without an `id`; one that takes
several has an `id` per contribution, and that is the whole declaration — there
is no separate cardinality field to keep in step with it. A consumer either takes
what resolution hands it or names the instance it wants:

- **All of them.** Acquisition searches every indexer the
  `tv.kroma.indexer/search` contribution reports and merges.
- **The one the operator picked.** A download goes to the client chosen in
  settings, keyed by point name. That choice is the operator's, so it lives in a
  core setting and never in a consumer's code.

Resolution therefore returns a list, always. `Supervisor::port_endpoint`
returning the first manifest that matched was silently wrong the moment two
modules answered the same name, which is already true of
`tv.kroma.torrents/client` (five answers) and `tv.kroma.indexer/engine` (two).

### Versions

A point declares a major. A contribution declares the major it was built
against. The supervisor finds the definer from the point's own name and skips a
contribution that answers another major, saying so on that module's own log
rather than failing a request an hour later. Within a major, evolution is additive only:
a new field must default, because the two ends were built at different times from
different sources and the operator installed whichever pair they installed.

The slice of the core database a module reads has a version too, the core
schema's. `kroma build` records the one a module's grant needs as `engines.core`,
and a server refuses a module that needs a newer one, or one built before it
changed a table the module reads in a way the module would read wrongly (see
[`engines`](modules/reference.md#engines)).

## The rule that keeps the core ignorant

The core does define a few points, because a host with no hooks cannot be
extended in any way that touches it. The test for whether a hook belongs to the
core is one question:

> Can you name it without naming a module or a vendor?

`tmdb_api_key` fails badly. `whisper` fails: it is a model's name, so only one
implementation could ever answer it. `embedder` and `transcriber` pass — the
search pipeline genuinely needs embeddings and the subtitle service genuinely
needs transcription, and neither word names who provides it. `trailer` passes
for the same reason: the catalog needs a title's trailer as one playable file,
and the word names neither the site it comes from nor the module that fetches
it. `importer` passes: the core needs another media server's household
described in neutral terms, and the word names neither a vendor nor a module.
`home-row` passes: the home page takes rows from outside the core, and the
word says where they go, not who fills them. `together` passes: the player
needs rooms where people watch one title at the same moment, and the word says
what people do, not who keeps the rooms.
`pipeline-stage` passes. `metadata-provider` passes. `search-ranker` passes.

An earlier draft of this rule failed `embedder` and `transcriber` too, on the
grounds that they exist because a vector module and a whisper module exist. That
was too strong, and worth recording as a correction rather than quietly fixing:
the core's outbound calls are allowed to name a CAPABILITY it needs. What they may
not name is a vendor, a model or a module. By that reading `Whisper` was the only
real offender, and `HostCtx::tmdb_api_key()` is now `secret(name)`.

### The core names them, and declares nothing

Naming a capability is as far as it goes: there is no trait a module implements.
`kroma-engine/src/ports.rs` used to hold `Embedder` and `Transcriber` — two
traits, in the core, describing what a module does — and it is gone. What the
engine has instead is one generic type:

```rust
// kroma-engine/src/point.rs
pub struct Point { /* a name, and how it resolves */ }
impl Point {
    pub fn call<B: Serialize, T: DeserializeOwned>(&self, method: &str, body: &B) -> Option<T>;
}
```

`state.embedder` is a `Point`, and `services/embeddings.rs` is how the core's own
search uses it: four free functions over JSON, which nothing outside the crate
implements. Subtitle generation takes the transcription step as a closure the
composition root supplies, so the engine holds no type for who transcribes. A
module answering either point implements nothing this repo declares.

`None` is the whole absence story: no module, an unreachable one, or an answer
this build cannot read all read the same to the caller, and the feature degrades —
no recommendations, or a generation that fails with a reason. `NoopEmbedder`, the
in-process stand-in that used to exist for this, is gone with the trait.

So the core's hook set is small, closed, about the core's own concerns, and
type-free. Everything else is a point some module defined, and the core has no
opinion about any of it.

## The wire

```
POST /_port/<point>/<method>         on the answering module's Unix socket
Authorization: Bearer <that module's port token>
{ ...request json... }
->  { "Ok": ...json... } | { "Err": "message" }
```

The caller never builds the address. `/_host/contributions` hands it a base URL:
the core's `/api/module/<id>` reverse proxy on `host.sock`, which a component
reaches through its `host-api` import. The answer's token is empty. The host
names the caller on that hop with its module token, the proxy forwards only a
method of a point the caller's manifest consumes or defines, and it puts the
peer's port token on the call itself.

There is no shared type. The two ends ship on separate tags at separate versions
and the operator installs them independently, so a shared Rust type proves the
ends agreed *at build time in this repo* and says nothing about the pair actually
running. The old contract crates admitted it in their own doc comments while
carrying 4000 lines of hand-written client, trait and route boilerplate over
`call()` and `contributions()`, which are ten lines and already generic.

What is shared is a FILE. The definer writes each point's contract in
`points/<definer>.json`, and every module that speaks the point keeps a pinned
copy of it: each side owns its pinned copy of the contract, frozen at the tag it
was built on. `kroma check` holds the copies to the manifests, to the definer's
file and to its last release, and `kroma point sync` refreshes a copy.
`kroma::contract!` generates each side's types, its `Provider` and its `Peer`
from that copy when the crate compiles; see
[Define, answer and call a point](modules/points.md). The core's nine points
are in `server/crates/kroma/points/core.json`, which `kroma::points` is
generated from. The contract is never put in the `.kmod` or read by the server:
it changes nothing an installed module does.

The path carries the point's FULL name, which is the same string the caller
resolved with (`call_point` builds it), so nothing has to hold a point name and
an unrelated URL prefix and keep the two in step.

One token per answering module, not one per point: the core checks the point on
the hop from the caller, where it knows who is calling, so no module ever holds
a peer's port token.

The rules every reader and writer keeps, for every point at every version:

- **W1 Path.** `POST /_port/<point>/<method>`, with the bearer port token.
- **W2 Envelope.** A method's envelope is fixed for the life of a major:
  - `result` (the default): HTTP 200 with `{"Ok": T}`, or `{"Err": "<text>"}`
    for a refusal.
  - `bare`: HTTP 200 with `T`, or HTTP 502 with the text.
  - `bytes`: HTTP 200 octet-stream, HTTP 502 with the text, or 404 when there
    is nothing.

  Bare today: `tv.kroma.torrents/client` `status`, `tv.kroma.torrents/grab`
  `gate-open` and `held`, all of `tv.kroma.torrents/vpn`, and the `embedder`,
  `transcriber`, `network` and `network-policy` points. Bytes:
  `trailer` `read`. Every other method uses `result`.
- **W3 Unknown fields** are ignored by every reader, at every depth.
- **W4 Missing fields** read as `0`, `""`, `false`, empty or none, and `null`
  reads the same as missing.
- **W5 Writers emit every field.** None is written as `null`, unless the field
  is marked `omit` in the contract (left out when none, or when empty).
- **W6 Asks are read leniently.** A provider ignores `content-type`, reads an
  empty body as the default ask, and answers an unreadable one with 422 and
  text. A consumer sends `{}` with `content-type: application/json` to a method
  that takes no ask.
- **W7 Unknown enum values** read as the enum's `other`, and an unknown tag of
  a tagged union as its `other` variant.
- **W8 An unserved method** answers 404: the route is not mounted, or an
  optional method is not implemented. The consumer reads it as "not served",
  not as an error from the provider.
- **W9 Bounds.** An ask is bounded by the method's `askBytes` (2 MiB unless
  stated), and the consumer waits the method's `seconds` (60 unless stated).
- **W10 Majors never meet.** The supervisor resolves a consumer only to
  providers of the same major, and within a major W3 to W7 make every old and
  new pair work.

A point's method list lives in the definer's manifest too, so the store can
warn when a consumer wants a method the installed provider does not serve.

One consequence worth stating: with JSON on the wire and no crate to link, a
module does not have to be Rust. It has to read the runtime env, speak
`/api/_host/*`, and serve `/_port/*`. That was theoretically true before and
practically false.

## The `importer` point

One of the nine bare points, from [RFC 719](rfcs/719-guided-setup-and-import.md). An
importer reads another media server and describes its household. The core pulls
from it page by page, decides what each thing becomes and does every write. An
importer holds no slice of the core database.

It is the one core point whose JSON two independent modules are written
against, so it is written out here. The core's structs are in
`kroma-domain/src/import` (what it reads) and
`kroma-engine/src/services/importers` (what it sends). An importer declares its
own.

| Method | The core sends | The importer answers |
| --- | --- | --- |
| `connect` | `{ fields }`, the sign-in form by field key, or `{ pending }` | `{ status: "ready", signIn, servers: [{ id, name, address }] }`, or `{ status: "pending", pending, url, expiresAt }`, or `{ status: "refused", reason, message }` |
| `survey` | `{ signIn, server }` | `{ libraries: [{ id, name, kind, folders }], users: [{ id, name, email, signedIn, allLibraries, libraries, finerLimits, stateLocked, stateNeeds }], counts: { titles, states, plays }, leftBehind }` |
| `titles` | `{ signIn, server, library, cursor, limit }` | `{ titles: [{ id, kind, paths, title, year, ids, series: { title, year, ids }, season, episode }], next }` |
| `states` | `{ signIn, server, user, library, cursor, changedSince, limit }` | `{ states: [{ title, watched, playCount, positionMs, durationMs, lastPlayedAt, favourite }], next }` |
| `plays` | `{ signIn, server, cursor, changedSince, limit }` | `{ plays: [{ id, user, title, playedAt, durationMs }], next }` |
| `unlock` | `{ signIn, server, user, pin }` | `{ status: "unlocked" }`, or `{ status: "refused", reason, message }` |
| `forget` | `{ signIn }` | nothing: the importer has deleted the sign-in |

`ids` is `{ tmdb, imdb, tvdb }`. Each answer comes in the envelope every point
uses, `{ "Ok": ... }` or `{ "Err": "why" }`. What each field means, with an
example of every answer, is in
[The importer point](modules/importer-point.md).

Four rules keep it readable in both directions as it grows:

- **An id is an opaque string of the other server.** The core sends back what
  it was given and reads nothing into it.
- **A name says its unit.** `Ms` is milliseconds. `At`, and `changedSince`, are
  unix seconds.
- **Every field but an id may be missing, and a missing one has one meaning.**
  A boolean is false, a list is empty, a number or a string is unknown. So a
  user with neither `allLibraries` nor `libraries` saw no library, which is the
  safe reading. A kind or a refusal reason the core does not know reads as
  `other`.
- **Growth is a new optional field.** Each end ignores a field it does not
  know.

The core treats an answer as untrusted input. It reads at most the bytes the
method allows (64 KiB for `connect`, 2 MiB for `survey`, 4 MiB for a page) and
refuses a larger answer whole, before it parses anything. It then parses into
its own structs and refuses an empty or oversized id, a page with more rows
than it asked for, and a sign-in link that is not `https`.

The sign-in to the other server never reaches a core table. `connect` hands
back a reference, `signIn`, and every later call names the sign-in by it. The
importer keeps the sign-in in its own database, so uninstalling the importer
removes it.

The PIN that `unlock` carries is the other secret the core passes through. It
sends it once, keeps it nowhere, and masks it in anything the importer says
back before that reaches a log or a response.

The owner reaches this through five routes under `/api/admin/importers`, all
behind `settings.manage`: the list of importers (the installed ones, then the
ones the official registry offers), `connect`, `survey`, `unlock` and `forget`.
`titles`, `states` and `plays` have no route. The import job calls them.

## Points are not libraries

Shared *computation* is not an extension point and must not become one. The
release-name parser scores every release of every search; a localhost round trip
per release is slower than the code it replaced. Same for the naming engine.

The rule: **a point method is a coarse operation. If you would call it in a
loop, it is a library.** A library is an ordinary versioned crate that its
consumers link, exactly like serde, and it has no manifest, no point and no
endpoint. `kroma-scene` and the naming engine are libraries. They were listed
under `ports/` and should not have been.

## What the host offers a module

Shipped and generic: settings read/write (the core's own credentials excepted,
see below), the settings it declares under `config`, drawn as a form on its
admin page and read back through `/_host/config`, its own SQLite file plus a
declared and authorizer-enforced slice of the core database, event publish,
notifications, session lookup and permission checks, i18n with the module's own
catalogue first, admin routes reverse-proxied under `/api/module/<id>/*`, a
frontend remote.

**The settings callback is not a way into the operator's credentials.** A key is
reachable on `/_host/setting{,s}` only when the core declared that a module may
reach it, beside the key's default. Anything else is refused on both directions.
So the keys only the core consumes (mail, LLM, the push private material, the
ticket signing key, the library and download folders) and the registry list the
Store installs from are refused because they say so, and an identity the server
mints for itself is refused because nothing hands it out. The core owns that
decision; the supervisor only asks, so it still knows nothing about what any
module is for.

**A module reaches only the keys it declared.** The supervisor mints every module
its own token, which the host adds to the module's callbacks, so a callback names
its caller, and `settings: { read, write }` in that module's manifest says which
core keys it uses. A key the core hands out reaches a module that named it for
that use and no other, whether it is a preference (the naming templates, the
download limits) or a credential whose consumer is a module (the WireGuard config
goes to the module that brings the tunnel up, and to nothing else installed). A
caller the core cannot name, and a manifest with no `settings`, holds no
declaration and reaches nothing. A refusal is a `403` naming the key and the
declaration to add, and it is said on the module's log. An update that adds a key
to `settings.write` waits for the operator like one that widens `permissions`.

Withholding by default is what makes this survive the next key. The guard used to
be a deny-list plus a test that swept key NAMES for `password`, `token`, `secret`
and `credential`, and `mediaTicketKey` carries none of those words: it shipped
readable until review caught it. The name sweep is still there, now checking that
a credential-shaped name is the core's unless a module runs on it, but it is the
second net rather than the only one.

Four gaps stand between that and "a module can do whatever we want":

- **A module cannot define a permission.** `Permission` is a closed enum whose
  `parse` DROPS an unrecognised stored string, so opening it would turn every
  value previously dropped from a user's row into a live permission on existing
  data. That is an auth change on stored records, not a refactor, and it is the
  one gap here still worth a deliberate decision. `manifest.permissions` used to
  advertise it: no module ever populated the field and nothing read it, so it is
  removed rather than left lying.
- **`tmdb_api_key()` named a vendor** in a general contract. Closed: `HostCtx`
  now has `secret(name)`, the callback API answers `/_host/secret?name=` and
  `/_host/metadata-language`, and the core's three callers ask for `"tmdb"`. The
  contract no longer grows a method per provider, and a host that does not know a
  name answers `None` rather than a different secret.

Two of the four gaps this list used to name were wrong, and checking them is what
found it. **Jobs already work**: the host registers a module's `jobs()` with
the core scheduler over `/api/_host/register-job` when the module starts, and
the core fires them by POSTing `/_job/run/{key}`, so they appear in the admin
job list like an in-core one. And **events are two-way now**, see below.

## Extending a module's frontend

The backend recursion above holds on the frontend too. A module ships a
Module Federation remote, adds routes and admin pages, and fills the slots the
core's pages open: `module.json` lists them under `ui`, so the server knows them
without loading the remote, and `defineModule` gives a component for each, held
to that list by the types `kroma check` writes. Each module's part of a slot
renders in its own error boundary and Suspense.

A module opens slots too, so qBittorrent's settings panel can appear inside
the download manager's page without the download manager importing it. The
shape matches the backend: the slot is named `<definer>/<name>` and described
in the definer's contract file beside its points, with the props its page
hands each component. A filler pins that file and lists the slot under `ui`
like a core one, and `kroma check` holds the two together.

## Trust, stated honestly

A module is a WebAssembly component the server runs. It reaches what its
manifest declares and the operator accepted, through the host, and nothing else:
the storage grant is enforced by SQLite's authorizer in the host, which holds the
file, so it binds a module that does not cooperate. The programs a first-party
module starts (`run`) are the exception: they are processes of the server's user,
and [module security](module-security.md#what-the-component-does-not-contain)
names each one. The official registry is pinned and every artifact
sha256-verified. A third-party module starts no program, so for one the
manifest the consent screen showed is the whole of its reach.

## Not solved here

**Cross-module workflows have no transaction.** Acquisition grabs, torrents
records, the import runs. Three modules, no rollback. Today this is implicit;
it needs idempotency keys on the grab and a reconciliation job, or an explicit
statement that the ledger is eventually consistent and how it heals.

**Startup order.** A consumer already has to handle "nothing answers this point"
on every call, which is the right shape. Telling the OPERATOR is done: both module
list endpoints report `unmet`, the points a module consumes that no enabled module
answers, and the admin row draws an "Inert" chip naming them. Before that,
disabling the last download engine left acquisition running, answering nothing,
and reporting itself healthy.

## What changed, and what has not

Phases 1 through 5 have landed. Each was green on `cargo clippy --workspace`,
`cargo test --workspace`, `bun run modules:clippy` and `bun run modules:test`.

1. **Resolution, done.** `HostCtx::contributions(point) -> Vec<Contribution>`
   replaced `port_endpoint`, which answered with the FIRST manifest that matched
   and was therefore wrong the moment two modules answered one name. A
   contribution carries the instance it registered under, so a consumer can fan
   out over every indexer or pick the download client the operator chose.
   `point_resolver` re-resolves per call; `/api/_host/contributions` is the
   callback.
2. **The contract layer, deleted.** `kroma-module-sdk/src/ports/` is gone: 4000
   lines of trait, client, route builder and resolver, inside the core workspace,
   describing what six modules were for. Each module declares the structs it
   reads, calls a peer by point name, and serves its own `/_port/<point>/<method>`
   routes. The naming engine and the release parser became libraries under
   `modules/lib/`, because a function called once per imported file or once per
   scored release is not an extension point.
3. **The core stops naming modules.** `server/Cargo.toml` deps no crate under
   `modules/`. `api/requests/acquisition.rs` forwards opaque JSON to whatever
   answers `acquisition`; `boot/embedder.rs` and `boot/transcriber.rs` resolve by
   point name. `kroma-whisper` and `kroma-vector` left the binary
   along with `semantic-embeddings` and the four `whisper-*` features, which had
   been compiling candle into the server for code no file under `src/` reaches.
4. **The engines inverted, and the recursion is real.** The download module
   defines `tv.kroma.torrents/client` and answers it for the `rqbit` engine it
   starts. qBittorrent and Transmission are their own modules answering
   the same point under their own kind, each with its own component, its own routes
   and its own structs; the download module deps neither, and resolves whichever answers
   the kind a client row names.

   This one fixed a bug rather than only a shape. `register_engine` took a
   `fn(&mut DownloadClientRegistry)` and `DownloadClientCtx` carried the embedded
   handle as an `Arc<dyn Any>`, so an engine had to share the download module's
   address space, and both `.kmod`s shipped with NO binary at all: the supervisor
   could never have spawned them. They were installable in name only. Inverting it
   deleted the registry, the ctx and the host trait, and now `kroma build`
   packs a component for each.

   The engine is stateless about which client it serves: an operator may have two
   qBittorrents, so the row's URL and credentials travel with every call rather
   than being held by the engine module. `RemoteEngine` pins its endpoint for the one
   call it is built for, because the monitor builds one per active download every
   five seconds and re-resolving per method would double the callbacks to learn the
   same answer twice.

Three things the deletion bought that were not the point but are worth naming.
An indexer's `api_key`, base URL and settings JSON stopped crossing a process
boundary to consumers that read none of them. Eight fields of engine bookkeeping
stopped crossing to the import pass. And the first consumer-side wire test failed
immediately, because a struct was not `#[serde(default)]` and a leaner provider
payload would have broken every external search: a shared type had been hiding
that, since the two modules release on separate tags.

5. **Events are two-way.** A module declares topics on its `ServerModule` and
   handles them in `on_event`; the host registers them when the module starts,
   the runtime serves `/_event/{topic}`, and the core reads its own bus, matches
   each event's `type` against what modules asked for, and POSTs it to each
   subscriber. Before this a module could publish onto the bus and never hear
   it, so it could be called BY another module but never react to one.

   Push rather than a stream a module holds open, for the same reason jobs are
   push: the supervisor already knows every module's socket, a restarted module
   needs no reconnection, and there is no connection to leak. The costs are
   stated where an author will read them — opt in per topic because the bus
   carries playback progress, delivery is best-effort so anything that must not
   be missed belongs in a job, and an event addressed to one user is not
   delivered to a module because a module is not a user.

   The core still learns nothing about what a topic means. It matches a string it
   was handed against a string a module asked for.

Two things an engine module does not do yet, both because no engine reads them:
`only_files` (file selection is the rqbit engine's) and a pre-fetched
`torrent_bytes` (an external client takes a URL). Adding either is a new key,
which is additive; `list_files` answers "unsupported" without a round trip,
because no external client exposes a list-only add.

6. **The manifest says it once.** `definesPoints` / `contributes` / `consumes`
   replaced `provides` / `ports` / `requires` across the Rust manifest,
   `packages/registry`'s zod schema, the admin UI and twelve `module.json` files.
   Every point a module defines is namespaced by its id, so resolution reads one
   declaration and a major mismatch is caught against the definer's own number.

   The schema stays at **2**. Nothing is deployed, so there is no bundle in the
   wild spelling these fields the old way, and a version whose only purpose is to
   describe a state that never shipped is a version to maintain for nothing. What
   guards an old server reading a new bundle is `engines.server`: every module
   floors at `>=0.1.39`, and the twelve move to 0.3.0 together with their
   dependency ranges, because the point names changed and a 0.2.x peer resolves
   nothing.

   It moved to **3** later, when every module became a WebAssembly component and
   the native seam went away (see [`modules-as-kmod.md`](modules-as-kmod.md)).

   The indexer's Torznab point went with it. `torznab` was a protocol name at the
   top level; it is now a contribution to `tv.kroma.indexer/engine` under the kind
   an indexer row stores, so a module answering a protocol nobody here has heard
   of is reached with nothing changed on the indexer's side. A `prowlarr` row pins
   that.

7. **The core's two traits are gone.** `kroma-engine/src/ports.rs` declared
   `Embedder` and `Transcriber`; the engine now holds a generic `Point` and calls
   JSON on it (see [the rule](#the-core-names-them-and-declares-nothing) above).
   A module answering `embedder` or `transcriber` implements nothing declared
   here, which is what makes a capability nobody has thought of — a video encoder,
   say — no different from these two: a point name, a payload, and no core edit.

What has NOT landed:

8. **Module-declared permissions** are untouched: they need a decision about
   stored auth data, not a refactor (see above). Frontend slots, the core's and
   a module's own, and the point graph in Admin have since landed.

## How we know it worked

A module type nobody here has thought of ships without a core release, and a
module can be extended by one that did not exist when it shipped. The second half
is now true out of process: a `.kmod` contributing `tv.kroma.torrents/client`
under a new id is picked up by the download module at runtime, and neither the
core nor the download module is edited to accept it.

Mechanically, today: `server/Cargo.toml` deps no crate under `modules/`; no crate
under `server/` names a module's domain in a type, trait or function; the nine
point names the core holds, `acquisition`, `transcriber`, `embedder`, `network`,
`network-policy`, `trailer`, `importer`, `home-row` and `together`, are bare capability names in its own route table and composition root. The remaining
`tv.kroma.*` and point-name hits under `server/` are test fixtures and prose.
