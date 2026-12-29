# Test a module

A module's tests are ordinary cargo tests that serve the module the way the
host does, with no server, no socket and no mock. This guide tests a route,
a call to another server, a point, and the page.

## Run the tests

In the module's folder, run them:

```bash
bun run kroma test              # every test
bun run kroma test a_note       # the ones whose name holds "a_note"
bun run kroma test --no-rust    # the page's alone
```

It runs `cargo test` on the library and on the suites in `server/tests/`, and
leaves out the empty runs cargo adds for `main.rs` and for doc tests. Then it
runs the page's tests, every `.test.ts` and `.test.tsx` under `ui/src`. An SDK
before 0.1.40 has no `kroma test`: run `cargo test` in `server/` there. A
project that `kroma create` wrote also runs its tests on GitHub, on every pull
request and every push to `main`, from `.github/workflows/check.yml`.

The crate's dev-dependency on `kroma` turns on its `testing` feature, which
brings `kroma::testing`: `TestApp`, `FakeUpstream`, the `StubHost` double,
`ctx`, `with_state`, `serve`, `temp_dir`, and the point helpers below.
`#[kroma::test]` is `#[tokio::test]` on the runtime `kroma` carries, so the
module needs no `tokio` of its own.

## Test a route

`TestApp` serves the module the way the host does, then calls it:

```rust
use kroma::prelude::*;
use kroma::serde_json::json;
use kroma::testing::TestApp;

#[kroma::test]
async fn a_note_added_to_a_title_is_listed_for_its_author() {
    let app = TestApp::new(Notes).signed_in(User::fixture().with(Permission::SettingsManage));

    app.post("/notes/movie-1", json!({ "body": "rewatch the ending" })).await.expect(200);
    let notes: Vec<Note> = app.get("/notes/movie-1").await.json();

    assert_eq!(notes[0].body, "rewatch the ending");
}
```

- `TestApp::new` applies the module's schema to a database of its own, builds
  its state, and mounts its routes and its point routes.
- `signed_in` makes every call with that account's session.
  `User::fixture()` is `ana`, with no permission. `.with(permission)` adds
  one, and `.named("sam")` makes another person. `app.anonymous()` calls with
  no session.
- `get`, `post`, `put`, `patch` and `delete` send JSON and read the whole
  answer. `expect(200)` fails with the call, its status and its body.
  `json()` reads the body as any type that deserializes, and `text()` as text.
- `app.ctx()` reaches the database the routes wrote. `app.host()` holds what
  they did: `topics()` lists what they published, `notifications()` what they
  sent, `jobs()` the jobs they started. A notification's `params` hold
  `kroma::host::ParamValue`s, which compare with a string.
- `TestApp::with_host` starts from a `StubHost` the test set up first, for
  example with `with_setting`.

`with_settings`, `with_core_rows`, `run_job` and `emit`, below, need an SDK at
0.1.40 or later.

## Give a test its settings

The module's own settings start at the defaults its `module.json` declares.
`with_settings` saves others over them, as an admin does:

```rust
let app = TestApp::new(Notes).with_settings(json!({ "limit": 3 }));
```

A setting the manifest does not declare, and a value the server would not save,
fail the test with the setting named.

## Give a test the library

A module that reads the core's database declares the columns it reads under
`storage.core`. `with_core_rows` fills a table of the core with the rows a test
needs:

```rust
let app = TestApp::new(Notes).with_core_rows(
    "items",
    json!([
        { "id": "heat", "title": "Heat", "kind": "movie" },
        { "id": "dune", "title": "Dune", "kind": "movie" },
    ]),
);
```

The table has the columns the manifest names and no other, so a query a server
would refuse fails in the test too. A row that holds a column the manifest does
not name fails with that column.

## Run a job, send an event

```rust
#[kroma::test]
async fn a_film_that_was_watched_loses_its_notes() {
    let app = TestApp::new(Notes).signed_in(User::fixture());
    app.post("/notes/heat", json!({ "body": "the diner" })).await.expect(200);

    app.emit("viewing.ended", json!({ "itemId": "heat" })).await.unwrap();
    app.run_job("notes.prune").await.unwrap();

    assert!(app.get("/notes/heat").await.json::<Vec<Note>>().is_empty());
}
```

