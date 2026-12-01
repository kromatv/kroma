use std::sync::Arc;

use kroma::point::Unanswered;
use kroma::testing::{StubHost, blocking, conformance, serve};
use kroma::{Host, Module};

use crate::torrents::{ClientCall, Ref, RefCall, RefsCall, client};
use crate::{SabnzbdModule, USENET};

fn points() -> kroma::axum::Router {
    let host: Host = Arc::new(StubHost::new());
    SabnzbdModule.points().with_state(host)
}

async fn answering() -> StubHost {
    let host: Host = Arc::new(StubHost::new());
    let resolve = serve(SabnzbdModule.points(), host).await;
    let (base, token) = resolve().expect("served routes resolve");
    StubHost::new().with_point(client::POINT, Some("sabnzbd"), &base, &token)
}

fn reference(client_ref: &str) -> RefCall {
    RefCall {
        args: Ref {
            client_ref: client_ref.to_owned(),
        },
        ..RefCall::default()
    }
}

#[kroma::test]
async fn the_module_answers_the_torrents_client_contract() {
    let app = points();

    let report = conformance::<client::Point>(app).await;

    report.assert();
}

#[kroma::test]
async fn a_peer_built_from_the_contract_reads_what_the_module_answers() {
    let host = answering().await;

    let (caps, status, statuses) = blocking(move || {
        let peer = client::Peer::named(&host, "sabnzbd").unwrap();
        (
            peer.caps(&ClientCall::default()),
            peer.status(&reference("SABnzbd_nzo_1")),
            peer.statuses(&RefsCall::default()),
        )
    })
    .await;

    assert_eq!(caps.map(|caps| caps.protocols), Ok(vec![USENET.to_owned()]));
    assert!(matches!(status, Err(Unanswered::Refused(_))), "{status:?}");
    assert_eq!(statuses, Err(Unanswered::Unserved { method: "statuses" }));
}
