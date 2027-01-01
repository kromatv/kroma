# Define, answer and call a point

A module never names another module. It asks the host which modules answer a
point, and calls the methods that point's contract describes. This guide
defines a point, answers it, calls a point another module answers, and pins a
copy of another module's contract.

## How points are named

The module that defines a point names it `<its id>/<local name>`, such as
`tv.kroma.torrents/vpn`, so two authors cannot collide. The nine points the
core calls are bare: `acquisition`, `transcriber`, `embedder`, `faces`, `network`,
`network-policy`, `trailer`, `importer` and `home-row`. Only the core defines a bare
point, and their contract is
[`server/crates/kroma/points/core.json`](../../server/crates/kroma/points/core.json).

`module.json` says what the module does with each point:

- `definesPoints: [{ name, version?, methods? }]` invents a point. `name` is
  the local name, and `methods` lists what the point asks of a module that
  answers it, so the Store can warn when an installed provider lacks one.
- `contributes: [{ point, version?, id?, label?, fields?, flow? }]` answers a
  point, its own included. `id` names this answer, for a point several modules
  answer at once, the way the admin picks a download client. It is absent for
  a point that takes one answer. `label`, `fields` and `flow` draw the admin's
  form for adding one, so an engine the admin adds is declared here and
  nowhere else.
- `consumes: [{ point, version?, id?, optional? }]` calls a point. It names
  what has to answer, never which module. When an entry that is not optional
  has no answer, the admin shows the running module as inactive.

A call leaves through the component's `host-api` import and reaches the
answering module through the core's `/api/module/<id>` proxy. The proxy
forwards it only when the caller's manifest consumes or defines the point, and
refuses every other route of the peer.

## Define a point

