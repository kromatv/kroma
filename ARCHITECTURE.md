# KROMA architecture

> Where the in-progress structural migration is heading. A review weighed onion,
> modular, hybrid and DDD and picked a **domain-columnar polyglot hybrid**.

## The one idea

One vocabulary of **domain nouns** organizes the whole repo:

```
media · accounts · playback · library · admin · discovery
```

Each side of the wire shapes those nouns to how it changes:

- the **Rust server is layered** (I/O dominates → separate the rings),
- the **React frontends are feature-sliced** (screens dominate → group by feature).

The same noun names the server's layer-files *and* the client's feature-folders, so
knowing one side tells you where to look on the other.

## Monorepo layout (target)

Split by **role**, not by history:

```
apps/        deployables have an entry point, ship
  server/      Rust binary (embeds the web build)
  web/         Web SPA
  tv/          10-foot TV app
packages/    shared libraries imported by ≥2 apps
  core/        @kromatv/core: pure rules + outbound adapters (re-exports @kromatv/client)
  ui/          @kromatv/ui: presentational primitives + shared hooks/providers
clients/     platform shells / packaging that wrap an app for a host
  tizen/  webos/  synology/
```

Rule of thumb: has a `main()`/entry and ships → `apps/`. Imported by two apps → `packages/`.
Only adapts/packages an app for a device → `clients/`.

## Server (Rust) layered, domain as the column

The server is a **cargo workspace**. The layers are crates, so the compiler enforces
the inward-only dependency rule (an illegal `use` will not resolve), not a convention
or a CI grep. The binary is a thin HTTP shell over the engine:

```
server/
  src/                 kroma-server BINARY: main.rs + api/ (router + handlers), 8k LOC
  crates/
    kroma-engine/       infra + services + state + i18n + model  (the business logic, 20k LOC)
    kroma-requests/     the request and monitoring workflows, no engine under them
    kroma-media/        ffprobe, the ffmpeg budget, HLS and its per-request program
                        (no db, no domain: the core and any module share it)
    kv1/ kv1-sound/ kv1-shrink/ kv1-subtitles/   a film cut up for a player in this
                        process, its sound made AAC, its H.265 pictures made smaller,
                        its subtitles read; no ffmpeg, no async
    kroma-db/           all SQL, one shared Pool                 (persistence, 7k LOC)
    kroma-sqlite/       the pool itself, the storage grant, a module's migrations
    kroma-sqlite-guest/ rusqlite's API for a component; the host runs each statement
    kroma-domain/       entities + PURE rules (serde only, no I/O)
    kroma-module-wire/  the JSON a module and the host exchange (serde only)
    kroma-config/       env-parsed Config
    kroma-i18n/         translate + CLDR plurals (Rust port of @kromatv/core i18n)
    kroma-primitives/         timestamps · short hashes · random tokens (below db)
    kroma-copy/               comparing, copying and filling memory, in place of musl's
    kroma-http/ kroma-egress/ kroma-push/   Fetch, the module gateway, push delivery
    kroma-tls/          what the HTTPS listener shows: its own certificate to the house,
                        one an authority signed to the internet
    kroma-module-*/     the module host: manifest, macros, sdk, runtime, host,
                        supervisor, store
    kroma-pass/ kroma-tunnel/ kroma-relay/   KROMA+: what is signed, a server's way to
                        a relay, and the relay (a program of its own, Linux only)
    kroma-wasm-host/    wasmtime and the WIT world every module is built against
```

