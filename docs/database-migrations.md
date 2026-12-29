# Database migrations

The core database is versioned with `PRAGMA user_version`. A new file starts
from a baseline, every change since is a numbered step, and a database that is
already up to date costs one read of its file header at boot.

The engine lives in `kroma-sqlite` (`migrate`, `Schema`, `Step`). A module's own
database takes the same steps, written as the numbered SQL files of its
`migrations/` folder and pinned by `migrations.lock`; see
[Store data](modules/storage.md#change-the-schema). The core's history is in
`server/crates/kroma-db/src/schema/`.

| File | What it holds |
|---|---|
| `baseline.sql` | The shape a new database starts from, generated, never edited by hand |
| `steps.rs` | Every step since the baseline, oldest first |
| `steps/NNNN_name.sql` | One step's SQL, compiled into the binary with `include_str!` |
| `legacy.rs` | The pre-versioning schema and migration list, run once on an old database |
| `fixtures/vX.Y.Z.sql` | The schema real releases left behind, for the upgrade tests |
| `table_versions.json` | Per table, the version that last changed it and the one that last broke a module built before, generated |

## Adding a change

```bash
bun run ci schema new users_theme
```

This creates `steps/0002_users_theme.sql` and appends it to `steps.rs`. Write
the SQL, then run `cargo test -p kroma-db schema::`. The tests build a new
database and upgrade every fixture release, and fail if the two disagree on any
table, column, index or foreign key.

They also fail until `table_versions.json` says what the step did:

```bash
KROMA_BLESS_SCHEMA=1 cargo test -p kroma-db table_versions
```

The test applies the baseline and every step to an empty database and records,
for each table, the last step that changed it and the last one that broke it:
a column dropped or altered, an index, foreign key or trigger removed, a
NOT NULL column added without a default, or a column that existed before the
step rewritten. A `Run::Code` step prepares none of its writes on an empty
database, so it names the tables it rewrites in `CODE_STEP_TABLES`, and the test
fails until it does.

That file is what a module's `engines.core` is read from (see
[the module reference](modules/reference.md#engines)). A step that changes a
table a module's `storage.core` grant names moves that module's bundle, and
the next release gives it a new version. One that breaks such a table makes every
server from this step on refuse the module's older builds, by table, until it is
rebuilt.

An upgrade is every pending step in one transaction, with the version it reaches
in the same commit. A step that fails, or a power cut, leaves the database
exactly as the build before left it, at the version it had. The server then does
not start and names the step, and the build before still opens the database. On a
Synology that build is started again by itself.

A step that has shipped is never edited. A fix is a new step.
`schema/shipped_steps.json` holds the hash of every SQL step, and a test fails when
one changes. Add the line of a new step with
`KROMA_BLESS_SCHEMA=1 cargo test -p kroma-db every_step_is_locked`.

Another test fills every table of the databases that past releases left
(`schema/fixtures/`), upgrades them, and fails on any row or value that is gone.
A step that drops something on purpose names it there. At each release, add its
schema to the fixtures.

### Prefer a step older builds still read

Going back to the build before an update is safe only while that build can read
what the update left. A step that adds a table, an index, or a column with a
default changes nothing for an older build. One that drops, renames or rewrites
something does.

So split a change that removes something over two releases:

1. The first adds the new shape, writes both and reads the new one.
2. A later one drops the old shape, once nobody goes back past the first.

`READABLE_FROM` in `steps.rs` is the oldest version whose build still reads the
latest one: the last step that changed something an older build reads. A test
derives it from the steps and fails until the constant says the same.

### When SQL is not enough

- **A table rebuild** (dropping NOT NULL, changing a type or a key, the
  12-step procedure from the SQLite docs): set `rebuilds: true`. Foreign keys go
  off around the whole upgrade, and the step is refused if any row points at one
  it removed. No step of that upgrade can count on `ON DELETE CASCADE`.
  Rows that pointed at nothing before the step do not count against it: a
  restored backup leaves some until the library is scanned again.
- **Data that needs Rust**: `run: Run::Code(fn)`. The function gets the
  upgrade's transaction.
- **Long backfills** do not belong in a step: a step blocks the boot. Queue them
  as a job.

### Work outside the database

A transaction can take back a column, not a file that was moved. Work on the
data directory (moving artwork, rewriting a cache, renaming a folder) is an
upgrade task instead: an entry in `TASKS` in
`kroma-engine/src/services/upgrade_tasks.rs`, with a name it keeps forever and
a `run(&SharedState)` that is idempotent and can resume.

Every task the `upgrade_tasks` ledger has not seen finish runs once, in order,
in the background after boot. A failure is logged and recorded with its error,
the next task still runs, and the failed one is tried again at the next boot.
A task that needs the schema a step adds ships in the same release as the step:
steps run before the server starts, tasks after.

## Opening a database a newer KROMA upgraded

Every upgrade writes a row to `schema_history`: the version it reached, and the
`READABLE_FROM` of the build that ran it. A build that finds a version above its
own reads that row:

- `readable_from` is at or below its own latest version: it opens the database as
  it is and logs a warning. Nothing written since the update is lost.
- It is above, or there is no row: it refuses, and does not read the database with
  the wrong shape. A module's database has no such table, so a newer one is always
  refused.

It also refuses a database older than the baseline, once the baseline has been
squashed past it. The error says to open it with an earlier release first.

## The copy kept before an upgrade

Before upgrading an existing file, the engine copies it beside itself as
`kroma.db.pre-vN` and keeps the last two. The copy is written as
`kroma.db.copying`, flushed to the disk and only then given its name, so a
`.pre-vN` file is always a whole database.

The file and its log (`kroma.db-wal`) are read and written byte by byte, while
the write lock is held. They are in memory by then, so a database of 100 MB takes
a fraction of a second. The copy is never made by sharing the blocks of the file
(a reflink): on btrfs, a database that has been written to for months is in
thousands of pieces, and sharing them costs a read and a write of the disk for
each one. On a NAS with hard disks that took 13 seconds.

When the copy reaches the disk depends on what the upgrade does:

- Older builds still read the result: the server upgrades, answers, and flushes
  and names the copy behind the open port (the job `database.copy` in Admin,
  Performance). A power cut in between leaves the upgraded database, whole, and
  no copy.
- They do not, or it is a module's database: the copy is flushed and named first.

When no copy can be made (a full disk), it depends on what the upgrade does:

- Older builds still read the result: it logs a warning and upgrades.
- They do not, or it is a module's database: it refuses to upgrade, leaves the
  database as it was, and says to free some space.

## Databases from before versioning

A database with tables and `user_version = 0` was written by a release that
replayed its whole migration list on every boot. The engine runs that list once
(`legacy.rs`), ignoring only the errors that mean "already applied", logging
any other, and then sets the baseline version. From then on it takes steps like
any other database.

A restored backup still goes through the legacy data migrations, so rows saved
in an older shape are filled in at once.

## Squashing

When the steps pile up, regenerate the baseline from the current schema and
raise `baseline_version` to the last step's version, then delete those steps.
While `legacy.rs` still describes the baseline,
`KROMA_BLESS_SCHEMA=1 cargo test -p kroma-db the_baseline_is` rewrites
`baseline.sql` from it.

A squash also rewrites `table_versions.json`: the history before the baseline is
gone, so every table reads as changed at the new baseline version. Every module
with a core grant then needs a server at that version from its next build, so
squash only past the oldest server the modules still support.
