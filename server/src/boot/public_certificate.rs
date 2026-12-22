//! The certificate an authority signs for the address the router forwards to
//! this server, looked after for as long as the HTTPS listener runs.

use std::net::IpAddr;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use kroma_engine::services::direct::{PublicRoute, internet_address};
use kroma_engine::state::SharedState;
use kroma_tls::{Authority, Keeper, LETS_ENCRYPT, Shown, Standing};

const LOOK_EVERY: Duration = Duration::from_secs(30);

pub fn keep(state: SharedState, shown: Arc<Shown>) {
    let folder = state.config.tls_dir();
    let mut keeper = Keeper::new(folder.clone(), authority(&state, &folder), shown);
    tokio::spawn(async move {
        loop {
            tend(&state, &mut keeper).await;
            tokio::time::sleep(LOOK_EVERY).await;
        }
    });
}

/// The certificate authority this server asks, with its account there kept in
/// `folder`.
pub fn authority(state: &SharedState, folder: &Path) -> Authority {
    let directory = state.config.acme_directory.as_deref();
    Authority::new(
        directory.unwrap_or(LETS_ENCRYPT).to_string(),
        folder.join("account.json"),
    )
}

async fn tend(state: &SharedState, keeper: &mut Keeper<IpAddr>) {
    let ip = internet_address(&state.settings);
    if ip.is_some() && state.direct.public_route() == PublicRoute::Closed {
        state.direct.set_public_route(PublicRoute::Asking);
    }
    let standing = keeper.tend(ip, kroma_engine::services::jobs::now_ms()).await;
    state.direct.set_public_route(route(standing));
}

fn route(standing: Standing<IpAddr>) -> PublicRoute {
    match standing {
        Standing::Idle => PublicRoute::Closed,
        Standing::Signed { subject: ip, until_ms } => PublicRoute::Open { ip, until_ms },
        Standing::Failed { why, retry_ms } => PublicRoute::Refused { why, retry_ms },
    }
}

#[cfg(test)]
mod tests {
    use kroma_engine::services::direct::ADDRESS_KEY;
    use serde_json::json;

    use super::*;
    use crate::api::test_support::{TestApp, store_settings, test_app};

    const NOBODY_THERE: &str = "http://127.0.0.1:1/directory";

    fn reached_at(t: &TestApp, address: &str) {
        store_settings(t, &[(ADDRESS_KEY, json!(address))]);
    }

    fn keeper(t: &TestApp) -> Keeper<IpAddr> {
        let folder = t.state.config.tls_dir();
        kroma_tls::install_crypto_provider();
        let own = kroma_tls::ensure_self_signed(&folder, &[]).unwrap();
        let read = |path| std::fs::read(path).unwrap();
        let shown = Shown::new(&read(own.cert_pem), &read(own.key_pem)).unwrap();
        let authority = Authority::new(NOBODY_THERE.into(), folder.join("account.json"));
        Keeper::new(folder, authority, Arc::new(shown))
    }

    #[tokio::test]
    async fn no_certificate_is_asked_for_until_the_router_forwards_the_port() {
        let t = test_app();

        tend(&t.state, &mut keeper(&t)).await;

        assert_eq!(t.state.direct.public_route(), PublicRoute::Closed);
    }

    #[tokio::test]
    async fn an_authority_out_of_reach_is_told_and_closing_the_port_forgets_it() {
        let t = test_app();
        let mut keeper = keeper(&t);
        reached_at(&t, "81.2.69.160:443");

        tend(&t.state, &mut keeper).await;
        let asked = t.state.direct.public_route();
        reached_at(&t, "");
        tend(&t.state, &mut keeper).await;

        let PublicRoute::Refused { why, .. } = asked else {
            panic!("{asked:?} is no refusal");
        };
        assert!(why.contains("the certificate authority"), "{why}");
        assert_eq!(t.state.direct.public_route(), PublicRoute::Closed);
    }

    #[test]
    fn a_signed_address_is_an_open_route_for_as_long_as_its_certificate() {
        let ip = "81.2.69.160".parse().unwrap();

        assert_eq!(
            route(Standing::Signed { subject: ip, until_ms: 12 }),
            PublicRoute::Open { ip, until_ms: 12 }
        );
    }
}
