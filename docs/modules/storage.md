# Store data

A module has no database unless it declares one. This guide declares the
module's own database, writes its schema as numbered SQL files, reads and
writes it from a route, and reaches a slice of the core database when the
module needs one.

Most modules need none: 12 of the 21 first-party modules never open a
database.

## Declare the database

1. In `module.json`, add `storage`:

   ```json
   "storage": {}
   ```

2. In `server/Cargo.toml`, turn on the `storage` feature of `kroma`. Without
   it, the crate compiles without the database API:

   ```toml
   [dependencies]
   kroma = { path = "../node_modules/@kromatv/sdk/rust/kroma", features = ["storage"] }
   ```

   Inside the KROMA repository the path leads to `../../../server/crates/kroma`
   instead. `kroma create --storage` writes both, in a module that keeps
   notes: its table, three routes, a page and their tests.

The module now has two databases, and they are not interchangeable:

- `ctx.store()` is the module's own file, `module.sqlite`. The module owns it
  outright, its schema is applied there, and nothing else reads it. A table
  only the module uses belongs here, above all one that holds a credential.
- `ctx.db()` is the shared core database, reached only through the slice
  `module.json` grants; see [Reach the core database](#reach-the-core-database).
  A module that declared no grant still gets it, and every statement on it is
  refused with the name of the table.

## Write the schema

1. Next to `module.json`, create a `migrations/` folder, and in it the first
   file, `0001_notes.sql`:

   ```sql
   CREATE TABLE IF NOT EXISTS notes (
       id INTEGER PRIMARY KEY,
       user_id TEXT NOT NULL,
       item_id TEXT NOT NULL,
       body TEXT NOT NULL
   );
   ```

2. In `server/src/lib.rs`, build the schema from the folder and hand it to the
   host:

   ```rust
   use kroma::prelude::*;

   pub struct Notes;

   impl Module for Notes {
       fn schema(&self) -> Migrations {
           kroma::migrations!()
       }
   }
   ```

3. Lock the file:

   ```bash
   bun run kroma check --fix
   ```

   It writes `migrations/migrations.lock`, with the sha256 of every file.

`kroma::migrations!()` reads the folder when the crate compiles, so the bundle
reads nothing at run time and runs on any server that runs modules with
storage. The host applies the schema before the module starts, once, however
many instances it runs. An SDK before 0.1.40 has no `schema`: answer `migrations()`
with the `baseline` of that value, and `steps()` with its `steps`.

## Change the schema

A migration that shipped is never edited. An installed database already ran
it and never runs it again, so a table added to `0001` after a release reaches
new installs only, and every existing one fails on the missing table.

To change the schema, add the next file, then lock it:

```sql
ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
```

```text
migrations/
  0001_notes.sql       creates a new database
  0002_pinned.sql      applied once to every database made before it
  migrations.lock      the sha256 of every file above
```

`0001` is the baseline a new database is created from. Every later file is a
step, named by its file name, applied once and in order. The steps a database is
missing run in one transaction: if one fails, none of them is kept. The version
is in the file's `PRAGMA user_version`. A gap, or two files with one number, fail
the compile.

A step that rebuilds a table (create the new one, copy, drop, rename) starts
with the line `-- kroma: rebuilds`. The host then turns foreign keys off for the
whole upgrade, so no step of it can count on `ON DELETE CASCADE`, and checks them
after the step.

`kroma check` refuses a locked file that changed or is gone, and a file that is
not locked. A locked file that changed fails the compile too, with the name of
the file to add instead. A file that never left your branch can still be
rewritten: delete its line from `migrations.lock`, then run
`bun run kroma check --fix` again. Lock a new file before you build: cargo does
not notice a new file in a folder, and the lock that `--fix` rewrites makes it
look again.

The host applies the steps through the same guard as every other statement
on the file, and keeps a copy of the file before an upgrade. If it cannot keep
one (a full disk), it does not upgrade and the module does not start. A database written
before the module had steps runs its baseline once more, then takes them. The
host refuses to start the module on a database that a newer version of the
module wrote, instead of reading it with the wrong shape. The release of the
KROMA repository's modules runs `kroma check` before it builds anything.

## Read and write from a route

`ctx.store()` is the module's own database. It runs each statement off the
async runtime, and a statement that fails answers `500`:

```rust
#[kroma::get("/notes/{item}")]
async fn list(ctx: Ctx, user: User, item: String) -> Result<Vec<Note>> {
    let sql = "SELECT id, body FROM notes WHERE user_id = ?1 AND item_id = ?2";
    ctx.store().all(sql, (user.id.clone(), item)).await
}
```

- `all` reads every row, `optional` the first one if there is any, and `one`
  the first one or a `404`.
- `execute` runs one statement and answers how many rows it changed.
- `run` hands over a connection, for a transaction or anything the others do
  not cover.

A row is read into a type by column. A struct takes each column into the field
of that name, matched without case or underscores, so `created_at` fills a
field sent as `createdAt`. A tuple or a single value takes the columns in
order, and an `INTEGER` column fills a `bool`.

## Reach the core database

`ctx.db()` is the shared core database, and the module reaches only the slice
`module.json` grants. Every statement passes SQLite's authorizer, built from
the grant, when it is prepared:

```json
"storage": {
  "core": { "read": ["requests", "users.username"], "write": ["wanted"] }
}
```

`read` and `write` name tables, or one column of a table. The authorizer
refuses anything else, and its error names the table.

- A column named in a `WHERE` is read as much as one that is selected.
- A foreign key reaches its other table: writing a child row reads the parent,
  and a cascading delete writes the child.
- A `write` entry for one column, such as `users.language`, allows `UPDATE` of
  that column and nothing else. `INSERT` and `DELETE` act on a whole row, so
  they need the whole table, `"write": ["users"]`, and are refused under a
  grant for one column.
- A module the official registry does not ship never gets the tables that hold
  a credential (`settings`, `users` whole or `users.password_hash`), nor any
  write on `users`. See
  [module security](../module-security.md#how-each-permission-is-enforced).

A module cannot create a table in the core database. A table that the core
reads, such as `downloads` for the progress shown on a title, or that carries
messages between the core and a module, such as `whisper_jobs`, lives in the
core schema, and the module holds a grant on it.

A core schema step that changes a table the grant names changes the module
too: its next build records that step's version as `engines.core` (see the
[reference](reference.md#engines)), and the bundle changes with it. Name
the columns you select and insert, so that a column the core adds later breaks
nothing.

`adopt` moves tables a module used to keep in the core database into its own
file, once, before it next starts:

```json
"storage": { "adopt": ["indexers"] }
```

The host moves them only for a module the official registry shipped, and an
update that adopts a table the installed version did not waits for the
operator.

## How the host holds the files

The component carries no SQLite. `kroma-sqlite-guest` is rusqlite's API for a
component: the database helpers run on it, and every statement goes to the
host's `sql` import, which opens the files and enforces the grant.

- The host keeps the module's own file in `<data>/databases/<id>/`, a folder no
  module holds, and with it the last two copies taken before an upgrade.
- A module names its databases, never a path. The import opens a file name of
  letters, digits, `.`, `_` and `-` in the module's folder, and follows no
  link.
- The import refuses `ATTACH`, and every `PRAGMA` on the module's own file but
  a short list.
- A database a module kept in `<data>/modules/<id>/` before moves to the new
  folder once, at the module's next start.

A crate that writes SQL through `rusqlite` itself depends on
`kroma-sqlite-guest` for `wasm32` and names it with
`extern crate kroma_sqlite_guest as rusqlite;`, as `tv.kroma.indexer` does.
See [module security](../module-security.md) for what the import allows.

## Share a row with another module

A point gives no database access. A module answering a point reads its own
database and answers what the caller needs, so a credential stays where it is.
Name a row by its id, and let the module that owns it read it.

## Next steps

- [Test a module](testing.md): `TestApp` applies the schema to a database of
  its own.
- [The core's migrations](../database-migrations.md), which follow the same
  rules.