`run_job` runs a job by its key, and `emit` tells the module of an event by its
topic, adding its `type`. Both wait until the work is done and answer what it
failed with. A topic the module does not listen to fails the test.

## Fake the server the module calls

A server the module calls over HTTP is a `FakeUpstream`, answered inside the
test with no socket:

```rust
use kroma::serde_json::{json, Value};
use kroma::testing::{FakeUpstream, Received};

#[test]
fn a_call_to_the_upstream_is_answered_and_recorded() {
    let tmdb = FakeUpstream::new().get("/movie/949", |_call: &Received| json!({ "title": "Heat" }));

    let body: Value = kroma::http::Fetch::new()
        .purpose("metadata")
        .get(&format!("{}/movie/949", tmdb.url()))
        .unwrap()
        .json()
        .unwrap();

    assert_eq!(body["title"], "Heat");
    assert_eq!(tmdb.requests()[0].path(), "/movie/949");
}
```

Every `Fetch` to `tmdb.url()`, an address such as `http://upstream-1.test`, is
recorded and answered by the first route that matches its method and path. A
call that no route matches answers `404` and names the call, unless a
`fallback` catches it. A handler returns JSON, a string, a `(status, body)`
pair, or a `Response` with headers. A call made through a SOCKS5 proxy is not
answered, since it would reach the server only through that proxy. Nothing
binds a socket, so these tests also run as a component.

A device whose certificate the module pins is `FakeUpstream::showing(&key)`,
at `https://upstream-<n>.test`. `Fetch::peer_key` reads `key` from it, and a
call pinned to any other key fails, as it would against the device.

A device at home is `FakeUpstream::local()`, at `http://upstream-<n>.local`.
A call made with `Fetch::public_only` never reaches it, as it would never
reach a private address, so a test can show that a URL any account chose
stays off the server's network.

The test is held to `module.json`: a `Fetch` for a purpose that no
`permissions.net.connect` entry declares panics, and names the purpose,
because the host would refuse it. Only the purpose is compared, since a fake
server never matches a declared host.

## Check a point against its contract

