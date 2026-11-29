use kroma_module_sdk::testing::blocking;

use crate::db;
use crate::downloads::fake_engine::{Fake, holding, on_client, row};
use crate::downloads::test_support::{added, manager_over, restarted};

#[test]
fn a_drop_owed_again_every_tick_says_why_only_the_first_time() {
    let (_host, manager) = manager_over("torrents-drops-quiet", &[added("d1")]);

    let first = db::defer_drop(manager.store(), "d1").unwrap();
    let again = db::defer_drop(manager.store(), "d1").unwrap();

    assert!(first, "the first time a drop is owed");
    assert!(!again, "and every retry after it");
}

#[test]
fn a_deferred_drop_survives_the_module_restarting() {
    let (host, manager) = manager_over("torrents-drops-restart", &[added("d1")]);
    db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
    manager.drop_later("d1").unwrap();

    let after_restart = restarted(&host);

    assert_eq!(after_restart.deferred_drops(), ["d1"]);
}

#[test]
fn a_drop_the_engine_could_not_take_is_still_owed_after_a_retry() {
    let (_host, manager) = manager_over("torrents-drops-engineless", &[added("d1")]);
    db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
    manager.drop_later("d1").unwrap();

    manager.retry_deferred_drops();

    assert_eq!(manager.deferred_drops(), ["d1"]);
}

#[test]
fn a_drop_stops_being_owed_once_the_torrent_has_left_the_engine() {
    let (_host, manager) = manager_over("torrents-drops-settled", &[added("d1")]);
    db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
    manager.drop_later("d1").unwrap();

    db::set_download_ref(manager.core(), "d1", "").unwrap();
    manager.retry_deferred_drops();

    assert!(manager.deferred_drops().is_empty());
}

#[test]
fn a_drop_owed_for_a_row_that_left_the_ledger_is_forgotten() {
    let (_host, manager) = manager_over("torrents-drops-erased", &[added("d1")]);
    db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
    manager.drop_later("d1").unwrap();

    manager.remove("d1", false).unwrap();
    manager.retry_deferred_drops();

    assert!(manager.deferred_drops().is_empty());
}

#[tokio::test]
async fn an_imported_download_is_deleted_with_its_data_and_its_drop_settled() {
    let fake = Fake::default();
    let host = holding("drops-imported", &[on_client("d1", "imported", "aaa")], &fake).await;

    let (owed, after) = blocking(move || {
        let manager = restarted(&host);
        manager.drop_later("d1").unwrap();
        manager.retry_deferred_drops();
        (manager.deferred_drops(), row(&host, "d1"))
    })
    .await;

    assert_eq!(fake.calls(), [r#"remove "aaa" true"#]);
    assert!(owed.is_empty());
    assert_eq!(after.client_ref, "");
    assert_eq!(after.status, "imported");
}

#[tokio::test]
async fn a_download_still_waiting_for_its_import_is_not_deleted() {
    let fake = Fake::default();
    let host = holding("drops-pending", &[on_client("d1", "completed", "aaa")], &fake).await;

    let owed = blocking(move || {
        let manager = restarted(&host);
        manager.drop_later("d1").unwrap();
        manager.retry_deferred_drops();
        manager.deferred_drops()
    })
    .await;

    assert!(fake.calls().is_empty());
    assert_eq!(owed, ["d1"]);
}

#[tokio::test]
async fn an_import_that_failed_keeps_the_download_and_settles_its_drop() {
    let fake = Fake::default();
    let host = holding("drops-failed", &[on_client("d1", "failed", "aaa")], &fake).await;

    let (owed, after) = blocking(move || {
        let manager = restarted(&host);
        manager.drop_later("d1").unwrap();
        manager.retry_deferred_drops();
        (manager.deferred_drops(), row(&host, "d1"))
    })
    .await;

    assert!(fake.calls().is_empty());
    assert!(owed.is_empty());
    assert_eq!(after.client_ref, "aaa");
}

#[tokio::test]
async fn a_removal_the_client_refuses_stays_owed_and_keeps_the_reference() {
    let fake = Fake {
        refuses_removal: true,
        ..Fake::default()
    };
    let host = holding("drops-refused", &[on_client("d1", "imported", "aaa")], &fake).await;

    let (owed, after) = blocking(move || {
        let manager = restarted(&host);
        manager.drop_later("d1").unwrap();
        manager.retry_deferred_drops();
        (manager.deferred_drops(), row(&host, "d1"))
    })
    .await;

    assert_eq!(fake.calls(), [r#"remove "aaa" true"#]);
    assert_eq!(owed, ["d1"]);
    assert_eq!(after.client_ref, "aaa");
}
