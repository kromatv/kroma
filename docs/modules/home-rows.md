# Add a row to the home page

A module can add rows to a viewer's home page. The server asks the module for
them while it builds that viewer's home, fills them with the titles itself and
lays them after the admin's curated rows. The web, TV and phone apps draw them
like the server's own rows, so the module writes no page and the apps need no
update. The install screen tells the operator that the module adds rows to the
home page.

## Before you begin

- A module with a component, such as the one
  [Write your first module](first-module.md) creates. A row needs no page.
- [Define, answer and call a point](points.md). A row is an answer to the
  core's `home-row` point.

## Answer the point

1. In `module.json`, declare the answer:

   ```json
   "contributes": [{ "point": "home-row" }]
   ```

2. Implement `home_row::Provider` from `kroma::points`. It has one method,
   `rows`:

   ```rust
   use kroma::points::{home_row, HomePage, HomeRow, HomeRowAsk, HomeRows, Words};
   use kroma::{Ctx, Result};

   pub(crate) struct Tonight;

   impl home_row::Provider for Tonight {
       async fn rows(&self, ctx: Ctx, ask: HomeRowAsk) -> Result<HomeRows> {
           if ask.page != HomePage::Home {
               return Ok(HomeRows::default());
           }
           let ids = picks_for(&ctx, &ask.user_id).await?;
           let reason = Words {
               key: "rows.tonightWhy".into(),
               params: [("count".into(), ids.len().into())].into(),
           };
           Ok(HomeRows {
               rows: vec![HomeRow {
                   id: "tonight".into(),
                   title: Words { key: "rows.tonight".into(), ..Words::default() },
                   reason: Some(reason),
                   ids,
               }],
           })
       }
   }
   ```

3. Mount it in the module's `points`:

   ```rust
   fn points(&self) -> Router {
       home_row::provide(Tonight)
   }
   ```

4. Add the words to `locales/en.json`, and to every other catalog the module
   ships:

   ```json
   "rows.tonight": "Tonight",
   "rows.tonightWhy": "{count} titles for your evening"
   ```

A server that predates home rows never asks.

## The ask and the answer

The server asks with a `HomeRowAsk`:

| Field | What it holds |
| --- | --- |
| `userId` | the viewer whose home is being built |
| `locale` | the viewer's language, such as `fr` or `en` |
| `page` | the page being built. Only `home` today; answer no rows for a page the module does not know |
| `limit` | the most rows the server takes from one module, 2 |

The module answers `HomeRows`, a list of `rows`. Each row is:

| Field | What it holds |
| --- | --- |
| `id` | the row's name, in kebab-case, at most 64 characters, unique within the module. The server names the row `module:<module id>:<id>` |
| `title` | a `Words`: a `key` in the module's catalogs, and the `params` its message fills in, each a string or a number |
| `reason` | an optional `Words`: one line on why the row is there. The app draws a row that has one as a collection |
| `ids` | the titles, best first: a movie's item id or a show's id, the ids the server's own rows hold |

## What the server does with the rows

- It asks each module answering the point in turn, and waits one second for
  each. Once a second has gone on the modules it asks no more of them, so a
  slow module can cost the home at most about two seconds.
- It asks first the modules an admin moved up under Admin → Modules → Places,
  and never asks one the admin hid from the home.
- It reads at most 64 KiB of an answer. A module that fails, answers an `Err`,
  is late or answers more adds no row.
- It keeps the first two rows that have a valid `id` and a `title`, and the
  first 40 ids of each. A home holds at most four module rows in all: once it
  has four, it asks no other module.
- It drops an id its catalog does not hold, a title the viewer may not see (a
  library they have no access to, a title above their maturity level), and a
  title a row above already offers. A row left with fewer than five titles is
  not shown.
- It writes the words in the viewer's language from the module's catalogs, then
  in English, then from its own catalogs.
- A session in the Kids experience asks no module.

The server keeps a viewer's home for up to ten minutes, then serves the kept
one while it builds the next. A module is not asked on every visit, and a
change to its rows shows on a later one.

## Next steps

- [Translate a module](strings.md)
- [Test a module](testing.md#check-a-point-against-its-contract): the
  conformance suite checks the answers against the contract.
