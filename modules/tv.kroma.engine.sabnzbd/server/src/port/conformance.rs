use kroma::point::Unanswered;
use kroma::testing::{StubHost, blocking, conformance, serve};
use kroma::{Ctx, Result};

use super::routes;
use crate::USENET;

mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

use torrents::{AddCall, Caps, ClientCall, RefCall, RemoveCall, State, Status, client};

struct Recorded;

impl client::Provider for Recorded {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        Ok(Caps {
            protocols: vec![USENET.to_owned()],
            batch_status: true,
            ..Caps::default()
        })
    }

    async fn test(&self, _ctx: Ctx, ask: ClientCall) -> Result<String> {
        Ok(ask.client.url)
    }

    async fn add(&self, _ctx: Ctx, ask: AddCall) -> Result<String> {
        Ok(ask.args.name)
    }

    async fn status(&self, _ctx: Ctx, ask: RefCall) -> Result<Option<Status>> {
        let client_ref = ask.args.client_ref;
        Ok(Some(Status {
            client_ref,
            state: State::Downloading,
            ..Status::default()
        }))
    }

    async fn pause(&self, _ctx: Ctx, _ask: RefCall) -> Result<()> {
        Ok(())
    }

    async fn resume(&self, _ctx: Ctx, _ask: RefCall) -> Result<()> {
        Ok(())
    }

    async fn reannounce(&self, _ctx: Ctx, _ask: RefCall) -> Result<()> {
        Ok(())
    }

    async fn remove(&self, _ctx: Ctx, _ask: RemoveCall) -> Result<()> {
        Err(kroma::Error::bad_request("remove.refused"))
    }
}

async fn answering<S: Clone + Send + Sync + 'static>(
    routes: axum::Router<S>,
    state: S,
) -> StubHost {
    let resolve = serve(routes, state).await;
    let (base, token) = resolve().expect("served routes resolve");
    StubHost::new().with_point(client::POINT, Some("sabnzbd"), &base, &token)
}

fn reference(client_ref: &str) -> RefCall {
    RefCall {
        args: torrents::Ref {
            client_ref: client_ref.to_owned(),
        },
        ..RefCall::default()
    }
}

#[tokio::test]
async fn the_hand_written_routes_answer_the_torrents_client_contract() {
    let app = routes::<()>();

    let report = conformance::<client::Point>(app).await;

    report.assert();
}

#[tokio::test]
async fn a_provider_built_from_the_contract_conforms_to_it() {
    let host: kroma::Host = std::sync::Arc::new(StubHost::new());

    let report = conformance::<client::Point>(client::provide(Recorded).with_state(host)).await;

    report.assert();
}

#[tokio::test]
async fn a_peer_built_from_the_contract_reads_the_hand_written_routes() {
    let host = answering(routes::<()>(), ()).await;

    let (caps, status) = blocking(move || {
        let peer = client::Peer::named(&host, "sabnzbd").unwrap();
        (
            peer.caps(&ClientCall::default()),
            peer.status(&reference("SABnzbd_nzo_1")),
        )
    })
    .await;

    assert_eq!(caps.map(|caps| caps.protocols), Ok(vec![USENET.to_owned()]));
    assert!(matches!(status, Err(Unanswered::Refused(_))), "{status:?}");
}

#[tokio::test]
async fn a_peer_and_a_provider_built_from_the_same_contract_agree() {
    let host: kroma::Host = std::sync::Arc::new(StubHost::new());
    let host = answering(client::provide(Recorded), host).await;

    let (caps, status, statuses, removed) = blocking(move || {
        let peer = client::Peer::named(&host, "sabnzbd").unwrap();
        let statuses = peer.statuses(&Default::default());
        (
            peer.caps(&ClientCall::default()),
            peer.status(&reference("a")),
            statuses,
            peer.remove(&Default::default()),
        )
    })
    .await;

    assert!(caps.is_ok_and(|caps| caps.batch_status));
    assert_eq!(
        status.map(|found| found.map(|s| (s.client_ref, s.state))),
        Ok(Some(("a".to_owned(), State::Downloading)))
    );
    assert_eq!(statuses, Err(Unanswered::Unserved { method: "statuses" }));
    assert_eq!(
        removed,
        Err(Unanswered::Refused(
            "400 Bad Request remove.refused".to_owned()
        ))
    );
}
