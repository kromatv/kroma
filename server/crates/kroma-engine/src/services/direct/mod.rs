//! A route straight to this server across the household's own network, for a
//! client that otherwise reaches it the long way round (a tunnel, a CDN). See
//! `docs/direct-connection.md`.

mod challenge;
mod neighbourhood;
mod origins;
mod public_ip;
mod public_route;
mod reach;
mod routes;

use std::net::{IpAddr, Ipv4Addr};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, PoisonError, RwLock};

pub use challenge::Challenge;
pub use origins::{PublicOrigins, origin_of};
pub use public_route::{ADDRESS_KEY, PublicRoute, internet_address};
pub use reach::{is_private_client, shares_a_prefix};

use challenge::Challenges;
use neighbourhood::Neighbourhood;
use reach::same_network;
use routes::{global_v6, lan_addresses, local_addresses};

use crate::services::pairing::handoff::Household;
use crate::services::pairing::throttle::Throttle;
use crate::services::settings::Settings;

/// The admin switch, on by default. Off, no route inside the house is offered
/// and the public address is never asked for.
pub const ENABLED_KEY: &str = "directConnections";

/// The admin switch of the way in from the internet, off by default. It is the
/// remote access module's page that turns it on, and the module that has the
/// router forward the port.
pub const FROM_OUTSIDE_KEY: &str = "remoteDirect";

/// Why the core asks an echo service for its public address.
pub const PURPOSE: &str = "address";

const PROOFS_PER_MINUTE: u32 = 30;

// Each route costs every client a probe, and the client refuses an offer of
// more than 32.
const MAX_ROUTES: usize = 16;

static NEIGHBOURHOOD: Neighbourhood = Neighbourhood::new();

/// Whether `client` is inside a /64 this machine holds a global IPv6 address
/// in, which places it in the same house as the server.
pub fn is_neighbour(client: IpAddr) -> bool {
    match client.to_canonical() {
        IpAddr::V6(v6) => NEIGHBOURHOOD.holds(v6, kroma_primitives::now_ms(), || {
            global_v6(&local_addresses())
        }),
        IpAddr::V4(_) => false,
    }
}

/// What a signed-in client is offered: where to try, whether the server places
/// it in the same house, and the challenge a route has to answer.
#[derive(Debug, Clone)]
pub struct Offer {
    pub routes: Vec<String>,
    pub same_network: bool,
    pub challenge: Challenge,
}

/// Where this server listens and who is asking, as the handler resolved it.
#[derive(Debug, Clone, Copy)]
pub struct Asker {
    pub bind: IpAddr,
    pub port: u16,
    pub client: IpAddr,
}

/// The direct-route state one server holds: open challenges, the public address
/// it last learned, the origins it was seen served at, and a ceiling on proofs.
pub struct Direct {
    challenges: Challenges,
    public_ip: public_ip::PublicIp,
    origins: Arc<PublicOrigins>,
    proofs: Throttle,
    public_route: RwLock<PublicRoute>,
    door: AtomicBool,
}

impl Direct {
    pub fn new(public_ip_url: Option<String>) -> Self {
        Self {
            challenges: Challenges::default(),
            public_ip: public_ip::PublicIp::new(public_ip_url),
            origins: Arc::default(),
            proofs: Throttle::new(PROOFS_PER_MINUTE, 60),
            public_route: RwLock::default(),
            door: AtomicBool::default(),
        }
    }

    pub fn origins(&self) -> Arc<PublicOrigins> {
        Arc::clone(&self.origins)
    }

    pub fn public_route(&self) -> PublicRoute {
        self.public_route
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    pub fn set_public_route(&self, route: PublicRoute) {
        *self
            .public_route
            .write()
            .unwrap_or_else(PoisonError::into_inner) = route;
    }

    /// Whether this server listens for HTTPS because the way in from the internet
    /// needs it, on a server whose own HTTPS is off.
    pub fn has_door(&self) -> bool {
        self.door.load(Ordering::Relaxed)
    }

    pub fn set_door(&self, is_open: bool) {
        self.door.store(is_open, Ordering::Relaxed);
    }

    pub async fn offer(&self, settings: &Settings, asker: Asker) -> Offer {
        let now = kroma_primitives::now_ms();
        let challenge = self.challenges.issue(now);
        if !settings.get_bool(ENABLED_KEY) {
            return Offer {
                routes: self.public_route().url().into_iter().collect(),
                same_network: is_private_client(asker.client),
                challenge,
            };
        }
        let addresses = local_addresses();
        let primary = kroma_http::address::primary_address();
        let routes = lan_addresses(&addresses, primary, asker.bind)
            .into_iter()
            .take(MAX_ROUTES)
            .map(|ip| format!("http://{ip}:{}", asker.port))
            .chain(self.public_route().url())
            .collect();
        let public_v4 = match asker.client.to_canonical() {
            IpAddr::V4(v4) if kroma_http::address::is_public(IpAddr::V4(v4)) => {
                self.public_ip.known(now).await
            }
            _ => None,
        };
        Offer {
            routes,
            same_network: same_network(asker.client, public_v4, &global_v6(&addresses)),
            challenge,
        }
    }

    /// What this server knows of the house it sits in, read without waiting:
    /// the public IPv4 the echo last gave, and the private IPv4 and global
    /// IPv6 addresses this machine holds. Empty while the admin switch is off.
    pub fn household(&self, settings: &Settings) -> Household {
        if !settings.get_bool(ENABLED_KEY) {
            return Household::default();
        }
        Household {
            public_v4: self.public_ip.learned(),
            own_v4: lan_addresses(&local_addresses(), None, Ipv4Addr::UNSPECIFIED.into()),
            own_v6: NEIGHBOURHOOD.addresses(kroma_primitives::now_ms(), || {
                global_v6(&local_addresses())
            }),
        }
    }

    /// Ask the echo for this house's public address unless a fresh answer is
    /// held, so [`Direct::household`] has it next time. Never asked while the
    /// admin switch is off.
    pub async fn learn_public_address(&self, settings: &Settings) {
        if settings.get_bool(ENABLED_KEY) {
            self.public_ip.get(kroma_primitives::now_ms()).await;
        }
    }

    /// Count one proof from `client` and say whether it is under the ceiling.
    pub fn admit_proof(&self, client: &str) -> bool {
        self.proofs.admit(client)
    }

    /// The answer to a challenge, once. The caller has already established that
    /// the request crossed this machine's own network.
    pub fn redeem(&self, nonce: &str) -> Option<String> {
        self.challenges.redeem(nonce, kroma_primitives::now_ms())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{serve_bytes, test_state};

    #[tokio::test]
    async fn the_public_address_is_never_asked_for_while_the_switch_is_off() {
        let state = test_state();
        let (echo, asked) = serve_bytes(|_| (200, b"203.0.113.7".to_vec()));
        let direct = Direct::new(Some(echo));
        let off = [(ENABLED_KEY.to_string(), false.into())];
        state.settings.set_patch(&state.db, off.into());

        direct.learn_public_address(&state.settings).await;

        assert!(asked.lock().unwrap().is_empty());
    }
}
