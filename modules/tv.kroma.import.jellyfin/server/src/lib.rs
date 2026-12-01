//! The Jellyfin importer. It answers the core's `importer` point by reading a
//! Jellyfin server over its HTTP API: one sign-in, then libraries, users, titles,
//! watch state and the last play of each title. Every call it can make is a row
//! of the `dialect` table, and all but the sign-in are a `GET`.

mod client;
mod connect;
mod dialect;
mod discover;
mod jellyfin;
mod plays;
mod queries;
mod serve;
mod sign_ins;
mod states;
mod survey;
#[cfg(test)]
mod test_support;
mod time;
mod titles;
mod web;

use std::sync::Arc;

use kroma::db::Pool;
use kroma::points::importer;
use kroma::prelude::*;

pub use dialect::{Dialect, EMBY};
pub use serve::Reader;
pub use sign_ins::MIGRATIONS;

/// The Jellyfin importer as the host starts it: the `importer` point for a
/// Jellyfin server, over the module's own database of sign-ins.
pub struct JellyfinImport;

impl Module for JellyfinImport {
    fn points(&self) -> Router {
        importer::provide(Reader::new(&dialect::JELLYFIN))
    }

    fn migrations(&self) -> &'static str {
        MIGRATIONS
    }
}

pub(crate) struct Importer {
    pub(crate) store: Pool,
    pub(crate) web: Arc<dyn web::Web>,
    pub(crate) dialect: &'static dialect::Dialect,
}