A point is written down once, by the module that defines it, in
`points/<its id>.json` beside `module.json`. This is the `vpn` point of the
downloads module, from
[`modules/tv.kroma.torrents/points/tv.kroma.torrents.json`](https://github.com/kromatv/modules/blob/main/modules/tv.kroma.torrents/points/tv.kroma.torrents.json),
cut to two of its four methods:

```json
{
  "$schema": "https://modules.kroma.tv/schemas/1/points.json",
  "definer": "tv.kroma.torrents",
  "points": {
    "vpn": {
      "version": 1,
      "revision": 1,
      "answers": "one",
      "methods": {
        "status": { "answer": "VpnStatus?", "envelope": "bare" },
        "restart": { "answer": "bool?", "envelope": "bare" }
      }
    }
  },
  "types": {
    "VpnStatus": { "fields": { "connected": "bool", "exitIp": "string?", "paused": "bool" } }
  }
}
```

The two methods left out are `seal-check` and `bandwidth`, which takes an ask,
`BandwidthAsk`. The module lists the point in `module.json`:

```json
"definesPoints": [{ "name": "vpn", "methods": ["status", "seal-check", "restart", "bandwidth"] }]
```

- `answers` says who answers: `one` module, every module `named` by its `id`,
  or `every` module at once.
- `version` is the point's major version, and `revision` counts the additive
  changes within it. Both start at 1.
- A method has an `answer`, and may have an `ask`, `envelope`, `optional`,
  `limits` (`askBytes` and `seconds`), `doc` and `examples`. A method without
  an `ask` is sent `{}`.
- The answer comes in the `{ "Ok": ... }` or `{ "Err": "why" }` envelope,
  unless `envelope` is `bare`, the answer as it is, or `bytes`.

Keys are the names on the wire. A type is a struct (`fields`), a string enum
(`enum`, with the `other` value that an unknown value reads as) or a union
(`union`, with a `tag` key or externally tagged). A type expression is a
primitive (`string`, `bool`, `u8` to `u64`, `i32`, `i64`, `f32`, `f64`,
`json`, `unit`, `bytes`), a type name, `T?` (may be null), `[T]`, or `{T}` (a
map with string keys). A field is a type expression, or an object with `type`
and any of `doc`, `aliases`, `omit`, `deprecated` and `secret`.

## Open a slot

The same file lists the slots the definer's pages open for other modules to
fill, under `slots`, by local name:

```json
"slots": {
  "client.settings": {
    "kind": "panel",
    "version": 1,
    "revision": 1,
    "props": "ClientSettingsProps",
    "doc": "A download client's own settings, under the common ones."
  }
}
```

- A local name is kebab-case words joined by dots. A module that fills the
  slot names it `<definer>/<local name>`, here
  `tv.kroma.torrents/client.settings`.
- `kind` is `panel`, a component of the filling module's page, and the only
  kind for now.
- `props` names a struct type of the file: the props the page hands each
  component. Its fields may reach other structs and enums, never a union.
- `version` and `revision` count changes as they do for a point.

The server never draws a module's slot, so `kroma::contract!` accepts the
section and ignores it. [Open a place for other modules](frontend.md#open-a-place-for-other-modules)
draws one and fills it.

## Generate the code

`kroma::contract!` reads `points/<definer>.json` when the crate compiles, from
the crate's folder or the one above it, so `server/` finds the module's
`points/`:

```rust
pub(crate) mod contract {
    kroma::contract!("tv.kroma.torrents");
}
```

It writes each type of the contract, and for each point a module of the same
name, here `vpn`, holding `Provider`, `provide`, `Peer`, `Point`, `POINT` and
one type per method under `method`. A file that does not parse, names a type
it does not define, or holds a type that contains itself fails the compile
with what is wrong.

The core's points need no file: `kroma::points` is the same code for
`core.json`, such as `kroma::points::trailer`.

## Answer a point

1. Implement the point's `Provider`, one `async fn` per method, taking the
   `Ctx` and the ask. This is how the trailers module answers the core's
   `trailer` point, in
   [`server/src/serve.rs`](https://github.com/kromatv/modules/blob/main/modules/tv.kroma.trailers/server/src/serve.rs):

   ```rust
   use kroma::points::{trailer, TrailerFetch, TrailerFetched, TrailerSlice, TrailerVideo};
   use kroma::{blocking, Ctx, Error, Result};

   pub(crate) struct Trailer;

   impl trailer::Provider for Trailer {
       async fn fetch(&self, ctx: Ctx, ask: TrailerFetch) -> Result<TrailerFetched> {
           let max_height = ask.max_height.unwrap_or(DEFAULT_MAX_HEIGHT);
           on_trailers(&ctx, move |trailers| {
               trailers.fetch(&VideoId::parse(&ask.video)?, max_height)
           })
           .await
       }

       async fn read(&self, ctx: Ctx, ask: TrailerSlice) -> Result<Vec<u8>> {
           let trailers = ctx.state::<Trailers>()?;
           blocking(move || {
               let video = VideoId::parse(&ask.video).map_err(not_found)?;
               trailers.read(&video, ask.offset, ask.length).map_err(not_found)
           })
           .await
       }

       async fn forget(&self, ctx: Ctx, ask: TrailerVideo) -> Result<()> {
           on_trailers(&ctx, move |trailers| trailers.forget(&VideoId::parse(&ask.video)?)).await
       }
   }
   ```

   An optional method has a default that answers `404`, which the caller reads
   as not served. `kroma::point::unserved()` is that answer, for a method the
   module serves only sometimes.

2. Mount it in the module's `points`:

   ```rust
   fn points(&self) -> Router {
       trailer::provide(serve::Trailer)
   }
   ```

3. Add the answer to `module.json`:

   ```json
   "contributes": [{ "point": "trailer" }]
   ```

`provide` serves `POST /_port/<point>/<method>`. Only the host reaches those
routes, and it forwards a module's call to one of them only when that module
consumes or defines the point.

## Call a point

The VPN module reads the download engine's kill switch through the `vpn`
point, which the downloads module defines.

1. Pin the definer's contract in the module's `points/` folder with
   `bun run kroma point add tv.kroma.torrents`: here
   `points/tv.kroma.torrents.json`. See
   [Keep a copy of another module's contract](#keep-a-copy-of-another-modules-contract).
2. Add the call to `module.json`:

   ```json
   "consumes": [{ "point": "tv.kroma.torrents/vpn", "optional": true }]
   ```

3. Generate the code, ask the host for the module that answers, and call it,
   as [`server/src/port.rs`](https://github.com/kromatv/modules/blob/main/modules/tv.kroma.vpn/server/src/port.rs)
   does:

   ```rust
   use kroma::host::HostCtx;

   pub use contract::{BandwidthAsk, BandwidthView, Range, VpnStatus};

   use contract::vpn::Peer;

   pub(crate) mod contract {
       kroma::contract!("tv.kroma.torrents");
   }

   fn engine(host: &dyn HostCtx) -> Option<Peer> {
       Peer::one(host).ok()
   }

   pub fn engine_status(host: &dyn HostCtx) -> Option<VpnStatus> {
       engine(host)?.status().ok().flatten()
   }

   pub fn engine_bandwidth(host: &dyn HostCtx, range: Range) -> Option<BandwidthView> {
       engine(host)?.bandwidth(&BandwidthAsk { range }).ok().flatten()
   }
   ```

Each call blocks, so async code runs it inside `kroma::blocking`. The
constructors take a `Ctx` or a `&dyn HostCtx`.

How a `Peer` is found depends on `answers`:

| `answers` | Constructors |
| --- | --- |
| `one` | `Peer::one(host)`, `Peer::module(host, module)` |
| `named` | `Peer::named(host, id)`, `Peer::all(host)`, `Peer::module(host, module)` |
| `every` | `Peer::all(host)`, `Peer::module(host, module)` |

A call that brings no answer fails with `kroma::point::Unanswered`, which `?`
turns into a `500`:

| Variant | Means |
| --- | --- |
| `Absent` | no running module answers the point |
| `Unserved` | the module that answers does not serve this method |
| `Refused` | it refused, in its own words |
| `Unreachable` | it could not be reached |
| `Unreadable` | its answer is not what the contract says |

## Keep a copy of another module's contract

Each module keeps its own copy of every contract it speaks, in its `points/`
folder. The two ends ship on separate tags, and the operator installs them
separately, so what a module was built against is the copy in its tree. That
copy changes only when its author refreshes it.

1. Pin the definer's file:

   ```bash
   bun run kroma point add tv.kroma.torrents
   ```

   It copies the file from the definer when it is in the same repository, or
   from the copy `@kromatv/sdk` ships under `points/`. For any other module it
   reads the newest bundle on [modules.kroma.tv](https://modules.kroma.tv).
   `--from <path|url>` takes one from anywhere else. It then prints the
   `contributes` and `consumes` entries that speak each of its points, and the
   `ui` entry that fills each of its slots, to paste into `module.json`.

2. Later, refresh every pin:

   ```bash
   bun run kroma point sync
   ```

   A refresh that would break this module, a new `version` of a point it
   speaks, is refused unless you pass `--major`, which also prints the majors
   `module.json` moves to. Build and run the tests after a refresh: the compile
   and the [conformance suite](testing.md#check-a-point-against-its-contract)
   show what the new revision changed.

The core's nine points are in `server/crates/kroma/points/core.json` and need
no pin. A `.kmod` carries the contract its own module defines, for other
authors to pin, and none of its copies. The server never reads it, so a contract
changes nothing an installed module does.

`kroma check` holds the files together:

- Every file in `points/` parses, names only types it defines, and has no type
  that contains itself. A slot's `props` is a struct that reaches no union.
- `definesPoints` lists the definer's points, their majors and their required
  methods.
- Each `contributes` and `consumes` entry names a point its pin has, at the
  pin's major, with an `id` exactly when the point is `named`.
- A pin is never ahead of its definer, never differs from it at the same
  revision, and is noted when it is behind. A module that speaks to a definer
  with no pin gets one warning.
- The definer's file, against the one at its latest `<id>@<version>` tag, takes
  a new `revision` for an additive change and a new `version` for a breaking
  one, point by point and slot by slot.
- Each slot of another module in `ui` is one the pinned copy of its
  definer's contract opens.

## Change a contract you define

Other modules keep copies of your file, at the revision they were built
against. So change it in a way their copies still read:

- An additive change takes a new `revision`: a field, an optional method, an
  enum value or a variant of a tagged union added, or an ask limit raised. A
  reader of the old file still reads the new one. A slot added is additive
  too.
- Everything else on the wire is breaking, and takes a new `version`. The host
  does not resolve a call to a module that answers at another major than the
  definer's `definesPoints` names, and says so in that module's log. A slot
  removed, or its props changed the way a point's answer would break, is
  breaking too.
- `doc` and `examples` are neither.

The wire rules every reader relies on are in
[the plugin model](../module-plugin-model.md#the-wire).

## Call a point without a contract

A point whose definer publishes no contract file is still JSON over
`POST /_port/<point>/<method>`. `kroma::host::pinned_resolver` finds the module
that answers, and `kroma::host::call` posts the ask and reads the envelope:

```rust
use kroma::anyhow::{anyhow, Result};
use kroma::host::{call, pinned_resolver, HostCtx};
use kroma::serde_json::json;

const BOARD: &str = "tv.acme.notes/board";

fn count(host: &dyn HostCtx, item: &str) -> Result<u32> {
    let resolve = pinned_resolver(host, BOARD, None)
        .ok_or_else(|| anyhow!("no module answers {BOARD}"))?;
    call(&resolve, &format!("{BOARD}/count"), &json!({ "item": item }))
}
```

The third argument of `pinned_resolver` picks one answer by its `id`, for a
point several modules answer.

On the answering side, a hand-written `/_port` route returns `Reply<T>`, the
same envelope, from `.into()` on its `Result`. Declare only the fields you
read, read them with `#[serde(default)]`, and pin the JSON each side sends in a
test, since nothing else holds the two ends together.

## Next steps

- [Test a module](testing.md#check-a-point-against-its-contract): the
  conformance suite runs every method of a point against your routes.
- [The importer point](importer-point.md), the point an importer answers.
