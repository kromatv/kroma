use kroma::host::HostStorage as _;
use kroma::host::testing::StubHost;
use kroma::testing::blocking;

use crate::db;
use crate::downloads::DownloadManager;
use crate::downloads::fake_engine::{Fake, holding, on_client, row, torrent};
use crate::downloads::monitor::missing::POLLS_UNTIL_GONE;
use crate::downloads::test_support::{host_over, restarted};
use crate::engine::remote::DOWNLOAD_CLIENT;

fn downloading(id: &str, client_ref: &str) -> db::DownloadRow {
    on_client(id, "downloading", client_ref)
}

fn tick_times(manager: &DownloadManager, host: &StubHost, times: u32) {
    for _ in 0..times {
        manager.tick(host);
    }
}

#[tokio::test]
async fn every_download_on_a_client_is_polled_in_one_call() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake::holding(vec![
        torrent("aaa", 0.2, "downloading"),
        torrent("bbb", 0.4, "downloading"),
    ]);
    let host = holding("poll-one-call", &rows, &fake).await;

    let live = blocking(move || {
        let manager = restarted(&host);
        manager.tick(&host);
        manager.live_stats()
    })
    .await;

    assert_eq!(fake.calls(), ["statuses"]);
    assert_eq!(live.len(), 2);
    assert_eq!(live["d1"].down_bps, 100);
}

#[tokio::test]
async fn a_download_recorded_under_an_uppercase_hash_is_found_in_the_batch() {
    let fake = Fake::holding(vec![torrent("aaa", 0.5, "downloading")]);
    let host = holding("poll-case", &[downloading("d1", "AAA")], &fake).await;

    let (download, live) = blocking(move || {
        let manager = restarted(&host);
        manager.tick(&host);
        (row(&host, "d1"), manager.live_stats())
    })
    .await;

    assert_eq!(download.status, "downloading");
    assert_eq!(live["d1"].down_bps, 100);
}

#[tokio::test]
async fn a_download_missing_from_its_client_for_a_moment_is_still_downloading() {
    let fake = Fake::holding(vec![]);
    let host = holding("poll-blip", &[downloading("d1", "aaa")], &fake).await;

    let missing = blocking(move || {
        restarted(&host).tick(&host);
        row(&host, "d1")
    })
    .await;

    assert_eq!(missing.status, "downloading");
    assert_eq!(missing.error, None);
}

#[tokio::test]
async fn a_download_the_client_no_longer_holds_fails_as_disappeared() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "gone")];
    let fake = Fake::holding(vec![torrent("aaa", 0.2, "downloading")]);
    let host = holding("poll-gone", &rows, &fake).await;

    let (waiting, kept, gone) = blocking(move || {
        let manager = restarted(&host);
        tick_times(&manager, &host, POLLS_UNTIL_GONE - 1);
        let waiting = row(&host, "d2");
        manager.tick(&host);
        (waiting, row(&host, "d1"), row(&host, "d2"))
    })
    .await;

    assert_eq!(waiting.status, "downloading");
    assert_eq!(kept.status, "downloading");
    assert_eq!(gone.status, "failed");
    assert!(gone.error.unwrap_or_default().contains("disappeared"));
}

#[tokio::test]
async fn a_download_its_client_lists_again_starts_a_new_wait_the_next_time_it_is_missing() {
    let fake = Fake::holding(vec![]);
    let host = holding("poll-back", &[downloading("d1", "aaa")], &fake).await;

    let missing_again = blocking(move || {
        let manager = restarted(&host);
        tick_times(&manager, &host, POLLS_UNTIL_GONE - 1);
        fake.now_holds(vec![torrent("aaa", 0.2, "downloading")]);
        manager.tick(&host);
        fake.now_holds(vec![]);
        tick_times(&manager, &host, POLLS_UNTIL_GONE - 1);
        row(&host, "d1")
    })
    .await;

    assert_eq!(missing_again.status, "downloading");
}

#[tokio::test]
async fn only_a_download_that_just_finished_is_asked_for_its_files() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake::holding(vec![
        torrent("aaa", 1.0, "seeding"),
        torrent("bbb", 0.4, "downloading"),
    ]);
    let host = holding("poll-files", &rows, &fake).await;

    let (finished, contents) = blocking(move || {
        restarted(&host).tick(&host);
        let contents = db::download_contents(host.store(), "d1").unwrap();
        (row(&host, "d1"), contents)
    })
    .await;

    assert_eq!(fake.calls(), ["statuses", "status"]);
    assert_eq!(finished.status, "completed");
    assert_eq!(contents, ["aaa/film.mkv"]);
}

