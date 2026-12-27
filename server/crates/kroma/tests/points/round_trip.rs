use axum::routing::post;
use kroma::point::{Envelope, MethodInfo, Peers, Unanswered, unserved};
use kroma::points::{
    EmbedAsk, EmbedderMeta, NetworkOffer, TrailerFetch, TrailerFetched, TrailerSlice, embedder,
    network, trailer,
};
use kroma::testing::{Fake, StubHost, blocking, ctx};
use kroma::{Error, Router};

use crate::support;

#[tokio::test]
async fn a_peer_reads_what_the_provider_built_from_the_same_contract_answers() {
    let host = support::embedder().await;

    let (vector, meta) = blocking(move || {
        let peer = embedder::Peer::one(&host).unwrap();
        (peer.embed(&EmbedAsk { text: "abc".into() }), peer.meta())
    })
    .await;

    assert_eq!(vector, Ok(vec![1.0; 3]));
    assert_eq!(
        meta,
        Ok(EmbedderMeta {
            dim: 3,
            relevance_floor: Some(0.5)
        })
    );
}

#[tokio::test]
async fn a_peer_is_found_from_a_handler_context_too() {
    let host = ctx(support::embedder().await);

    let module =
        blocking(move || embedder::Peer::one(&host).map(|peer| peer.module().to_owned())).await;

    assert_eq!(module, Ok("test.embedder".to_owned()));
}

#[tokio::test]
async fn a_bare_failure_reads_as_a_refusal_in_the_providers_words() {
    let host = support::embedder().await;

    let refused = blocking(move || embedder::Peer::one(&host)?.embed(&EmbedAsk::default())).await;

    assert_eq!(
        refused,
        Err(Unanswered::Refused("400 Bad Request embed.empty".into()))
    );
}

#[tokio::test]
async fn a_result_envelope_refusal_reads_as_a_refusal() {
    let fake = Fake::<trailer::Point>::new()
        .answers::<trailer::method::Fetch>(|_| Err(Error::bad_request("trailer.none")));
    let host = fake.serve(StubHost::new()).await;

    let refused =
        blocking(move || trailer::Peer::one(&host)?.fetch(&TrailerFetch::default())).await;

    assert_eq!(
        refused,
        Err(Unanswered::Refused("400 Bad Request trailer.none".into()))
    );
}

#[tokio::test]
async fn an_answer_that_is_not_the_contracts_reads_as_unreadable() {
    let garbled = |path| Router::new().route(path, post(|| async { "no JSON" }));
    let trailers = support::answering("trailer", garbled("/_port/trailer/fetch")).await;
    let embedder = support::answering("embedder", garbled("/_port/embedder/meta")).await;

    let (fetched, meta) = blocking(move || {
        let fetched = trailer::Peer::one(&trailers).unwrap();
        let meta = embedder::Peer::one(&embedder).unwrap();
        (fetched.fetch(&TrailerFetch::default()), meta.meta())
    })
    .await;

    assert!(matches!(fetched, Err(Unanswered::Unreadable(_))));
    assert!(matches!(meta, Err(Unanswered::Unreadable(_))));
}

#[tokio::test]
async fn a_provider_nobody_listens_for_reads_as_unreachable() {
    let host = StubHost::new().with_point("embedder", None, "http://127.0.0.1:1", "token");

    let meta = blocking(move || embedder::Peer::one(&host).unwrap().meta()).await;

    assert!(matches!(meta, Err(Unanswered::Unreachable(_))));
}

#[tokio::test]
async fn an_optional_method_the_provider_turns_down_reads_as_unserved() {
    let host = Fake::<trailer::Point>::default()
        .answers::<trailer::method::Forget>(|_| Err(unserved()))
        .serve(StubHost::new())
        .await;

    let forgot = blocking(move || {
        let peer = trailer::Peer::one(&host).unwrap();
        peer.forget(&Default::default())
    })
    .await;

    assert_eq!(forgot, Err(Unanswered::Unserved { method: "forget" }));
}

