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
        let is_led = now.standing == Standing::Open;
        let host = tend(&state, &mut keepers.host, (now.host, is_led)).await;
        state.relay.signed(host);
        let attached = now.domain.as_ref().map(|domain| domain.0.clone());
        let domain = tend(&state, &mut keepers.domain, (now.domain, is_led)).await;
        state.relay.attached(attached.map(|name| Domain::new(&name, domain)));
        if let Ok(Err(_)) = timeout(LOOK_EVERY, reached.changed()).await {
            return;
        }
    }
}

async fn tend(
    state: &SharedState,
    keeper: &mut Keeper<HostName>,
    (name, is_led): (Option<HostName>, bool),
) -> Signed {
    let certificate = if is_led {
        keeper.tend(name, now_ms()).await
    } else {
        keeper.recall(name, now_ms())
    };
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
    use std::sync::Arc;

    use kroma_tls::{Authority, Shown};

    use super::*;
    use crate::api::test_support::test_app;

    const NOBODY_THERE: &str = "http://127.0.0.1:1/directory";

    #[tokio::test]
    async fn no_certificate_is_asked_for_until_a_relay_leads_here() {
        kroma_tls::install_crypto_provider();
        let t = test_app();
        let folder = kroma_testing::temp_dir("relay-certificate");
        let authority = Authority::new(NOBODY_THERE.into(), folder.path().join("account.json"));
        let shown = Arc::new(Shown::nothing_yet());
        let mut keeper = Keeper::new(folder.path().to_path_buf(), authority, shown);
        let name = || Some(HostName("abc.kroma.test".into()));

        let before = tend(&t.state, &mut keeper, (name(), false)).await;
        let after = tend(&t.state, &mut keeper, (name(), true)).await;

        assert_eq!(before, Signed::NotYet);
        assert!(matches!(after, Signed::No(_)));
    }
}