#[tokio::test]
async fn a_failed_detail_lookup_keeps_the_download_out_of_the_import_queue() {
    let fake = Fake {
        broken_details: Some("aaa"),
        ..Fake::holding(vec![torrent("aaa", 1.0, "seeding")])
    };
    let host = holding("poll-missing-files", &[downloading("d1", "aaa")], &fake).await;

    let (download, files) = blocking(move || {
        restarted(&host).tick(&host);
        (row(&host, "d1"), db::download_contents(host.store(), "d1").unwrap())
    })
    .await;

    assert_eq!(fake.calls(), ["statuses", "status"]);
    assert_eq!(download.status, "downloading");
    assert!(files.is_empty());
}

#[tokio::test]
async fn an_error_on_a_legacy_engine_leaves_other_rows_free_to_complete() {
    let rows = [downloading("d1", "aaa"), downloading("d2", "bbb")];
    let fake = Fake {
        batch: false,
        broken_details: Some("aaa"),
        ..Fake::holding(vec![torrent("bbb", 1.0, "seeding")])
    };
    let host = holding("poll-legacy-error", &rows, &fake).await;

    let (broken, healthy) = blocking(move || {
        restarted(&host).tick(&host);
        (row(&host, "d1"), row(&host, "d2"))
    })
    .await;

    assert_eq!(fake.calls(), ["status", "status"]);
    assert_eq!(broken.status, "downloading");
    assert_eq!(healthy.status, "completed");
}

#[tokio::test]
async fn a_client_that_does_not_answer_leaves_its_downloads_as_they_were() {
    let rows = [downloading("d1", "aaa")];
    let host = host_over("poll-down", &rows);
    let client = db::DownloadClientRow {
        kind: "qbittorrent".into(),
        ..db::test_support::client("qb", 50, true, 1)
    };
    db::insert_download_client(host.store(), &client).unwrap();
    let host = host.with_point(
        DOWNLOAD_CLIENT,
        Some("qbittorrent"),
        "http://127.0.0.1:1",
        "t",
    );

    let after = blocking(move || {
        let manager = restarted(&host);
        manager.tick(&host);
        (row(&host, "d1"), manager.live_stats())
    })
    .await;

    assert_eq!(after.0.status, "downloading");
    assert!(after.1.is_empty());
}

fn imports_asked(host: &kroma::host::testing::StubHost) -> usize {
    host.jobs()
        .iter()
        .filter(|(job, _)| *job == "acquisition.import")
        .count()
}

#[tokio::test]
async fn a_download_that_finished_asks_acquisition_to_import_it() {
    let fake = Fake::holding(vec![torrent("aaa", 1.0, "seeding")]);
    let host = holding("poll-import", &[downloading("d1", "aaa")], &fake).await;

    let asked = blocking(move || {
        restarted(&host).tick(&host);
        imports_asked(&host)
    })
    .await;

    assert_eq!(asked, 1);
}

#[tokio::test]
async fn a_download_still_running_asks_nothing_of_acquisition() {
    let fake = Fake::holding(vec![torrent("aaa", 0.5, "downloading")]);
    let host = holding("poll-no-import", &[downloading("d1", "aaa")], &fake).await;

    let asked = blocking(move || {
        restarted(&host).tick(&host);
        imports_asked(&host)
    })
    .await;

    assert_eq!(asked, 0);
}

#[tokio::test]
async fn a_completion_the_ledger_cannot_record_asks_nothing_of_acquisition() {
    let fake = Fake::holding(vec![torrent("aaa", 1.0, "seeding")]);
    let host = holding("poll-unrecorded", &[downloading("d1", "aaa")], &fake).await;
    host.store()
        .get()
        .unwrap()
        .execute_batch("DROP TABLE download_contents")
        .unwrap();

    let (asked, download) = blocking(move || {
        restarted(&host).tick(&host);
        (imports_asked(&host), row(&host, "d1"))
    })
    .await;

    assert_eq!(asked, 0);
    assert_eq!(download.status, "downloading");
}

#[tokio::test]
async fn a_finished_download_is_announced_by_the_title_and_poster_of_its_request() {
    let fake = Fake::holding(vec![torrent("aaa", 1.0, "seeding")]);
    let host = holding("poll-notice", &[downloading("d1", "aaa")], &fake).await;
    host.db()
        .get()
        .unwrap()
        .execute_batch(
            "INSERT INTO requests (id,kind,tmdb_id,title,poster_url,status,created_at,updated_at) \
             VALUES ('r1','movie',42,'Dune: Part One','https://image.tmdb.org/t/p/w500/d.jpg','approved',0,0);\
             UPDATE downloads SET request_id = 'r1' WHERE id = 'd1';",
        )
        .unwrap();

    let notices = blocking(move || {
        restarted(&host).tick(&host);
        host.notifications()
    })
    .await;

    let [(_, spec)] = notices.as_slice() else {
        panic!("one notice, got {}", notices.len());
    };
    let json = serde_json::to_value(spec).unwrap();
    assert_eq!(json["params"]["title"]["value"], "Dune: Part One");
    assert_eq!(json["imageUrl"], "https://image.tmdb.org/t/p/w500/d.jpg");
}
