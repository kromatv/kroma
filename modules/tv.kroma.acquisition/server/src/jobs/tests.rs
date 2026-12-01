use kroma::testing::ctx;

use super::*;
use crate::http::test_support::host;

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
async fn a_pass_that_fails_fails_its_job_with_the_same_reason() {
    let failing: fn(&Host) -> anyhow::Result<()> = |_| anyhow::bail!("no indexer answered");

    let outcome = run(ctx(host()), failing).await;

    assert_eq!(outcome.unwrap_err().to_string(), "no indexer answered");
}