#[tokio::test]
async fn a_method_the_provider_does_not_serve_reads_as_unserved() {
    let fake = Fake::<trailer::Point>::new().answers::<trailer::method::Fetch>(|_| {
        Ok(TrailerFetched {
            bytes: 9,
            ..TrailerFetched::default()
        })
    });
    let host = fake.serve(StubHost::new()).await;

    let (fetched, forgot) = blocking(move || {
        let peer = trailer::Peer::one(&host).unwrap();
        (
            peer.fetch(&TrailerFetch::default()),
            peer.forget(&Default::default()),
        )
    })
    .await;

    assert_eq!(fetched.map(|f| f.bytes), Ok(9));
    assert_eq!(forgot, Err(Unanswered::Unserved { method: "forget" }));
}

#[tokio::test]
async fn bytes_cross_as_bytes_a_missing_slice_as_a_404_and_a_failure_as_a_refusal() {
    let fake = Fake::<trailer::Point>::new().answers::<trailer::method::Read>(
        |ask: TrailerSlice| match ask.video.as_str() {
            "known" => Ok(vec![0, 159, 255]),
            "torn" => Err(Error::bad_request("trailer.torn")),
            _ => Err(Error::not_found("trailer.missing")),
        },
    );
    let host = fake.serve(StubHost::new()).await;

    let (read, missing, torn) = blocking(move || {
        let peer = trailer::Peer::one(&host).unwrap();
        let ask = |video: &str| TrailerSlice {
            video: video.into(),
            ..TrailerSlice::default()
        };
        (
            peer.read(&ask("known")),
            peer.read(&ask("other")),
            peer.read(&ask("torn")),
        )
    })
    .await;

    assert_eq!(read, Ok(vec![0, 159, 255]));
    assert_eq!(missing, Err(Unanswered::Unserved { method: "read" }));
    assert_eq!(
        torn,
        Err(Unanswered::Refused("400 Bad Request trailer.torn".into()))
    );
}

#[tokio::test]
async fn nothing_answering_a_point_reads_as_absent() {
    let host = StubHost::new();

    let absent = embedder::Peer::one(&host).map(|peer| peer.module().to_owned());

    assert_eq!(absent, Err(Unanswered::Absent { point: "embedder" }));
}

async fn offering(host: StubHost, id: &str, network: &'static str) -> StubHost {
    let offer = NetworkOffer {
        name: network.into(),
        ..NetworkOffer::default()
    };
    let fake = Fake::<network::Point>::new().named(id);
    let fake = fake.answers::<network::method::List>(move |_| Ok(vec![offer.clone()]));
    fake.serve(host).await
}

#[tokio::test]
async fn every_contribution_to_a_point_answered_by_every_module_is_a_peer() {
    let host = offering(offering(StubHost::new(), "a", "wg").await, "b", "tor").await;

    let lists = blocking(move || {
        network::Peer::all(&host)
            .iter()
            .map(network::Peer::list)
            .collect::<Vec<_>>()
    })
    .await;

    let names: Vec<String> = lists
        .into_iter()
        .flat_map(Result::unwrap)
        .map(|offer| offer.name)
        .collect();
    assert_eq!(names, ["wg", "tor"]);
}

#[tokio::test]
async fn a_contribution_is_found_by_the_name_it_gave_or_by_its_module() {
    let host = offering(offering(StubHost::new(), "a", "wg").await, "b", "tor").await;
    let host: &dyn kroma_module_host::HostCtx = &host;

    let named = Peers::<network::Point>::named(host, "b").unwrap().clone();
    let first = network::Peer::module(host, "test.network").unwrap();

    assert_eq!((named.instance(), first.instance()), (Some("b"), Some("a")));
    assert_eq!(
        format!("{named:?}"),
        r#"Peer { module: "test.network", instance: Some("b"), .. }"#
    );
}

#[test]
fn a_method_is_told_with_its_envelope_and_whether_it_may_be_left_out() {
    let read = MethodInfo::of::<trailer::method::Read>();

    let told = (read.name, read.envelope, read.optional);

    assert_eq!(told, ("read", Envelope::Bytes, false));
}
