use kroma::host::testing::StubHost;
use kroma::testing::{Fake as FakePoint, blocking};

use super::QueueNow;
use crate::downloads::DownloadManager;
use crate::downloads::fake_engine::{Fake, holding, on_client, torrent};
use crate::downloads::test_support::{host_over, restarted};
use crate::points::indexer::db as indexers;
use crate::{EngineState, db};

async fn with_indexer(host: StubHost, id: &str, name: &str) -> StubHost {
    let listed = serde_json::json!([
        { "id": id, "name": name, "kind": "torznab", "priority": 30, "enabled": true }
    ]);
    let listed: Vec<crate::points::indexer::IndexerRef> = serde_json::from_value(listed).unwrap();
    FakePoint::<indexers::Point>::new()
        .answers::<indexers::method::List>(move |_| Ok(listed.clone()))
        .serve(host)
        .await
}

async fn with_a_silent_indexer(host: StubHost) -> StubHost {
    FakePoint::<indexers::Point>::new()
        .answers::<indexers::method::List>(|_| Err(kroma::Error::bad_request("busy")))
        .serve(host)
        .await
}

fn kept(manager: &DownloadManager) -> QueueNow {
    db::queue_now(manager.store()).unwrap()
}

#[tokio::test]
async fn one_pass_of_the_monitor_keeps_what_another_instance_shows() {
    let fake = Fake::holding(vec![torrent("aaa", 0.2, "downloading")]);
    let rows = [on_client("d1", "downloading", "aaa")];
    let host = holding("now-pass", &rows, &fake).await;

    let now = blocking(move || {
        restarted(&host).poll_once(&host, false, false);
        kept(&restarted(&host))
    })
    .await;

    assert_eq!(now.live["d1"].down_bps, 100);
    assert_eq!(now.history.len(), 1);
    assert_eq!(now.history[0].down_bps, 100);
}

#[tokio::test]
async fn the_pass_that_checks_the_tunnel_names_the_indexers_too() {
    let host = with_indexer(host_over("now-named", &[]), "a", "Indexer A").await;

    let (before, after) = blocking(move || {
        let manager = restarted(&host);
        manager.poll_once(&host, false, false);
        let before = kept(&manager).indexers;
        manager.poll_once(&host, true, false);
        (before, kept(&manager).indexers)
    })
    .await;

    assert!(before.is_empty());
    assert_eq!(after["a"], "Indexer A");
}

#[test]
fn a_queue_that_did_not_change_is_not_written_again() {
    let host = host_over("now-same", &[]);
    let manager = restarted(&host);
    manager.keep_now();
    db::keep_queue_now(
        manager.store(),
        &QueueNow {
            starting_since: Some(7),
            ..QueueNow::default()
        },
    )
    .unwrap();

    manager.keep_now();
    let left_alone = kept(&manager);
    *manager.shown.starting_since.lock().unwrap() = Some(9);
    manager.keep_now();
    let written = kept(&manager);

    assert_eq!(left_alone.starting_since, Some(7));
    assert_eq!(written.starting_since, Some(9));
}

#[tokio::test]
async fn an_indexer_module_that_does_not_answer_leaves_the_names_it_gave() {
    let host = host_over("now-names", &[]);
    let manager = restarted(&host);
    let answering = with_indexer(host.clone(), "a", "Indexer A").await;
    let silent = with_a_silent_indexer(host_over("now-names-silent", &[])).await;
    let absent = host_over("now-names-absent", &[]);

    let (named, still_named, unnamed) = blocking(move || {
        let names = |host: &StubHost| {
            manager.name_the_indexers(host);
            manager.now().indexers
        };
        (names(&answering), names(&silent), names(&absent))
    })
    .await;

    assert_eq!(named["a"], "Indexer A");
    assert_eq!(still_named, named);
    assert!(unnamed.is_empty());
}

#[test]
fn an_engine_switched_off_is_stopped_whatever_it_was_doing() {
    let ready = QueueNow {
        engine_ready: true,
        ..QueueNow::default()
    };

    assert_eq!(ready.embedded_state(false), EngineState::Stopped);
    assert_eq!(ready.embedded_state(true), EngineState::Ready);
    assert_eq!(
        QueueNow::default().embedded_state(true),
        EngineState::Starting
    );
}

#[test]
fn how_long_the_engine_has_been_starting_is_counted_from_when_it_began() {
    let since = kroma::primitives::now_ms() - 5_000;
    let starting = QueueNow {
        starting_since: Some(since),
        ..QueueNow::default()
    };

    let waited = starting.starting_for().unwrap();

    assert!((5_000..60_000).contains(&waited), "{waited}");
    assert_eq!(QueueNow::default().starting_for(), None);
}
