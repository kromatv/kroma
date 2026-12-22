//! The local network as a capability: a module publishes a service or searches for
//! devices without holding a socket, and only if its manifest declares discovery.

use std::sync::OnceLock;
use std::time::Duration;

pub use crate::outside::{LanReply, LanService};
use crate::outside::outside;

/// Publish `service` until [`withdraw`] or until the module stops.
pub fn announce(service: LanService) -> Result<u64, String> {
    outside()?.announce(service)
}

pub fn withdraw(announcement: u64) {
    if let Ok(outside) = outside() {
        outside.withdraw(announcement);
    }
}

/// One SSDP search for `target`, and everything that answers within `wait`.
pub fn search(target: &str, wait: Duration) -> Result<Vec<LanReply>, String> {
    outside()?.search(target, wait)
}

/// How a component hears what devices announce: its runtime connects it once at
/// start, when the module was built with the SDK's `lan-notices` feature.
pub type Hear = fn(&str) -> Result<Vec<LanReply>, String>;

#[cfg(target_family = "wasm")]
const NOT_HEARING: &str = "this component was built without the lan-notices feature";
#[cfg(not(target_family = "wasm"))]
const NOT_HEARING: &str = "no local network in a test";

static HEARING: OnceLock<Hear> = OnceLock::new();

/// Give this component's [`heard`] calls a way out. The first one stays.
pub fn connect_hearing(hear: Hear) {
    let _ = HEARING.set(hear);
}

/// What devices announced for `target`, or for every target with `ssdp:all`:
/// the newest notice of each device, while it has not expired. The host starts
/// listening on the first call, so a router that answers no search and only
/// announces itself every few minutes is heard on a later one.
pub fn heard(target: &str) -> Result<Vec<LanReply>, String> {
    let hear = HEARING.get().ok_or_else(|| NOT_HEARING.to_string())?;
    hear(target)
}

/// This machine's LAN addresses, the primary one first.
pub fn addresses() -> Vec<String> {
    outside().map(|outside| outside.addresses()).unwrap_or_default()
}
