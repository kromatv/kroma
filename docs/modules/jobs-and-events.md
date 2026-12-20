# Run jobs and react to events

A module does not only answer calls. It can run work on a schedule, react to
what happens on the server, and tell the clients what changed. This guide
covers all three.

## Run a job

A job is an `async fn(Ctx) -> Result` the core's scheduler calls. Declare the
module's jobs in `jobs`:

```rust
impl Module for Notes {
    fn jobs(&self) -> Jobs {
        Jobs::new().cron("notes.prune", "0 4 * * 0", prune)
    }
}

async fn prune(ctx: Ctx) -> Result {
    ctx.store().execute("DELETE FROM notes WHERE body = ''", ()).await?;
    Ok(())
}
```

- `cron(key, schedule, run)` runs the job on a cron schedule, which an admin
  can override. `manual(key, run)` declares a job that runs only when someone
  starts it.
- An admin can also start either kind by hand, from **Admin** > **Tasks**.
- `key` is dotted, such as `notes.prune`, and names the job everywhere: its
  row in the admin and its address. The first module to register a key holds
  it until the server restarts or the module is uninstalled, which also takes
  its jobs off **Admin** > **Tasks**. The core answers `409` to a key another
  module holds and to the key of a built-in job.
- `category` files the jobs declared after it: `maintenance` (the default),
  `library`, `recommendations`, `pipeline` or `acquisition`.

The host registers the jobs with the core once, when the module starts, however
many instances it runs.

## React to an event

A module can be woken by the server's event bus. Declare each topic with its
handler in `events`:

```rust
impl Module for Notes {
    fn events(&self) -> Events {
        Events::new().on("item.updated", unpin)
    }
}

#[derive(Deserialize)]
struct ItemUpdated {
    id: String,
}

async fn unpin(ctx: Ctx, event: ItemUpdated) -> Result {
    let sql = "UPDATE notes SET pinned = 0 WHERE item_id = ?1";
    ctx.store().execute(sql, (event.id,)).await?;
    Ok(())
}
```

The handler gets the whole event, its `type` included, read into the type it
takes. A `serde_json::Value` takes any event. An event that does not read as
the type is logged and dropped.

A topic matches an event's `type` exactly, so a name nothing publishes never
fires. These are the topics worth taking:

| Topic | Payload | Fires when |
| --- | --- | --- |
| `scan.started` | none | a library scan begins |
| `scan.completed` | `items`, `shows`, `libraries` | that scan finished syncing |
| `library.updated` | none | the catalog changed |
| `item.updated` | `id` | an item got its first probed file, or was matched again or enriched |
| `show.updated` | `id` | the same, for a show |
| `probe.completed` | `total` | the probe pass finished |
| `job.started` | `key`, `runId` | a job run begins, core or module |
| `job.finished` | `key`, `runId`, `status` | that run ended |
| `request.updated` | `id`, `status` | a request moved |
| `report.updated` | `id`, `status` | a report moved |
| `viewing.started` | a viewing, below | a player began a title |
| `viewing.paused` | a viewing | its pause has lasted three seconds |
| `viewing.resumed` | a viewing | it plays again after such a pause |
| `viewing.credits` | a viewing | it reached the title's credits |
| `viewing.ended` | a viewing | it stopped past the credits or the played threshold |
| `viewing.stopped` | a viewing | it stopped short of them, or its player went silent |
| `presence.browsing` | none | someone asked for a screen of the catalog, at most once a minute |

A viewing is one player playing one title: `sessionId`, `userId` (the
account playing it, from a server at 0.1.40), `device` (its `id` in the
account's device list when the server knows it, and the `name` its player
gave), `itemId`, `kind` (`movie`, `episode` or `video`), `positionMs`,
`durationMs`, and `home`, whether the device is in the server's house, as
[TV pairing](../tv-pairing.md#the-house-the-server-sits-in) places a
television. Only modules hear the `viewing.*` topics; no client does. A brief pause tells
nothing, so a module that dims the lights does not flicker with every one.

`presence.browsing` says someone is looking through KROMA: a home, a
library, a search, a title or its artwork was asked for. It comes again each
minute for as long as screens keep being asked for, so a module that saw none
for a few minutes can take it that nobody is there. A screen asked for in the
half minute after the catalog changed does not count, since an open app asks
for it again on its own. Only modules hear it. The core's own background
passes give way on the same signal.

The full set is `ServerEvent` in
[`server_event.rs`](../../server/crates/kroma-engine/src/infra/events/server_event.rs).
It also carries playback, cast and progress traffic, which is frequent and
rarely what a module wants. Another module's events arrive the same way, under
the name it published them with, such as `download.completed`.

The host registers the topics with the core once, when the module starts, and
the module answers `/_event/<topic>`. The core reads its bus and posts each
matching event to every module that takes it. Three rules hold:

- **Take one topic at a time.** The bus carries frequent traffic, and each
  delivery is a call into the module.
- **Delivery is best-effort and unordered.** A module that was restarting
  missed what fired. What must not be missed belongs in a job that reconciles,
  not in a handler.
- **Events addressed to one person are not delivered.** They are that
  person's, and a module is not a person.

## Publish an event

`ctx.publish` sends an event to every client and to every module that takes
its topic. `ctx.publish_to` sends it to one person's clients:

```rust
ctx.publish(Event::new("tv.acme.notes/note.added", json!({ "item": item })));
```

`Event` is `kroma::host::Event`. Name your topics under your module's id, so
they cannot collide with another module's. A page takes them with
`useServerEvents` from the SDK.

The core answers `403` to a topic it sends itself, because clients act on
those as its word: `hello`, and every topic under `cast.`, `playback.`,
`screen.`, `notification.`, `viewing.`, `presence.`, `module.`, `job.` and
`settings.`.
`request.updated` and `report.updated` stay open to a module that runs
requests.

## Next steps

- [Notify people](notifications.md), for what a person should read later.
- [The plugin model](../module-plugin-model.md), for the design of events and
  the parts of it not built yet.
- [Test a module](testing.md): `app.host().topics()` lists what a route
  published.
