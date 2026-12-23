//! What a KROMA+ relay reaches this server with, and where the server stands
//! with it. The connections themselves are the server binary's. See
//! `docs/relay.md`.

mod route;
mod way;

pub use route::{Domain, Relay, RelayRoute, Signed};
pub use way::{Measure, Post, Way};

/// Why the core connects to a relay, and calls the licence service about the
/// name it is reached by there.
pub const PURPOSE: &str = "relay";
