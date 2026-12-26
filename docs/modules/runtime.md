# How a module runs

What the server does with an installed module: where the component runs, what
it finds in its environment, when its hooks run, how many copies answer at
once, and how it reaches the network without HTTP. Read it when a module
behaves differently on a server than in its tests.

## Where the component runs

The server's supervisor scans `<data>/installed/*`, runs each enabled module's
`module.wasm` as a WebAssembly component inside the server, and forwards
`/api/module/<id>/*` to it.

The component reaches the core only through its `host-api` import: the core's
`/api/_host/*` routes, for settings, events, jobs and sessions, and a peer's
`/api/module/<id>/*`, both on the core's own socket, `<run>/host.sock`. That
socket serves no route a client of the server reaches, and the host adds the
module's token to every call. Checking who calls a route therefore costs the
module no database. The module itself is served on
`<run>/modules/<id>/module.sock`, in a folder only the server's user can open.

`<run>` is `<data>/run`. When `<data>` is too deep for a socket path to fit
(108 bytes on Linux, 104 on macOS), it is a short private folder under `/tmp`
named after the data folder, and the server logs which one when it starts.

The network, files and programs are reached only through the host imports the
module's `permissions` grant. See [module security](../module-security.md).

## The environment

The component's environment holds only what the host puts there:

