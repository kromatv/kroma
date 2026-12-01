# Add routes and call them from the page

A module's component answers HTTP under `/api/module/<id>/`. This guide
declares routes in the component, then calls them from the module's page
through the client that `kroma` writes from them.

## Before you begin

- A module with a page and a component, such as the one
  [Write your first module](first-module.md) creates.
- The handlers below read the module's own database. To run them as they are,
  declare one first: see [Store data](storage.md).

## Declare a route

A route is an `async fn` under `#[kroma::get]`, `#[kroma::post]`,
`#[kroma::put]` or `#[kroma::delete]`. `routes![..]` mounts the ones it names,
in the module's `routes`:

```rust
use kroma::prelude::*;

pub struct Notes;

impl Module for Notes {
    fn routes(&self) -> Routes {
        routes![list, add]
    }
}

#[kroma::dto]
pub struct Note {
    id: i64,
    body: String,
}

#[kroma::dto]
pub struct NewNote {
    body: String,
}

#[kroma::get("/notes/{item}")]
async fn list(ctx: Ctx, user: User, item: String) -> Result<Vec<Note>> {
    let sql = "SELECT id, body FROM notes WHERE user_id = ?1 AND item_id = ?2";
    ctx.store().all(sql, (user.id.clone(), item)).await
}

#[kroma::post("/notes/{item}", requires = "settings.manage")]
async fn add(ctx: Ctx, user: User, item: String, note: NewNote) -> Result<Note> {
    let sql = "INSERT INTO notes (user_id, item_id, body) VALUES (?1, ?2, ?3) RETURNING id, body";
    ctx.store().one(sql, (user.id.clone(), item, note.body)).await
}
```

The arguments are plain types, told apart by what they are:

- a name the path holds is that parameter, parsed as its type: `item` in
  `/notes/{item}`, `rest` in `/files/{*rest}`;
- `Ctx` is the host, `User` the signed-in caller, and `Option<User>` a caller
  who may have no session;
- anything else is the JSON body: one at most, and only on a `POST` or a `PUT`.

A handler returns a type the client reads as JSON, `()` for a `204`, or a
`Result` of either. A route that takes `User` answers `401` to a caller with no
session.

## Describe what a route sends

Every type a route takes or returns derives `kroma::Wire`, the description the
CLI writes the page's client from. `#[kroma::dto]` is the short form: it derives
`Serialize`, `Deserialize`, `Default` and `Wire`, with camelCase fields and a
default for any field the JSON leaves out.

A type the module only sends, holding a field that has no `Default`, derives
`Serialize` and `kroma::Wire` instead:

```rust
#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct RokuView {
    server_url: Option<String>,
    has_password: bool,
    devices: Vec<Device>,
}
```

`Wire` follows serde's `rename_all`, `rename`, `skip` and `transparent`. It
refuses generics, `flatten`, an enum carrying data and a type that contains
itself.

## Require a permission

`requires` answers `403` to an account without that permission, before the
handler runs. A misspelled permission does not compile. To decide in the
handler instead, call `user.require`, which fails with the same `403`:

```rust
user.require(Permission::SettingsManage)?;
```

## Fail with a status

A route fails with `kroma::Error`, which the client reads as
`{ "error": key }`:

- `Error::bad_request("notes.empty")` answers `400` with a key the client
  translates. `Error::not_found(key)` does the same with `404`.
- `Error::forbidden()` is the host's own `403`.
- `Error::new(status, key)` takes any status.
- Any other error that `?` lifts is logged and answered as a `500` with
  `internal error`, so its text never reaches a client.

Work that blocks, other than a database statement, runs in `kroma::blocking`:

```rust
let dir = ctx.data_dir().to_path_buf();
let files = kroma::blocking(move || Ok(std::fs::read_dir(dir)?.count())).await?;
```

## Keep state between calls

What only the running host knows, such as its data directory, or what outlives
a request, is the module's state. The host builds it once, and every `Ctx`
reaches it:

```rust
impl Module for RokuModule {
    fn state(&self, ctx: &Ctx) -> impl Any + Send + Sync {
        Roku::new(module_dir(ctx.data_dir()))
    }
}

#[kroma::get("/roku", requires = "settings.manage")]
async fn status(ctx: Ctx) -> Result<RokuView> {
    Ok(RokuView::of(&*ctx.state::<Roku>()?))
}
```

## Mount a route the client does not call

A plain axum route mounts beside the others with `merge`. It gets no hook in
the generated client, so use it for what the page does not call: a stream,
bytes, a page for another device.

```rust
fn routes(&self) -> Routes {
    routes![status, scan].merge(Router::new().route("/channel/home", get(home)))
}
```

## Call a route from the page

`kroma dev`, `kroma build` and `kroma check` write `ui/src/api.gen.ts` from the
component's attribute routes. It holds a zod schema and a type for every `Wire`
type, and a hook for every route, named after its handler. Commit it: the
page's typecheck reads it.

```tsx
import { useT } from '@kromatv/sdk';
import { Button, Field, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdd, useList } from './api.gen';

export function TitleNotes({ item }: Readonly<{ item: string }>) {
  const t = useT();
  const notes = useList({ item });
  const add = useAdd();
  const [body, setBody] = useState('');

  const save = async () => {
    if (await add.run({ item, body })) {
      setBody('');
    }
  };

  return (
    <Surface elevated border="border" px={22} py={20}>
      {notes.map((note) => (
        <Text key={note.id}>{note.body}</Text>
      ))}
      <Field.Root label={t('notes.new')} value={body} onValueChange={setBody} mb={12}>
        <Field.Input />
      </Field.Root>
      <Button label={t('notes.add')} onPress={() => void save()} disabled={add.busy} />
    </Surface>
  );
}
```

A `GET` hook returns the parsed answer and suspends until it arrives. Its
query key is the module and the route, with the parameters filled in. The
admin shows its loading state meanwhile, its error panel with a retry if the
call fails, and its access-denied panel on a `403`, so a page draws none of
them.

Any other hook returns `run`, `busy` and `error`. `run` puts the path
parameters in the path and sends the rest as the body. When the call succeeds,
it refreshes every `GET` route whose path starts the route's own, such as
`/notes/{item}` after a `POST /notes/{item}/pin`, and resolves to the answer.
When it fails, it resolves to `undefined`, and `error` holds what the server
said, or a translated "the action did not go through".

To read the route table without a server, run the component's binary natively
with `--api`:

```bash
cd server && cargo run -- --api
```

## Next steps

- [Store data](storage.md)
- [Build the page](frontend.md)
- [Test a module](testing.md)
