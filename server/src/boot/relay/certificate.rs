use std::sync::Arc;
use std::time::Duration;

use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::Signed;
use kroma_engine::state::SharedState;
use kroma_tls::{HostName, Keeper, Shown, Standing as Certificate};
use kroma_tunnel::Standing;
use tokio::sync::watch;
use tokio::time::timeout;
use tracing::warn;

use super::names::Names;
use super::Reached;
use crate::boot::public_certificate::authority;

const FOLDER: &str = "relay";
const LOOK_EVERY: Duration = Duration::from_secs(30);

/// Keeps a certificate for the name this server is reached by. The authority
/// checks the name through the relay, so none is asked for while no relay
/// leads here.
pub(super) async fn keep(
    state: SharedState,
    shown: Arc<Shown>,
    mut reached: watch::Receiver<Reached>,
) {
    let folder = state.config.tls_dir().join(FOLDER);
    if let Err(why) = tokio::fs::create_dir_all(&folder).await {
        warn!("no folder for the certificate of the relay's name: {why}");
    }
    let authority = authority(&state, &folder).told_by(Names(state.clone()));
    let mut keeper = Keeper::new(folder, authority, shown);
    loop {
        let now = reached.borrow_and_update().clone();
        let certificate = tend(&mut keeper, now).await;
        if let Certificate::Signed { subject, .. } = &certificate {
            state.direct.origins().learn(&subject.0);
        }
        state.relay.signed(signed(certificate));
        if let Ok(Err(_)) = timeout(LOOK_EVERY, reached.changed()).await {
            return;
        }
    }
}

async fn tend(keeper: &mut Keeper<HostName>, reached: Reached) -> Certificate<HostName> {
    let Reached { host, standing } = reached;
    if standing == Standing::Open {
        keeper.tend(host, now_ms()).await
    } else {
        keeper.recall(host, now_ms())
    }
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
    use kroma_tls::Authority;

    use super::*;

    const NOBODY_THERE: &str = "http://127.0.0.1:1/directory";

    #[tokio::test]
    async fn no_certificate_is_asked_for_until_a_relay_leads_here() {
        kroma_tls::install_crypto_provider();
        let folder = kroma_testing::temp_dir("relay-certificate");
        let authority = Authority::new(NOBODY_THERE.into(), folder.path().join("account.json"));
        let shown = Arc::new(Shown::nothing_yet());
        let mut keeper = Keeper::new(folder.path().to_path_buf(), authority, shown);
        let reached = |standing| Reached {
            host: Some(HostName("abc.kroma.test".into())),
            standing,
        };

        let before = tend(&mut keeper, reached(Standing::Dialling)).await;
        let after = tend(&mut keeper, reached(Standing::Open)).await;

        assert_eq!(signed(before), Signed::NotYet);
        assert!(matches!(signed(after), Signed::No(_)));
    }
}
