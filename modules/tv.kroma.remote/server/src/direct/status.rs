//! Where the direct way in stands, for the admin page.

use std::net::Ipv4Addr;

use serde::Serialize;

/// Where the direct way in stands.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum DirectState {
    #[default]
    Off,
    HttpsOff,
    Searching,
    NoRouter,
    Open,
    Taken,
    Refused,
    Unreachable,
}

/// The direct way in, for the admin page.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct DirectStatus {
    pub state: DirectState,
    pub address: Option<String>,
    pub behind_another_router: bool,
    /// Whether an authority can sign a certificate for the address.
    pub certifiable: bool,
    pub detail: Option<String>,
}

impl DirectStatus {
    pub(super) fn of(state: DirectState, detail: Option<String>) -> Self {
        Self {
            state,
            detail,
            ..Self::default()
        }
    }
}

pub(super) fn behind_another_router(address: &str) -> bool {
    address.parse::<Ipv4Addr>().is_ok_and(|ip| {
        let [first, second, ..] = ip.octets();
        ip.is_private() || (first == 100 && (64..128).contains(&second))
    })
}
