# Backup and migration recovery audit

Reviewed 2026-10-29, alongside the server updater implementation.

## Answer

The portable backup covers important irreplaceable application data, but it is
**not a complete installation snapshot or a guaranteed rollback point**. The
Synology package and the host updater for Docker go back by themselves to the build
before when a new one does not start, with the core database that build can open.
The other adapters of the host updater do **not automatically roll back the
application and databases**.
A failing versioned SQLite migration leaves the database as it was before the
update, so the previous application still opens it. After an update that
succeeded, an older application opens the database when the newer one noted that
it still reads it, and refuses it otherwise. See
[Database migrations](database-migrations.md#opening-a-database-a-newer-kroma-upgraded).

## What is covered

`server/crates/kroma-db/src/backup.rs` explicitly exports accounts, settings,
requests/monitoring, invitations, playback history, resume progress, watched state,
My List, passkeys, notification preferences, reports, TMDB pins/file bindings,
job schedules, and downloaded subtitle rows. Module SQLite tables are exported
from each installed module's `module.sqlite`. The ZIP adds uploaded avatars and
available generated/downloaded subtitle files. Encryption is available for a
manual export; pre-update ZIPs are private local files with mode 0600 on Unix.

A schema coverage test requires every core table to be explicitly exported or
explicitly excluded. It passes. This is useful protection against a newly added
core table silently being forgotten; it does not inventory arbitrary files.

## Intentional exclusions

Media, the scanned catalogue, generated artwork/analysis/caches, sessions and
device tokens, temporary credentials, notifications/job history, metrics and
machine-specific transient state are excluded. Library IDs/settings travel so a
rescan can reconnect stable media IDs to watch history. Devices need to sign in
again after a portable restore. Statistics identity and update discovery/progress
state are not portable. This review added `update.operation` to those exclusions.

The archive does not copy the full data directory, installed module binaries,
module files outside SQLite, TLS certificate/private-key files, Compose files,
environment settings, DSM configuration, updater host configuration, or prior
application distributions/images. Some can be regenerated or reconfigured;
they still matter to full disaster recovery and require a separate host backup.

## Findings and follow-up tasks

- **Done in 0.1.41: A backup could succeed while module data was omitted.**
  A backup names the modules whose rows it could not read in `missing_modules`,
  and holds their database as it is under `damaged/`, for someone to repair. A
  restore leaves it there. An update is refused only when a database cannot be
  read as a file either.
- **P1: A restore is not all or nothing.**
  Since 0.1.41 a restore names the modules whose data did not come over
  (`leftOut` in the answer, a red notice in **Backup**): the backup did not hold
  it, the module is not installed, or its database took none of it. The rest is
  open. Asset restore ignores mkdir/write errors. Core rows commit before module
  restoration, and files are written before the core transaction. Fail on
  required missing assets, and stage a complete restore before replacing the live
  state.
- **P1: No coordinated rollback exists for an entire upgrade.**
  A database's own upgrade is all or nothing since 0.1.41, and the regression test
  `a_failing_step_undoes_the_steps_before_it` proves it. A Synology package also
  keeps the build it replaces until the new one has served for a minute, and goes
  back to it otherwise
  ([how](../server/updater/README.md#synology-dsm-7)), and the host updater does the
  same with the image it replaces
  ([how](../server/updater/README.md#docker-compose-linux-macos-windows-docker-hosts)).
  Module databases and files outside the core database are not part of it.
  Add a host-managed recovery bundle with the previous distribution identity,
  coordinated database/file snapshots, and an offline restore procedure tested
  with injected failures.
- **Done in 0.1.41: Migration snapshots were best-effort.**
  A pre-upgrade copy is now read back and flushed before it gets its name, and an
  upgrade older builds could not read is refused when no copy can be kept.
- **P2: Export is not a single consistent snapshot across stores.**
  Core tables and module tables are read sequentially without an export-wide
  read transaction. Concurrent writes can produce a logically mixed backup.
  Use consistent read snapshots and define how cross-store writes are quiesced.
- **P2: File/schema completeness is not recorded.**
  Module exports contain rows, not module distributions, schemas, indexes,
  triggers or arbitrary persisted files. Missing avatar/subtitle files are
  skipped. Record module versions/schema versions, required files, integrity
  hashes, omissions and restore compatibility in a versioned manifest.
- **P2: Recovery has not been certified on deployment targets.**
  Run a full backup → update → injected migration failure → recovery drill on
  Docker amd64/arm64 and DSM, including module data, credentials, user assets
  and watch history. Exercise disk-full, unreadable stores and failed downloads.
  Add free-space checks and an off-host backup policy. The last five backups made
  before an update are kept.

These are follow-up implementation tasks, not claims of completed recovery work.
The current automation must be described as backup-before-update with failure
reporting and manual recovery, not a full-machine backup. Only an update of the
Synology package or of the Docker image that does not start is undone by itself.

## Validation performed

- `cargo test -p kroma-db --features testing backup::`: 16 passing tests.
- `cargo test -p kroma-sqlite migrate::`: 9 passing tests.
- `cargo test -p kroma-engine services::backup --lib`: 19 passing tests.

These cover row/asset roundtrips, encrypted exports, archive bounds, table
classification, orphan progress, module SQLite rows, newer backup/schema
rejection, rollback and pre-migration snapshot retention. They do not
prove a coordinated multi-store or full-installation rollback.

## Related updater review fix

During the live restart UX check, a temporary 502/network failure cleared the
active session and routed the viewer away from update progress. The shared auth
hook now retains the active account on transient failures, while authentication
rejections still clear it. Regression tests cover offline boot, 502 boot and a
503 during refresh.
