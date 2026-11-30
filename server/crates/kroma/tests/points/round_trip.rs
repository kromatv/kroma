use kroma::Error;
use kroma::point::Unanswered;
use kroma::points::{
    EmbedAsk, EmbedderMeta, NetworkOffer, TrailerFetch, TrailerFetched, TrailerSlice, embedder,
    network, trailer,
};
use kroma::testing::{Fake, StubHost, blocking, ctx};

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
async fn bytes_cross_as_bytes_and_a_missing_slice_as_a_404() {
    let fake = Fake::<trailer::Point>::new().answers::<trailer::method::Read>(
        |ask: TrailerSlice| match ask.video.as_str() {
            "known" => Ok(vec![0, 159, 255]),
            _ => Err(Error::not_found("trailer.missing")),
        },
    );
    let host = fake.serve(StubHost::new()).await;

    let (read, missing) = blocking(move || {
        let peer = trailer::Peer::one(&host).unwrap();
        let ask = |video: &str| TrailerSlice {
            video: video.into(),
            ..TrailerSlice::default()
        };
        (peer.read(&ask("known")), peer.read(&ask("other")))
    })
    .await;

    assert_eq!(read, Ok(vec![0, 159, 255]));
    assert_eq!(missing, Err(Unanswered::Unserved { method: "read" }));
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