The conformance suite runs every method of a point against your routes: is it
mounted, does it answer in its envelope, does it read `{}`, an empty body and
an ask with an unknown key, and does the contract read everything it answers.
This is the trailers module's, in
[`serve/tests/conformance.rs`](https://github.com/kromatv/modules/blob/main/modules/tv.kroma.trailers/server/src/serve/tests/conformance.rs):

```rust
#[kroma::test]
async fn the_module_answers_the_trailer_contract() {
    let dir = temp_dir("trailers-conformance");
    let trailers = Trailers::with(youtube(), dir.path().to_path_buf(), 64);
    let host = StubHost::new().with_service(Arc::new(trailers));
    let app = TrailersModule.points().with_state(Host::from(ctx(host)));

    let report = conformance::<trailer::Point>(app).await;

    report.assert();
}
```

It takes any routes with their state applied, generated or written by hand,
so it also proves that a hand-written provider speaks the contract. By default
it asks the examples of the contract. `.with_ask::<trailer::method::Read>(ask)`
asks a method with an ask of your own. `assert` fails with every finding, and
`failures()` lists them.

To test a module that calls a point, stand up a `Fake` provider. The VPN
module's page reads the engine's traffic through the `vpn` point, in
[`routes/tests.rs`](https://github.com/kromatv/modules/blob/main/modules/tv.kroma.vpn/server/src/routes/tests.rs):

```rust
#[tokio::test]
async fn bandwidth_asks_the_engine_for_the_day_when_the_window_is_unknown() {
    let host = Fake::<Point>::new()
        .answers::<method::Bandwidth>(|ask| {
            Ok(Some(BandwidthView {
                range: ask.range,
                ..BandwidthView::default()
            }))
        })
        .serve(StubHost::new())
        .await;
    let app = app(host);

    let view: serde_json::Value = app.get("/vpn/bandwidth?range=live").await.expect(200).json();

    assert_eq!(view["range"], json!("24h"));
}
```

`serve` answers the point on the host it returns, and `named(id)` contributes
it under an id, for a point modules answer by name. A method the fake has no
answer for answers `404`, which the caller reads as not served.

## Test the page

A page test needs an SDK at 0.1.41 or later. It runs on Vitest, against the
kit, the hooks and the client the SDK carries, which are the ones a server
draws the page with. A project that `kroma create` wrote has a first test
beside its page. In an older one, install what they run on:

```bash
bun add -d vitest jsdom @testing-library/react react-dom
```

`moduleHost` stands in for the KROMA app, so the test runs the SDK's real hooks
instead of mocking them:

```tsx
import { moduleHost } from '@kromatv/sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useAdd } from './api.gen';

it('sends a new note to the title it names', async () => {
  const host = moduleHost({ 'POST /notes/movie-1': { id: 1, body: 'rewatch' } });
  const { result } = renderHook(() => useAdd(), host);

  await act(() => result.current.run({ item: 'movie-1', body: 'rewatch' }));

  expect(host.requests).toEqual([{ route: 'POST /notes/movie-1', body: { body: 'rewatch' } }]);
});
```

The module's API answers from the object passed in, keyed by method and path,
and the caller's schema reads each answer. An `Error` answers `500` with its
message, and a route left out answers `404`. `host.requests` lists what was
sent, as `{ route, body }`, and `host.emit(type, fields)` delivers a server
event to `useServerEvents`. `useT` returns each key, followed by its variables
as JSON (`page.hello {"answer":"hi"}`), and `echoT` does the same for code
that takes a translator. `useFetch` and `usePoll` run on a new query cache that
never retries.

A whole page draws the same way. A page that waits for its data is drawn inside
`act`, which waits with it:

```tsx
await act(async () => render(<NotesPage />, host));
```

`createInputTestHost`, from `@kromatv/ui/testing`, renders a page with a field
or a button to press. A `.test.tsx` has a page to draw on and a `.test.ts` has
none, and every test starts with an empty page, the real clock and no stub. An
icon draws an empty `svg` whose class is its name, `tabler-icon-pencil`.

`kroma test` needs no configuration. To change one, write a `vitest.config.ts`,
which it then uses:

```ts
import moduleTests from '@kromatv/sdk/vitest';
import { mergeConfig } from 'vitest/config';

export default mergeConfig(moduleTests, { test: { testTimeout: 10_000 } });
```

In a checkout of KROMA, `moduleHost` comes from
`@kromatv/module-sdk/testing`, and the root's Vitest runs the page tests with
the rest: `bun run test modules/tv.acme.notes`. A test with no `vi.mock` runs in
its fast shared project.

## Run the tests as a component

`bun run kroma test --component` runs the same cargo tests the way the module
runs: each as a component on the server's own host, in an instance of its own,
with one thread, no socket, a real database behind the `sql` import, and each
folder at its own path, since WASI refuses an absolute symbolic link that a
native build follows. Run it before you publish: a module can pass every test
as a program of your machine and still fail on a server.

The host comes with the SDK. Cargo builds it the first time, which takes a few
minutes, and keeps it in the module's target directory.

`TestApp`, `FakeUpstream`, `kroma::testing::serve` and a served `Fake` answer
inside the process there, so their tests run too. A test that cannot run
in a component says why, and the reason shows in the report:

```rust
#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn every_call_carries_the_credential() {}
```

When none of a file's tests can, its module says so once:

```rust
#[cfg(all(test, not(target_family = "wasm")))]
mod tests;
```

A repository that holds several modules runs them all when no folder is given:

```bash
bun run kroma check              # manifests, frontend types, clippy
bun run kroma test               # the cargo tests, then the page's
bun run kroma test --component   # the cargo tests, each as a component
```

## Next steps

- [Audit a module](audit.md): start it alone and list what it attempts.
- [Publish a module](publishing.md)
