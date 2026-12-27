use std::path::Path;
use std::time::Duration;

use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::{Domain, Signed};
use kroma_engine::state::SharedState;
use kroma_tls::{ByName, HostName, Keeper, Standing as Certificate};
use kroma_tunnel::Standing;
use tokio::sync::watch;
use tokio::time::timeout;
use tracing::warn;

use super::names::Names;
use super::Reached;
use crate::boot::public_certificate::authority;

const FOLDER: &str = "relay";
const DOMAIN_FOLDER: &str = "domain";
const LOOK_EVERY: Duration = Duration::from_secs(30);

struct Keepers {
    host: Keeper<HostName>,
    domain: Keeper<HostName>,
}

impl Keepers {
    /// Keeps both certificates under `folder`. They are asked from one account,
    /// the only one that may have either of them.
    fn new(state: &SharedState, folder: &Path, shown: ByName) -> Self {
        let account = || authority(state, folder).told_by(Names(state.clone()));
        Self {
            host: Keeper::new(folder.to_path_buf(), account(), shown.host),
            domain: Keeper::new(folder.join(DOMAIN_FOLDER), account(), shown.domain),
        }
    }

    /// Shows the certificates that are there, and says so at once: a new one
    /// takes a minute.
    fn recall(&mut self, state: &SharedState, reached: &Reached) {
        let host = self.host.recall(reached.host.clone(), now_ms());
        state.relay.signed(told(state, host));
        let domain = self.domain.recall(reached.domain.clone(), now_ms());
        let signed = told(state, domain);
        let attached = reached.domain.as_ref();
        state.relay.attached(attached.map(|name| Domain::new(&name.0, signed)));
    }

    /// Asks for the certificates that are missing or old.
    async fn tend(&mut self, state: &SharedState, Reached { host, domain, .. }: Reached) {
        let host = self.host.tend(host, now_ms()).await;
        state.relay.signed(told(state, host));
        if let Some(name) = domain {
            let certificate = self.domain.tend(Some(name.clone()), now_ms()).await;
            let signed = told(state, certificate);
            state.relay.attached(Some(Domain::new(&name.0, signed)));
        }
    }
}

/// Keeps a certificate for the name this server is reached by, and one for the
/// domain its owner attached. The authority checks both through the relay, so
/// none is asked for while no relay leads here.
pub(super) async fn keep(
    state: SharedState,
    shown: ByName,
    mut reached: watch::Receiver<Reached>,
) {
    let folder = state.config.tls_dir().join(FOLDER);
    if let Err(why) = tokio::fs::create_dir_all(folder.join(DOMAIN_FOLDER)).await {
        warn!("no folder for the certificates of the relay's names: {why}");
    }
    let mut keepers = Keepers::new(&state, &folder, shown);
    loop {
        let now = reached.borrow_and_update().clone();
        keepers.recall(&state, &now);
        if now.standing == Standing::Open {
            keepers.tend(&state, now).await;
        }
        if let Ok(Err(_)) = timeout(LOOK_EVERY, reached.changed()).await {
            return;
        }
    }
}

fn told(state: &SharedState, certificate: Certificate<HostName>) -> Signed {
    if let Certificate::Signed { subject, .. } = &certificate {
        state.direct.origins().learn(&subject.0);
    }
    signed(certificate)
}

fn signed(certificate: Certificate<HostName>) -> Signed {
    match certificate {
        Certificate::Signed { .. } => Signed::Yes,
        Certificate::Failed { why, .. } if !why.is_empty() => Signed::No(why),
        _ => Signed::NotYet,
    }
}

#[cfg(test)]
mod tests {
    use kroma_engine::services::relay::RelayRoute;
    use kroma_tls::Authority;

    use super::*;
    use crate::api::test_support::{test_app, TestApp};

    const NOBODY_THERE: &str = "http://127.0.0.1:1/directory";
    const HOST: &str = "abc.kroma.test";
    const DOMAIN: &str = "films.example.ch";

    fn keepers(folder: &Path) -> Keepers {
        kroma_tls::install_crypto_provider();
        let shown = ByName::nothing_yet();
        let account = || Authority::new(NOBODY_THERE.into(), folder.join("account.json"));
        Keepers {
            host: Keeper::new(folder.to_path_buf(), account(), shown.host),
            domain: Keeper::new(folder.join(DOMAIN_FOLDER), account(), shown.domain),
        }
    }

    fn is_unsigned(t: &TestApp, is_told_why: bool) -> bool {
        let of_the_host = t.state.relay.route();
        let of_the_domain = t.state.relay.domain().expect("a domain").why;
        matches!(of_the_host, RelayRoute::Unsigned { why, .. } if why.is_some() == is_told_why)
            && of_the_domain.is_some() == is_told_why
    }

    #[tokio::test]
    async fn no_certificate_is_asked_for_before_the_names_were_told_without_one() {
        let t = test_app();
        let folder = kroma_testing::temp_dir("relay-certificate");
        let mut keepers = keepers(folder.path());
        let reached = Reached {
            host: Some(HostName(HOST.into())),
            domain: Some(HostName(DOMAIN.into())),
            standing: Standing::Open,
        };
        t.state.relay.stands(Some(HOST.into()), Standing::Open);
        t.state.relay.signed(Signed::Yes);

        keepers.recall(&t.state, &reached);
        let recalled = is_unsigned(&t, false);
        keepers.tend(&t.state, reached).await;

        assert!(recalled);
        assert!(is_unsigned(&t, true));
    }
}
