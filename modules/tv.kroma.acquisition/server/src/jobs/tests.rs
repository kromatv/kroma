use kroma::axum::routing::post;
use kroma::axum::{Json, Router};
use kroma::testing::ctx;
use serde_json::json;

use super::*;
use crate::http::test_support::host;
use crate::points::torrents::db;

#[tokio::test]
async fn every_pass_but_the_import_runs_through_on_an_empty_library_with_no_peer() {
    let passes: [fn(&Host) -> anyhow::Result<()>; 6] = [
        search_pass,
        rss_pass,
        on_demand_pass,
        cutoff_pass,
        match_pass,
        refresh_pass,
    ];

    for pass in passes {
        let outcome = run(ctx(host()), pass).await;

        assert!(outcome.is_ok(), "{:?}", outcome.err());
    }
}

#[tokio::test]
async fn the_import_pass_fails_naming_the_ledger_it_could_not_reach() {
    let outcome = run(ctx(host()), import_pass).await;

    let reason = outcome.unwrap_err().to_string();
    assert!(reason.contains("tv.kroma.torrents/db"), "{reason}");
}

#[tokio::test]
async fn the_import_pass_runs_through_on_a_ledger_that_finished_nothing() {
    let nothing = post(|| async { Json(json!({ "Ok": [] })) });
    let router = Router::new().route("/_port/tv.kroma.torrents/db/completed", nothing);
    let resolve = kroma::testing::serve(router, ()).await;
    let (base, token) = resolve().unwrap();

    let outcome = run(
        ctx(host().with_point(db::POINT, None, &base, &token)),
        import_pass,
    )
    .await;

    assert!(outcome.is_ok(), "{:?}", outcome.err());
}

#[tokio::test]
async fn the_match_pass_clears_what_waited_in_the_recycle_bin_long_enough() {
    let bin = kroma::testing::temp_dir("acq-match-bin");
    let old = bin.path().join("2020-01-01/Film.mkv");
    std::fs::create_dir(old.parent().unwrap()).unwrap();
    let file = std::fs::File::create(&old).unwrap();
    file.set_modified(std::time::UNIX_EPOCH).unwrap();
    let folder = json!(bin.path().to_string_lossy());

    let outcome = run(
        ctx(host().with_setting("acqRecycleBin", folder)),
        match_pass,
    )
    .await;

    assert!(outcome.is_ok(), "{:?}", outcome.err());
    assert!(!old.exists());
}

#[tokio::test]
async fn a_pass_that_fails_fails_its_job_with_the_same_reason() {
    let failing: fn(&Host) -> anyhow::Result<()> = |_| anyhow::bail!("no indexer answered");

    let outcome = run(ctx(host()), failing).await;

    assert_eq!(outcome.unwrap_err().to_string(), "no indexer answered");
}
