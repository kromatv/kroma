//! SQLite persistence (rusqlite + r2d2 pool).
//!
//! The whole library lives in SQLite. A scan computes the full set of
//! libraries/shows/items and atomically swaps it in via [`replace_all`]. Read
//! queries run on `spawn_blocking` threads against a small connection pool.
//!
//! Performance: WAL journaling, `synchronous=NORMAL`, a 256 MiB mmap and a 16
//! MiB page cache are set on every pooled connection; reads never block the
//! single writer, and the indices below keep movie/show/episode lookups O(log n).
//!
//! This module is the directory root: the connection pool comes from
//! `kroma-sqlite`, the shared row-mappers live in [`rows`], the item hydration in [`hydrate`] and
//! the schema DDL plus `init`/`migrate` in [`schema`]. It re-exports those and
//! the per-domain query submodules below as a flat namespace so
//! `db::list_movies(...)` etc. resolve unchanged.

#[cfg(target_family = "wasm")]
extern crate kroma_sqlite_guest as rusqlite;

use anyhow::Result;
use rusqlite::{params, Connection, Row};

use kroma_domain::{MediaItem, Permission, User};

mod accounts;
mod admin;
mod catalog_query;
mod chunked;
mod downloaded_subs;
mod downloads;
mod file_chapters;
mod file_cast;
mod file_list;
mod file_songs;
mod hydrate;
mod ingest;
mod jobs;
mod library;
mod markers;
mod media;
mod cast_devices;
mod passkeys;
mod planner;
mod playback;
mod rows;
// Kept namespaced (`db::pipeline::…`) rather than glob-exported: its `counts`
// would clash with `media::counts`, and the call sites read clearer scoped.
pub mod audio_analysis;
mod curated;
pub mod network_flows;
pub mod network_inbound;
pub mod notification_deliveries;
pub mod notifications;
pub mod pipeline;
pub mod push_subs;
mod reports;
mod requests;
mod suggest;
mod taste;
mod text_pairs;
// Namespaced (`db::translations::…` / `db::metadata_core::…`) rather than
// glob-exported: the generic language cache the whole app writes into, kept
// scoped so `put`/`resolve_*`/`get_core` read clearly at the call sites.
mod backup;
mod core_tables;
mod grant;
mod home;
pub mod imports;
pub mod art_beside;
pub mod art_chosen;
pub mod art_embedded;
pub mod localize;
pub mod metadata_core;
pub mod people_found;
mod scanned;
mod schema;
#[cfg(not(target_family = "wasm"))]
pub mod soundtracks;
#[cfg(test)]
mod failed_reads;
#[cfg(test)]
mod failed_writes;
#[cfg(test)]
mod writes_in_turn;
mod visibility;
#[cfg(any(test, feature = "testing"))]
pub mod testing;
pub mod small_downloads;
pub mod text_beside;
pub mod title_edits;
pub mod tmdb_answers;
pub mod tmdb_pin;
pub mod together_rooms;
pub mod housekeeping;
pub mod translations;
pub mod upgrade_tasks;
mod vectors;

pub use accounts::*;
pub use admin::*;
pub use audio_analysis::*;
pub use backup::*;
pub use cast_devices::*;
pub use catalog_query::*;
pub(crate) use chunked::*;
pub use core_tables::is_core_table;
pub use curated::*;
pub use downloaded_subs::*;
pub use downloads::*;
pub use file_chapters::*;
pub use file_cast::*;
pub use file_songs::*;
pub use home::*;
pub(crate) use hydrate::*;
pub use ingest::*;
pub use jobs::*;
pub use library::*;
pub use markers::*;
pub use media::*;
pub use passkeys::*;
pub use playback::*;
pub use kroma_sqlite::{
    apply_migrations, init_scoped, open, Generation, Grant, Pool, PoolInner, PooledConn,
    MAPPED_BYTES,
};
#[cfg(not(target_family = "wasm"))]
pub use kroma_sqlite::{journal_of, Draft};
pub use reports::*;
pub use requests::*;
pub(crate) use rows::*;
#[cfg(not(target_family = "wasm"))]
pub use schema::{come_back, go_back, init_at_once};
pub use schema::{init, schema_version, version_held};
pub(crate) use schema::{FILE_COLS, ITEM_COLS};
pub(crate) use kroma_sqlite::{placeholders, Statements, IN_CHUNK};
pub use suggest::*;
pub use taste::*;
pub use vectors::*;
pub use visibility::*;

pub(crate) fn now_or_blank() -> String {
    kroma_primitives::now_iso8601()
}

pub use schema::CORE_TABLE_VERSIONS;
pub mod setup;

mod maturity;
pub use maturity::*;

mod title_rules;
pub use title_rules::*;

mod kids;
pub use kids::*;