| Variable | What it is |
| --- | --- |
| `KROMA_MODULE_ID` | the module's id |
| `KROMA_HOST_TOKEN` | the port token the module's own routes accept |
| `KROMA_CORE_URL` | `http://core`, the base the runtime sends through `host-api` |
| `KROMA_CORE_PORT` | the port the server's web listener answers on: what a device on the network dials |
| `KROMA_DATA_DIR` | the server's data folder |
| `KROMA_DB_PATH` | `/kroma/core.sqlite`, the name the `sql` import answers for the core database, read only with `storage` |
| `TMPDIR` | `/tmp`, the module's private scratch folder |
| `KROMA_MODULE_LOG`, `RUST_LOG` | the server's log filters, when it has them |
| `KROMA_MODULE_ROLE` | `primary` or `worker`; see [Instances](#instances). A runtime that finds none runs its whole startup itself, as a server from before roles expects |

It also holds each variable `permissions.env` names that the server hands a
module, when the server has it: a module setting it knows
(`KROMA_EMBED_MODEL_DIR`), or a variable the operator lists in
`KROMA_MODULE_ENV`. Any other name stays empty, and so does every variable of
the server's own. The runtime reads these, and a module reads them only for a
reason of its own.

## When the hooks run

Before the module starts, the host asks it what it declares (`migrations` and
`steps`, `jobs`, `events`), applies the schema to its database, keeps a copy of
the file before an upgrade, and registers the jobs and topics with the core.

The first instance then builds the module's `state` and runs `on_enable`, when
the module starts and without waiting for a call. Work the module leaves
running moves forward on a 100 ms tick between calls. Stopping runs
`on_disable`, then stops every program the module started.

An instance lost to a panic or a limit takes the programs it started with it.
When that was the first instance, the next call starts a new one, which runs
`on_enable` again.

## Instances

`component.instances` above 1 lets a module answer that many calls at once.
The first instance is the primary. The others are workers, started when a call
finds every instance busy.

- The host applies the schema and registers jobs and topics once per start,
  however many instances the module runs, and no worker starts before it is
  done.
- `on_enable` and `on_disable` run on the primary only. A worker builds the
  module's state and serves every route, jobs and events included.
- Memory is per instance. What `on_enable` starts or fills lives on the
  primary: a bridge, a download engine, an announcement on the network. Any
  instance may answer any call, and the host prefers the primary when it is
  free, without promising it. So a module that keeps state in memory declares
  one instance, and a module that declares more keeps everything a call must
  see in its database.
- A worker stops once a minute has passed since its last call with nothing
  left running in it. The primary of a module that declares more than one
  instance stops the same way after ten minutes, once it has grown past 64 MiB,
  so the memory a model or a cache took goes back to the machine. The next call
  starts a new primary, which runs `on_enable` again. Any other primary stays.

A module that keeps state in memory runs one instance, and a call then waits
for the call or the background work before it. Its `reads` names the routes
that wait for neither: while the instance is busy, a `GET` of one goes to a
worker of its own, two at a time, which stops a minute after its last call.
What such a route shows has to be in a database, so work that holds live
figures in memory writes the ones a page needs there. The downloads module does
this: its queue is drawn while its engine is being asked. A module that
declares more than one instance has no use for `reads`, and a server from
before it sends every call to the one instance.

```rust
fn reads(&self) -> &'static [&'static str] {
    &["/downloads", "/downloads/limits"]
}
```

A bundle built with an SDK from before instances had roles runs its whole
startup itself, in every instance. The host runs one instance of it until it
is rebuilt, and says so in the module's log.

## Limits

`component` in `module.json` is what the module asks of the host:

- `instances`: how many calls it answers at once, 1 unless it says more.
- `memoryMib`: the memory one instance may grow to, 512 unless it says more.
- `cpuSeconds`: the CPU time one call may spend, 60 unless it says more. Time
  spent waiting on the host does not count.

The host holds a few more that no module can raise:

- A fetch whose answer is read into memory fails past 64 MiB, or past its
  `max_bytes` when that is lower. A download to a file is bounded by its
  `max_bytes` only.
- `net.fetch-all` takes 16 requests at most, and refuses a longer list whole.
- A request to the module's own routes is read whole before the module sees
  it, up to 64 MiB. Four bodies over 1 MiB are read at once; a fifth waits up
  to 10 seconds for one of them to finish and then gets `503`. A caller that
  sends nothing for 30 seconds gets `408`.

## Helpers

`helpers` pins the upstream build of a program that `permissions.run` names,
for each `<os>-<arch>`: a `url`, its `sha256`, and the `member` to take out of
a `.tar.gz`. The host downloads it and checks it against the pin when it
downloads it and before every start. Only a first-party module starts a
program; see
[module security](../module-security.md#what-the-component-does-not-contain).

## A device with its own certificate

A device on the house's network, such as a Hue bridge or a NAS, answers HTTPS
with a certificate that no public authority signed, so a plain `Fetch` refuses
it. Trust it by its key instead, the way a browser asks you to trust a
fingerprint once. Build the module with the `peer-keys` feature:

```toml
kroma = { path = "../node_modules/@kromatv/sdk/rust/kroma", features = ["peer-keys"] }
```

When the operator pairs the device, read the key it shows and keep it:

```rust
use kroma::http::Fetch;

let key = Fetch::new().purpose("bridge").peer_key("https://192.168.1.20/api")?;
```

The host connects, reads the certificate and closes the connection before
anything is sent. Every later call pins that key:

```rust
Fetch::new().purpose("bridge").pin_key(key).get("https://192.168.1.20/api/config")?;
```

A pinned call goes over HTTPS only, and the host checks that the server shows
that key before it sends the request, whoever signed the certificate and
whatever name it carries. A device that shows another key, because it was
replaced or because something sits between, is refused, and the module should
ask the operator to pair it again. `PeerKey` is the key as text, `sha256//`
and the base64 SHA-256 of the certificate's public key, the form curl pins.
Store it as a string and parse it back.

The destination is still ruled like any fetch: declare it in `net.connect`.
Both calls are journaled under their purpose. A module built with `peer-keys`
starts only on a server from 0.1.40, so set its `engines.server` floor there.
Built without it, the module's `peer_key` and `pin_key` calls fail.

## A device that only announces itself

With `ssdp` in `net.discovery`, `kroma::host::lan::search` sends one SSDP
search and returns every answer that comes back in time. Some devices, such as
routers, never answer a search: they only announce themselves to the network,
every few minutes. Build the module with the `lan-notices` feature to hear
them:

```toml
kroma = { path = "../node_modules/@kromatv/sdk/rust/kroma", features = ["lan-notices"] }
```

```rust
use kroma::host::lan;

let routers = lan::heard("urn:schemas-upnp-org:device:InternetGatewayDevice:2")?;
```

The first call starts listening, so it often returns nothing; call it again
later. The host keeps the newest announcement of each device until it says
goodbye or its `max-age` runs out, and stops listening when the module stops.
`ssdp:all` returns every announcement it holds. Each reply's `source` is the
address the announcement came from: check that a `LOCATION` header names that
same host before you fetch it.

A module built with `lan-notices` starts only on a server from 0.1.40, so set
its `engines.server` floor there. Built without it, `heard` fails.

## Raw sockets

`kroma::http::Fetch` is the way out for HTTP. A protocol that is not HTTP,
such as a discovery datagram, a tracker or a peer, uses plain `std::net`. A
component holds a socket only for a transport that a `net.connect` entry names
in `proto`. Ask for the narrowest one that does the job:

```json
"permissions": { "net": { "connect": [
  { "purpose": "discovery", "to": ["lan"], "ports": [7359], "proto": ["udp"] }
] } }
```

An entry with no `proto` gives `Fetch` and no socket. With one, every
connection, datagram and name lookup is checked before it happens, the way a
fetch is, and a refusal is `ErrorKind::PermissionDenied`.

- `to` decides where it may go. `lan` is the networks the server's interfaces
  are on, their broadcast addresses, `255.255.255.255`, and the multicast that
  stays on the link (`224.0.0.0/24`, `239.0.0.0/8`, `ff02::/16`). `public` is
  a public address, and never a broadcast or multicast one. A host pattern or a
  setting covers an address only once the module resolved that name to it.
- `ports` covers both ends: what you send to, and what an answer may come from.
  A datagram from an address or a port no entry covers never reaches you.
- Bind `0.0.0.0:0`. A socket binds only a port the system picks, and never
  listens.
- Resolve a name with `std` (`ToSocketAddrs`), which asks the host. A name is
  looked up only when an entry with a `proto` names it, or reaches `public` and
  the name is not a local one. tokio resolves on a thread a component does not
  have.
- A broadcast needs nothing from you: the host's UDP sockets may broadcast,
  and the rules say where.
- A blocking `recv_from` with `set_read_timeout` works. So does a non-blocking
  socket polled in a loop.

The host records each socket in the network journal, under the purpose of the
entry that covers it. It refuses a socket that the operator's rules block or
send through a VPN, because a raw socket goes direct. See
[module security](../module-security.md#how-each-permission-is-enforced).

## Next steps

- [Module security](../module-security.md)
- [Networking](../networking.md), for how a module's connections are decided
  and recorded.
- [The plugin model](../module-plugin-model.md), for the design and what is
  still missing from it.