Modules are not here: they are in [kromatv/modules](https://github.com/kromatv/modules),
each its own cargo workspace, built into a WebAssembly component the supervisor
runs.

**Dependency graph (acyclic, compiler-enforced):**

```
kroma-server(bin) → kroma-engine → { kroma-db, kroma-requests, kroma-media, kroma-http,
                                    kroma-push, kroma-module-host }
kroma-server(bin) → kroma-module-supervisor → { kroma-wasm-host, kroma-egress, kroma-db }
kroma-server(bin) → kroma-module-store → { kroma-module-supervisor, kroma-engine }
       kroma-db → kroma-sqlite, kroma-domain, kroma-primitives
    kroma-media → kv1 → { kv1-sound, kv1-shrink, kv1-subtitles }
```

- **`kroma-domain`** depends only on serde, **never** axum/rusqlite/reqwest/process.
- **A module links neither `kroma-db` nor `kroma-domain`** unless it is first-party and
  enables the SDK's `core` or `domain` feature, as `acquisition` and `torrents` do. Both
  crates build for wasm. The seven types a module exchanges with the host are
  `kroma-module-wire`, the pool and the grant are `kroma-sqlite`, and the core crates
  re-export both.
- The layer modules keep their historical paths (`crate::db`, `crate::services`,
  `crate::model`, …) via crate aliases, so the split left call sites untouched.
- Heavy or optional dependencies (candle) live in the module that needs them,
  and each `.kmod` picks its own backend through its `[package.metadata.kmod]
  features`. The binary has no feature flags for them.
- `services/` may use db/infra/domain, never api. `api/` translates HTTP↔services and holds no business logic.
- `main.rs` + `state.rs` are the only composition points.
- The consuming domain owns **cross-cutting joins** (e.g. `continue_watching` in `db/playback.rs`, admin history in `db/admin.rs`). One Pool, so "a domain owns its tables" is a convention, not a wall.
- **Thin domains** (discovery, pairing) may collapse to a single file. Do not force the full ladder on a tiny domain.

## Frontend (React) feature slices

```
packages/tv/src/  app/(shell + screens + guards)  features/{catalog,playback,accounts}/  shared/(router, providers, settings)
clients/web/src/  app/(shell: sidebar, top bar)  features/{catalog,playback,admin}/  routes/ = thin re-exports
packages/admin/src/  app/(console nav, provider, library hub)  features/{dashboard,users,modules,…}/  shared/(console parts, platform)
packages/app/src/  features/{accounts,catalog}/  shared/(platform, layout)
```

**Dependency rule:** `routes/ → app/ → features/* → shared/* → @kromatv/ui → @kromatv/core`.
`app/` composes several features. On the web, the TV, the admin console and `@kromatv/app`, `kroma/import-boundaries` stops `features/` and `shared/` importing it.

- A feature **must not import a sibling feature**. Shared code moves to `shared/` or up into `@kromatv/ui`.
- Wire types come only from `@kromatv/core` (the generated barrel), never hand-redefined.

## File-size policy

Hard-split files **> 300 LOC**, split **200 to 300** only at a natural seam, aim for ~150.
The **domain seam is the cut line**. Split a god-file where a domain or layer boundary
already runs through it, never at an arbitrary line. Exempt: `generated/`, vendored,
data/locale JSON, lockfiles, `*.gen.ts`, irreducible adapters (ffmpeg flag-builders).

## Migration phases

| # | Phase | Status |
|---|-------|--------|
| 0 | Guardrails (CI: domain-purity guard; zod schemas are the wire-type source of truth) | in progress |
| 1 | Server god-file split by domain (`db.rs`, `model.rs` → `db/`, `domain/`) | ✓ done |
| 2 | Server layering (`infra/` + `services/` + `api/` column + `extract.rs`) | ✓ done |
| 3 | Monorepo move (`packages/tv→apps/tv`, `clients/web→apps/web`, `server→apps/server`) | abandoned |
| 4 | Frontend feature slices (TV then web) | ✓ done |
| 5 | Hardening (one `KromaClient` namespace per domain, `packages/client/src/api/`) | ✓ done |
| 6 | Server workspace split into 14 crates (1 bin + 13 libs), binary is a thin `api` shell over `kroma-engine`; layers compiler-enforced | ✓ done |

Phase 3 is dead. Phase 6's crates gave the layering it was after, and `apps/` now holds
the web properties (kit, www, modules, packages), so the names it wanted are taken. The
product's shells stay in `clients/`, the libraries in `packages/`. See CLAUDE.md.

Each phase ships on its own, verified with `cargo test` and `bun run typecheck`/`build`.
