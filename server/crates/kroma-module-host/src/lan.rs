//! The local network as a capability: a module publishes a service or searches for
//! devices without holding a socket, and only if its manifest declares discovery.

use std::sync::OnceLock;
use std::time::Duration;

pub use crate::outside::{LanReply, LanService};
use crate::outside::{Outside, outside};

/// Publish `service` until [`withdraw`] or until the module stops.
pub fn announce(service: LanService) -> Result<u64, String> {
    outside()?.announce(service)
}

pub fn withdraw(announcement: u64) {
    let Ok(outside) = outside() else { return };
    outside.withdraw(announcement);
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
    outside().map(Outside::addresses).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn one_router(target: &str) -> Result<Vec<LanReply>, String> {
        Ok(vec![LanReply {
            source: "192.168.1.1".into(),
            headers: vec![("nt".into(), target.into())],
        }])
    }

    #[test]
    fn nothing_is_heard_until_the_runtime_connects_a_way_to_hear() {
        let before = heard("upnp:rootdevice");

        connect_hearing(one_router);
        let after = heard("upnp:rootdevice").unwrap();

        assert_eq!(before.unwrap_err(), NOT_HEARING);
        assert_eq!(
            after[0].headers,
            [("nt".to_string(), "upnp:rootdevice".to_string())]
        );
    }

    #[test]
    fn a_test_has_no_local_network_to_publish_on_or_to_search() {
        let announced = announce(LanService::default());
        let searched = search("upnp:rootdevice", Duration::from_secs(1));
        withdraw(1);

        assert!(announced.is_err());
        assert!(searched.is_err());
        assert!(addresses().is_empty());
    }
}
