use std::net::{IpAddr, SocketAddr};

use serde::Serialize;

use crate::services::settings::Settings;

/// The address a router forwards to this server's HTTPS port from, as the
/// module that opened it wrote it (`203.0.113.7:443`). Empty when none does.
pub const ADDRESS_KEY: &str = "remoteDirectAddress";

const HTTPS: u16 = 443;

/// The route from the internet straight to this server, open once a client can
/// check the certificate it is shown there.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PublicRoute {
    #[default]
    Closed,
    Asking,
    Refused {
        why: String,
        retry_ms: i64,
    },
    Open {
        ip: IpAddr,
        until_ms: i64,
    },
}

impl PublicRoute {
    pub(super) fn url(&self) -> Option<String> {
        match self {
            Self::Open {
                ip: IpAddr::V6(ip), ..
            } => Some(format!("https://[{ip}]")),
            Self::Open { ip, .. } => Some(format!("https://{ip}")),
            _ => None,
        }
    }
}

/// The public address the internet reaches this server at on port 443, the one
/// port a certificate authority checks an address on.
pub fn internet_address(settings: &Settings) -> Option<IpAddr> {
    settings
        .get_str(ADDRESS_KEY, "")
        .parse::<SocketAddr>()
        .ok()
        .filter(|at| at.port() == HTTPS && kroma_http::address::is_public(at.ip()))
        .map(|at| at.ip())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reached_at(address: &str) -> Option<IpAddr> {
        let state = crate::test_support::test_state();
        let written = [(ADDRESS_KEY.to_string(), serde_json::json!(address))];
        state
            .settings
            .set_patch(&state.db, written.into_iter().collect());
        internet_address(&state.settings)
    }

    #[test]
    fn only_a_public_address_on_the_https_port_is_one_an_authority_can_check() {
        assert_eq!(
            reached_at("81.2.69.160:443"),
            Some("81.2.69.160".parse().unwrap())
        );
        for address in [
            "",
            "81.2.69.160",
            "81.2.69.160:4443",
            "192.168.1.2:443",
            "100.64.3.4:443",
            "kroma.example:443",
        ] {
            assert_eq!(reached_at(address), None, "{address}");
        }
    }

    #[test]
    fn a_route_is_offered_only_while_it_is_open() {
        let open = |ip: &str| PublicRoute::Open {
            ip: ip.parse().unwrap(),
            until_ms: 0,
        };
        let refused = PublicRoute::Refused {
            why: "no answer".into(),
            retry_ms: 0,
        };

        assert_eq!(
            open("81.2.69.160").url().as_deref(),
            Some("https://81.2.69.160")
        );
        assert_eq!(
            open("2001:4860::8").url().as_deref(),
            Some("https://[2001:4860::8]")
        );
        assert_eq!(PublicRoute::Closed.url(), None);
        assert_eq!(PublicRoute::Asking.url(), None);
        assert_eq!(refused.url(), None);
    }
}
