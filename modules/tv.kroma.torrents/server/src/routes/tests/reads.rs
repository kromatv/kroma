use std::collections::HashMap;

use crate::VpnStatusView;
use crate::db::test_support::download;
use crate::downloads::{LiveStat, QueueNow};

use super::*;

fn queue_with_one_download() -> TestApp {
    let app = signed_in(host(), Permission::RequestsManage);
    let row = db::DownloadRow {
        indexer_id: Some("idx".into()),
        ..download("d1", "downloading", 1)
    };
    db::insert_download(app.host().db(), &row).unwrap();
    app
}

fn seen_by_the_monitor() -> QueueNow {
    let live = LiveStat {
        down_bps: 100,
        up_bps: 7,
        peers: 3,
        peers_seen: 4,
    };
    QueueNow {
        live: HashMap::from([("d1".into(), live)]),
        vpn: Some(VpnStatusView {
            connected: true,
            exit_ip: None,
            paused: false,
        }),
        indexers: HashMap::from([("idx".into(), "Indexer A".into())]),
        ..QueueNow::default()
    }
}

#[tokio::test]
async fn the_queue_shows_what_the_monitor_kept_without_asking_it() {
    let app = queue_with_one_download();
    db::keep_queue_now(app.host().store(), &seen_by_the_monitor()).unwrap();

    let view: serde_json::Value = app.get("/downloads").await.expect(200).json();

    let row = &view["downloads"][0];
    assert_eq!(
        (&row["downBps"], &row["peersSeen"]),
        (&json!(100), &json!(4))
    );
    assert_eq!(row["indexerName"], "Indexer A");
    assert_eq!(view["stats"]["upBps"], 7);
    assert_eq!(view["vpn"]["connected"], true);
}

#[tokio::test]
async fn the_embedded_engine_is_listed_in_the_state_the_monitor_kept() {
    let app = app(Permission::SettingsManage);
    db::insert_download_client(app.host().store(), &client(EMBEDDED_CLIENT_ID, 0, true, 1))
        .unwrap();
    let since = kroma::primitives::now_ms() - 2_000;
    let starting = QueueNow {
        starting_since: Some(since),
        ..QueueNow::default()
    };

    db::keep_queue_now(app.host().store(), &starting).unwrap();
    let before: serde_json::Value = app.get("/download-clients").await.expect(200).json();
    let ready = QueueNow {
        engine_ready: true,
        ..QueueNow::default()
    };
    db::keep_queue_now(app.host().store(), &ready).unwrap();
    let after: serde_json::Value = app.get("/download-clients").await.expect(200).json();

    assert_eq!(before["clients"][0]["state"], "starting");
    assert!(before["clients"][0]["startingForMs"].as_i64().unwrap() >= 2_000);
    assert_eq!(after["clients"][0]["state"], "ready");
    assert_eq!(after["clients"][0]["startingForMs"], json!(null));
}

#[tokio::test]
async fn every_route_another_instance_may_answer_is_one_this_module_serves() {
    let asked = HashMap::from([
        ("/downloads/candidates", "?q=Dune"),
        ("/downloads/episodes", "?tmdbId=1&season=1"),
    ]);
    let everything = User::fixture()
        .with(Permission::SettingsManage)
        .with(Permission::LibraryManage);
    let app = TestApp::with_host(DownloadsModule, host()).signed_in(everything);

    let reads = DownloadsModule.reads();

    assert!(reads.contains(&"/downloads"));
    for path in reads {
        let query = asked.get(path).copied().unwrap_or_default();

        let answer = app.get(&format!("{path}{query}")).await;

        assert_eq!(answer.status(), StatusCode::OK, "{path}");
    }
}
