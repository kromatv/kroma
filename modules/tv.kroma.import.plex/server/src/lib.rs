//! The Plex importer: it answers the core's `importer` point for a Plex Media
//! Server. It signs in to plex.tv with a PIN the owner approves there, then
//! reads the server's libraries, users, watch state and plays, and describes
//! them. It changes nothing on plex.tv or on the server, and writes nothing to
//! KROMA: the core decides what each thing becomes.
//!
//! Every Plex fact the code relies on is in `docs/reference/plex-api.md`.

mod account;
mod connect;
mod discover;
mod failure;
mod ids;
mod library;
mod paging;
mod plays;
mod plex;
mod route;
mod serve;
mod server;
mod states;
mod store;
mod survey;
#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;
mod titles;
mod unlock;
mod web;
mod xml;

use kroma::db::Step;
use kroma::points::importer;
use kroma::prelude::*;

/// The Plex importer as the host starts it: the `importer` point, over plex.tv,
/// the servers it names and the module's own database.
pub struct PlexImport;

impl Module for PlexImport {
    fn points(&self) -> Router {
        importer::provide(serve::Reader::new())
    }

    fn migrations(&self) -> &'static str {
        store::MIGRATIONS
    }

    fn steps(&self) -> &'static [Step] {
        store::STEPS
    }
}
