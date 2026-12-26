use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use kroma_http::egress::Decision;
use kroma_module_host::{NetworkOffer, NetworkSeal};

use super::Network;
use crate::point::Point;

pub const NO_NETWORK: &str = "no network is running, and this call may not go direct";

const OFFERS_TTL: Duration = Duration::from_secs(5);

/// The enabled modules that say they answer the `network` point, whether or not
/// they are answering right now.
pub type NetworkProviders = Arc<dyn Fn() -> Vec<String> + Send + Sync>;

/// What the `network` point answered: what is on offer, and whether an enabled
/// provider said nothing, which must never read as "no network".
#[derive(Debug, Clone, Default)]
pub(super) struct Offers {
    offers: Vec<NetworkOffer>,
    a_provider_is_silent: bool,
}

/// The last answer of the `network` point, served while a newer one is asked for.
#[derive(Default)]
pub(super) struct OfferCache {
    kept: Mutex<Option<(Instant, Offers)>>,
    asking: AtomicBool,
}

impl OfferCache {
    fn kept(&self) -> Option<(Instant, Offers)> {
        self.kept.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }

    fn keep(&self, offers: Offers) {
        *self.kept.lock().unwrap_or_else(PoisonError::into_inner) = Some((Instant::now(), offers));
    }

    #[cfg(test)]
    pub(super) fn age(&self) {
        let mut kept = self.kept.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some((at, _)) = kept.as_mut() {
            *at = Instant::now().checked_sub(OFFERS_TTL).unwrap_or(*at);
        }
    }
}

struct Asking(Arc<OfferCache>);

impl Drop for Asking {
    fn drop(&mut self) {
        self.0.asking.store(false, Ordering::Release);
    }
}

impl Network {
    pub(super) fn through(&self, name: &str) -> Decision {
        let offers = self.current_offers();
        match offers.offers.iter().find(|offer| offer.name == name) {
            Some(offer) if offer.health.up => Decision::Proxy(offer.endpoint.url()),
            _ => Decision::Block(network_down(name)),
        }
    }

    // A call that may not go direct takes the first network that is up.
    pub(super) fn sealed_route(&self) -> Decision {
        let offers = self.current_offers();
        offers
            .offers
            .iter()
            .find(|offer| offer.health.up)
            .map_or_else(
                || Decision::Block(NO_NETWORK.to_string()),
                |offer| Decision::Proxy(offer.endpoint.url()),
            )
    }

    /// Whether a module that must never go direct can leave right now. Nothing on
    /// offer reads as no network only when every enabled provider answered.
    pub fn seal(&self) -> NetworkSeal {
        let offers = self.current_offers();
        if offers.offers.iter().any(|offer| offer.health.up) {
            NetworkSeal::Up
        } else if !offers.offers.is_empty() || offers.a_provider_is_silent {
            NetworkSeal::Down
        } else {
            NetworkSeal::None
        }
    }

    /// Every network on offer, for the admin. The credentials stay out of it.
    pub fn networks(&self) -> Vec<NetworkOffer> {
        self.current_offers().offers
    }

    fn current_offers(&self) -> Offers {
        match self.offers.kept() {
            Some((at, offers)) if at.elapsed() < OFFERS_TTL => offers,
            Some((_, offers)) => {
                self.ask_in_background();
                offers
            }
            None => {
                let offers = ask_for_offers(&self.networks, &self.providers);
                self.offers.keep(offers.clone());
                offers
            }
        }
    }

    fn ask_in_background(&self) {
        if self.offers.asking.swap(true, Ordering::AcqRel) {
            return;
        }
        let asking = Asking(Arc::clone(&self.offers));
        let (networks, providers) = (self.networks.clone(), Arc::clone(&self.providers));
        let spawned = thread::Builder::new()
            .name("kroma-network-offers".into())
            .spawn(move || asking.0.keep(ask_for_offers(&networks, &providers)));
        if let Err(error) = spawned {
            tracing::warn!(%error, "could not ask the network providers again");
        }
    }
}

fn ask_for_offers(networks: &Point, providers: &NetworkProviders) -> Offers {
    let answers = networks.answers::<_, Vec<NetworkOffer>>("list", &serde_json::json!({}));
    let mut offers: Vec<NetworkOffer> = Vec::new();
    let mut answered = Vec::new();
    for (module, answer) in answers {
        let Some(list) = answer else {
            tracing::warn!(module = %module, "a network provider did not answer");
            continue;
        };
        answered.push(module.clone());
        for offer in list {
            if offers.iter().any(|kept| kept.name == offer.name) {
                tracing::warn!(module = %module, network = %offer.name, "a network name is taken");
                continue;
            }
            offers.push(offer);
        }
    }
    let a_provider_is_silent = providers()
        .iter()
        .any(|provider| !answered.contains(provider));
    Offers {
        offers,
        a_provider_is_silent,
    }
}

fn network_down(name: &str) -> String {
    format!("the network {name} is not running")
}
