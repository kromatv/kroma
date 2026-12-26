//! The Downloads module's persistence, split by who reads it.
//!
//! `download_clients` is this module's alone, credentials included, so it lives
//! in this module's OWN database, which is what [`MIGRATIONS`] creates.
//! The `downloads` ledger is shared: the core reads it for the live progress
//! overlay on request / discover lists, and `request_id` is a real foreign key
//! into `requests`. It is therefore part of the CORE schema, and this module
//! reaches it through the grant its `module.json` declares.

pub use kroma::db::*;

mod bandwidth;
mod clients;
mod contents;
mod downloads;
mod drops;
mod queue_now;
#[cfg(test)]
pub(crate) mod test_support;

pub use bandwidth::*;
pub use clients::*;
pub use contents::*;
pub use downloads::*;
pub use drops::*;
pub use queue_now::*;

const SCHEMA: Migrations = kroma::migrations!();

pub const MIGRATIONS: &str = SCHEMA.baseline;

/// Every change to this module's database since [`MIGRATIONS`], oldest first.
pub const STEPS: &[Step] = SCHEMA.steps;

pub const EMBEDDED_CLIENT_ID: &str = "embedded";
