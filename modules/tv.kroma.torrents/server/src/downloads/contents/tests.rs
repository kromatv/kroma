use kroma_module_sdk::host::HostStorage as _;
use kroma_module_sdk::testing::blocking;

use crate::db;
use crate::downloads::fake_engine::{Fake, holding, on_client, row, torrent, without_files};
use crate::downloads::test_support::restarted;

fn completed(client_ref: &str) -> db::DownloadRow {
    on_client("d1", "completed", client_ref)
}

#[tokio::test]
async fn the_files_a_client_lists_for_a_completed_torrent_are_kept_for_the_next_pass() {
    let fake = Fake::holding(vec![torrent("aaa", 1.0, "seeding")]);
    let host = holding("contents-listed", &[completed("aaa")], &fake).await;

    let (files, kept, after) = blocking(move || {
        let files = restarted(&host).recover_contents(&completed("aaa"));
        (files, db::download_contents(host.store(), "d1").unwrap(), row(&host, "d1"))
    })
    .await;

    assert_eq!(files, Some(vec!["aaa/film.mkv".to_string()]));
    assert_eq!(kept, ["aaa/film.mkv"]);
    assert_eq!(after.status, "completed");
}

#[tokio::test]
async fn a_completed_torrent_its_client_forgot_is_removed_so_its_title_is_searched_again() {
    let fake = Fake::holding(Vec::new());
    let host = holding("contents-forgotten", &[completed("aaa")], &fake).await;

    let (files, after) = blocking(move || {
        let files = restarted(&host).recover_contents(&completed("aaa"));
        (files, row(&host, "d1"))
    })
    .await;

    assert!(files.is_none());
    assert_eq!(after.status, "removed");
    assert!(after.error.unwrap_or_default().contains("no longer holds this torrent"));
}

#[tokio::test]
async fn a_completed_torrent_whose_client_was_removed_is_removed_too() {
    let fake = Fake::default();
    let host = holding("contents-clientless", &[completed("aaa")], &fake).await;
    let orphan = db::DownloadRow {
        client_id: "gone".into(),
        ..completed("aaa")
    };

    let (files, after) = blocking(move || {
        let files = restarted(&host).recover_contents(&orphan);
        (files, row(&host, "d1"))
    })
    .await;

    assert!(files.is_none());
    assert!(fake.calls().is_empty());
    assert_eq!(after.status, "removed");
    assert!(after.error.unwrap_or_default().contains("client was removed"));
}

#[tokio::test]
async fn a_client_that_lists_no_file_yet_leaves_the_torrent_waiting() {
    let listed = without_files(&torrent("aaa", 1.0, "seeding"));
    let fake = Fake::holding(vec![listed]);
    let host = holding("contents-unlisted", &[completed("aaa")], &fake).await;

    let (files, after) = blocking(move || {
        let files = restarted(&host).recover_contents(&completed("aaa"));
        (files, row(&host, "d1"))
    })
    .await;

    assert!(files.is_none());
    assert_eq!(after.status, "completed");
    assert!(after.error.is_none());
}

#[tokio::test]
async fn a_client_that_does_not_answer_leaves_the_torrent_waiting() {
    let fake = Fake {
        broken_details: Some("aaa"),
        ..Fake::holding(vec![torrent("aaa", 1.0, "seeding")])
    };
    let host = holding("contents-unreachable", &[completed("aaa")], &fake).await;

    let (files, after) = blocking(move || {
        let files = restarted(&host).recover_contents(&completed("aaa"));
        (files, row(&host, "d1"))
    })
    .await;

    assert!(files.is_none());
    assert_eq!(after.status, "completed");
}
