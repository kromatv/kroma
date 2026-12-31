# Performance

The server measures where its own time goes, all the time, and keeps what it
measured. **Admin → Performance** shows it, and
`GET /api/admin/performance/export` hands it over as a file. The crate is
[`kroma-perf`](../server/crates/kroma-perf): it names nothing of KROMA, and no
module links it.

## What is measured

A **scope** is one request or one job run. A **segment** is one timed piece of
work inside a scope. Every segment counts in the scope that was current when it
ran, so a slow route says what it spent its time on.

| Kind | What it is | Origin | Where it comes from |
| --- | --- | --- | --- |
| `sql` | one SQLite statement, with its rows and SQLite's own count of full-scan steps, sorts and automatic indexes | the database: `core`, or the module that owns it | every connection the process opens, through an SQLite auto-extension installed at boot |
| `span` | one call of a function marked `#[tracing::instrument]` in a `kroma*` crate | `file:line` | `kroma_perf::span_layer`, with a filter of its own: these spans reach no log |
| `http` | one outbound call (TMDB, a registry, a relay) | the host | the egress sink every `kroma_http::Fetch` call already reports to |
| `point` | one call the core makes to a module through a point, named `<point>/<method>` (`embedder/embed`) | the module answering | `Point`, around each call it sends over the wire |

The time a request waits for the rest of its own body to arrive is left out of
its scope. It is the caller's network: a phone on the other side of the world
sends the body of a small request a whole round trip after its headers.

A statement is named by the text it was prepared from, as one line, with every
list of placeholders collapsed to `?…`. No parameter value is ever recorded. Its
time runs from its first step to its reset, so it includes the rows being read
out.

The kinds overlap (a span holds the SQL it ran), so they are never summed. In
a development build (`bun run dev`, `cargo run`), a request's `Server-Timing`
header carries one entry per kind, the route it matched (`scope;desc=`), and
its total, so the browser's network panel shows them. A release build sends
`Server-Timing` only to a request signed in as an administrator, because the
work a request did tells any caller what the server found, such as whether a
name has an account. A request with a media ticket or a module token gets none.
**Admin → Performance** shows the same measurements.

A scope is named by its method and its route. A method other than `GET`,
`POST`, `PUT`, `PATCH`, `DELETE`, `HEAD` and `OPTIONS` is named `OTHER`.

## History

- The last hour in five-minute buckets, in memory.
- Hours for two days, then days for a month, in `<data>/perf.db`, per build, so
  a regression shows against the version that brought it. The file is
  measurements only: a schema change empties it.
- Every request slower than 250 ms, or running one segment 20 times or more,
  with its whole timeline (the first 400 segments), for a week.
- One reading a minute of the memory and the disks, for a week (see
  [Memory](#memory) and [Disks](#disks)).

## Signals

A row carries a flag when its numbers alone show a problem. The page, the export
and the CI test use the same names.

| Flag | When |
| --- | --- |
| `n_plus_one` | one call runs the same segment 20 times or more |
| `slow_p95` | 95th percentile over 500 ms for a request, 100 ms for SQL, 250 ms for anything else |
| `cold_outlier` | the slowest call is over a second and ten times the median |
| `large_response` | over 1 MiB per call |
| `server_errors` | answered 5xx at least once; for a job, a failed run |
| `full_scan` | over 1000 full-scan steps per call |
| `auto_index` | SQLite built a temporary index |
| `temp_sort` | sorted in a temporary b-tree on a statement taking over a millisecond |

The drawer of a core statement shows its `EXPLAIN QUERY PLAN`, run on a
read-only connection.

## The export

**Export for analysis** on the page downloads the period it shows. An admin
token reaches the same file:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "https://kroma.example/api/admin/performance/export?window=24h" -o perf.jsonl
```

The JSON Lines file opens with a `meta` record that names its source, units,
record types, flags and hints. Every other line is one self-contained record:
`request`, `job`, `segment`, `slowRequest` or `memory`. A request carries the
segments one call of it runs, per call, so it reads without a join.

```bash
jq -s 'map(select(.type == "request")) | sort_by(-.p95Ms) | .[:10] | map({name, p95Ms, flags})' perf.jsonl
jq -c 'select(.type == "segment" and (.flags | index("full_scan")))' perf.jsonl
```

A span's origin is the `file:line` of the function. A statement has none: search
the repository for a distinctive fragment of its label.

## Memory

`GET /api/admin/performance/memory` says what holds the server's memory: the
process as the kernel counts it (resident, swapped, its resident peak, its
threads; Linux only), what the allocator holds from the system, what
SQLite holds, and each running module's WebAssembly memory, the largest first.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "https://kroma.example/api/admin/performance/memory"
```

A module counts its instances waiting for a call. An instance keeps all the
linear memory it grew to until it is dropped: a worker after a minute idle, the
primary when the module stops. Memory the server swapped out costs a request
that touches it a read from the swap device, which is how a route that runs no
slow statement still takes a second on a NAS short of memory.

The export carries the same over time: one `memory` record a minute, for the
last week, across restarts. Each holds the process's resident and swapped bytes,
the major faults it took since the minute before, what the machine had available
and the pages it swapped in over that minute, and `held`: what SQLite holds,
what all the modules hold, and each module holding 16 MiB or more by its id. A slow request in a minute with major
faults waited on the swap; the minutes before it say what grew.

```bash
jq -c 'select(.type == "memory" and .majorFaults > 0) | {atMs, residentBytes, swappedBytes, majorFaults, held}' perf.jsonl
```

## Disks

A request can wait on a disk another program keeps busy, and nothing the server
runs shows it. So each `memory` record also says what the disks did over that
minute, from the kernel's own counts (Linux only):

- `readBytes` and `writtenBytes`: what the server itself moved.
- `machineDisks`: for each disk of the machine, whatever program used it, the
  bytes and `requests` it finished, `waitedMs` (how long those requests waited
  in all) and `busyMs` (how long it had any to serve).

`waitedMs / requests` is what one request to that disk cost. When a freeze shows
one disk far above the others, look at that disk. When they all rose together,
compare `writtenBytes` with what the disks wrote: close to it, the server was
writing; far below it, another program was.

A program a module starts, such as the torrent client, can write gigabytes, and
the kernel would keep them in memory in place of the database. So each time one
has written 256 MiB more, the server lets go of the files it wrote: a download
holds a few hundred megabytes of the page cache at most, however long it lasts.

```bash
jq -c 'select(.type == "memory") | {at: (.atMs / 1000 | todate), writtenBytes, disks: (.machineDisks | map_values({writtenBytes, requests, waitedMs, busyMs}))}' perf.jsonl
```

## Putting your code in the reports

A function in a `kroma*` crate:

```rust
#[tracing::instrument(level = "trace", skip_all)]
fn build_board(...) { ... }
```

Work timed some other way, such as a call another crate reports when it ends:

```rust
kroma_perf::record(kroma_perf::Measured {
    kind: "fs",
    label: "walk images",
    origin: None,
    elapsed: started.elapsed(),
});
```

A background job is its own scope when its body runs inside
`kroma_perf::job(name, || ...)`, as every job of the engine's runner does.

Work sent to another thread stays in its request when it is carried:
`tokio::task::spawn_blocking(kroma_perf::carry(move || ...))`. The server's
`blocking`, `query` and `service` helpers already do it. Work that is not
carried still counts, under `(unattributed)`.

Never instrument a crate a module links (`kroma-db`, `kroma-sqlite`,
`kroma-http`, `kroma-module-*`, `kroma-primitives`): it moves every module's
bundle. Put the span on the engine or server function that calls it.

## The CI test

`server/src/api/it_statement_budget.rs` runs the routes a client opens most
against the demo library, then against it with 40 more episodes and 40 more
films. A route whose statement count grows by one for every two added titles
runs a query per title, and fails the test.

## Switching it off

**Admin → Performance → Measuring**, or `KROMA_PROFILING=off`, which the page
cannot override. Off, no scope opens, a statement costs one atomic load, and
no `Server-Timing` is sent.

## A download that crawled

A phone far away takes a film over a long time, on a line nobody watches. Each
answer to a download says in the server's log what it carried, once it ends or
the phone leaves it:

```bash
grep "download answered" kroma.log.*
```

`app` is the app and its build, `range` the part asked for, `bytes` and
`seconds` its speed. `waited` is for how many of those seconds the phone had
taken all there was and waited for the server: with little of it, the line is
what held the download. An iPhone asks again each time its app is opened or left,
so the time it spent locked is an answer of its own.

## What it does not see yet

- The session lookup inside `kroma-module-host`'s `AuthUser` runs on a thread
  the request's scope is not carried to: one statement per request counts as
  `(unattributed)` until that crate carries it, which moves the modules.
- A connection opened before `kroma_perf::install()` is not traced. The server
  installs it before the first database opens.
- CPU time inside a function: a sampling profiler is not in yet.
