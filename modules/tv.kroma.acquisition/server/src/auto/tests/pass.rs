use std::cell::Cell;

use kroma::db;
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma::host::testing::StubHost;
use kroma::primitives::now_ms;
use kroma::testing::blocking;
use kroma_module_sdk::requests::lifecycle::today_ymd;
use serde_json::json;

use super::fill::BATCH;
use super::*;
use crate::search::best::test_world::{
    following, hold_file, host, monitor, monitored, want, wanted_row, Fakes,
};

const DUNE_1080: &str = "Dune.2021.1080p.BluRay.x264-GRP";
const DUNE_720: &str = "Dune.2021.720p.WEB-DL.x264-GRP";

fn dune() -> MonitoredTitle {
    monitored(RequestKind::Movie, 2, "Dune", Some(2021))
}

fn show() -> MonitoredTitle {
    monitored(RequestKind::Show, 1, "Show", None)
}

fn aired(id: &str, episode: u32) -> db::WantedRow {
    let mut row = wanted_row(id, &show(), Some(1), Some(episode), "wanted");
    row.air_date = Some("2020-01-01".into());
    row
}

async fn wanting_dune(fakes: &Fakes) -> StubHost {
    let host = host(fakes).await;
    monitor(&host, &dune());
    want(&host, &[wanted_row("m1", &dune(), None, None, "wanted")]);
    host
}

async fn pass(host: StubHost) -> (AutoSummary, Vec<String>) {
    pass_stopped_after(host, usize::MAX).await
}

async fn pass_stopped_after(host: StubHost, asks: usize) -> (AutoSummary, Vec<String>) {
    blocking(move || {
        let lines = std::cell::RefCell::new(Vec::new());
        let asked = Cell::new(0);
        let log = |line: String| lines.borrow_mut().push(line);
        let cancelled = || asked.replace(asked.get() + 1) >= asks;
        let summary = auto_search_pass(&host, &log, &cancelled).unwrap();
        (summary, lines.into_inner())
    })
    .await
}

fn still_due(host: &StubHost) -> Vec<String> {
    let conn = host.db().get().unwrap();
    db::wanted_searchable(&conn, &today_ymd(), now_ms(), BATCH)
        .unwrap()
        .into_iter()
        .map(|row| row.id)
        .collect()
}

#[tokio::test]
async fn a_server_with_automatic_acquisition_off_searches_nothing() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes)
        .await
        .with_setting("acqEnabled", json!(false));

    let (summary, lines) = pass(host).await;

    assert_eq!(summary.targets, 0);
    assert_eq!(lines, ["automatic acquisition is disabled (acqEnabled)"]);
}

#[tokio::test]
async fn a_closed_kill_switch_skips_the_pass() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.gate = false;
    let host = wanting_dune(&fakes).await;

    let (summary, lines) = pass(host).await;

    assert_eq!(summary.targets, 0);
    assert_eq!(
        lines,
        ["VPN kill switch is closed; skipping the search pass"]
    );
}

#[tokio::test]
async fn a_server_with_no_indexer_says_where_to_add_one() {
    let mut fakes = Fakes::new();
    fakes.indexers.clear();
    let host = wanting_dune(&fakes).await;

    let (summary, lines) = pass(host).await;

    assert_eq!(summary.targets, 0);
    assert_eq!(lines, ["no enabled indexer; configure one under Indexeurs"]);
}

#[tokio::test]
async fn a_missing_film_is_grabbed_and_its_next_search_put_off() {
    let fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);
    let host = wanting_dune(&fakes).await;

    let (summary, lines) = pass(host.clone()).await;

    assert_eq!(
        (summary.titles, summary.targets, summary.grabbed),
        (1, 1, 1)
    );
    assert_eq!(fakes.grabbed_titles(), [DUNE_1080]);
    assert_eq!(fakes.grabbed_rows(), [["m1"]]);
    assert!(still_due(&host).is_empty());
    assert!(
        lines[0].starts_with(&format!("grabbing \"{DUNE_1080}\" (score ")),
        "{lines:?}"
    );
    assert!(lines[0].ends_with(" for \"Dune\""), "{lines:?}");
    assert_eq!(
        lines[1],
        "1 target(s) searched across 1 title(s), 1 grabbed, 0 upgrade(s)"
    );
}

#[tokio::test]
async fn a_server_missing_nothing_says_so_and_still_upgrades_what_it_holds() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = host(&fakes).await;
    monitor(&host, &dune());
    want(&host, &[wanted_row("m1", &dune(), None, None, "available")]);
    hold_file(
        &host,
        &dune(),
        None,
        None,
        "Dune.2021.720p.WEB-DL.x264-GRP.mkv",
    );

    let (summary, lines) = pass(host).await;

    assert_eq!((summary.grabbed, summary.upgrades), (0, 1));
    assert_eq!(lines[0], "nothing missing right now");
    assert_eq!(
        lines[1],
        format!("upgrading \"Dune\" the movie with \"{DUNE_1080}\"")
    );
}

#[tokio::test]
async fn a_film_no_indexer_offers_well_enough_says_what_was_refused() {
    let fakes = Fakes::new().offering(&["Dune.2021.CAM.x264-GRP"]);
    let host = wanting_dune(&fakes).await;

    let (summary, lines) = pass(host.clone()).await;

    assert_eq!((summary.targets, summary.grabbed), (1, 0));
    assert_eq!(
        lines[0],
        "no release for \"Dune\" the movie (1 seen, best rejected: quality: cam is not allowed)"
    );
    assert!(still_due(&host).is_empty());
}

#[tokio::test]
async fn a_film_no_indexer_offers_says_nothing_was_seen() {
    let host = wanting_dune(&Fakes::new()).await;

    let (_, lines) = pass(host).await;

    assert_eq!(lines[0], "no release for \"Dune\" the movie (0 seen)");
}

#[tokio::test]
async fn a_refused_grab_is_reported_and_not_counted() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.grab_error = Some("engine down".into());
    let host = wanting_dune(&fakes).await;

    let (summary, _) = pass(host).await;

    assert_eq!(summary.grabbed, 0);
    assert_eq!(summary.errors.len(), 1);
    assert!(
        summary.errors[0].starts_with("grab failed: "),
        "{:?}",
        summary.errors
    );
}

#[tokio::test]
async fn a_pack_covers_its_episodes_so_none_of_them_is_searched_again() {
    let fakes = Fakes::new().offering(&["Show.S01.1080p.BluRay.x264-GRP"]);
    let host = host(&fakes).await;
    monitor(&host, &following(&show(), 2));
    want(&host, &[aired("a", 1), aired("b", 2)]);

    let (summary, _) = pass(host).await;

    assert_eq!((summary.targets, summary.grabbed), (1, 1));
    assert_eq!(fakes.grabbed_rows(), [["a", "b"]]);
}

#[tokio::test]
async fn a_season_with_an_episode_switched_off_is_searched_one_episode_at_a_time() {
    let fakes = Fakes::new().offering(&[
        "Show.S01.1080p.BluRay.x264-GRP",
        "Show.S01E02.1080p.WEB-DL.x264-GRP",
    ]);
    let host = host(&fakes).await;
    monitor(&host, &following(&show(), 2));
    want(&host, &[aired("b", 2)]);

    let (summary, _) = pass(host).await;

    assert_eq!(summary.grabbed, 1);
    assert_eq!(
        fakes.grabbed_titles(),
        ["Show.S01E02.1080p.WEB-DL.x264-GRP"]
    );
}

#[tokio::test]
async fn a_title_that_breaks_is_reported_and_the_next_one_still_searched() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes).await;
    host.store()
        .get()
        .unwrap()
        .execute_batch("DROP TABLE blocklist")
        .unwrap();

    let (summary, lines) = pass(host.clone()).await;

    assert_eq!((summary.titles, summary.targets), (1, 0));
    assert!(
        summary.errors[0].starts_with("search failed for title 2: "),
        "{:?}",
        summary.errors
    );
    assert_eq!(still_due(&host), ["m1"]);
    assert_eq!(lines.len(), 1);
}

#[tokio::test]
async fn a_title_a_cancelled_pass_never_reached_stays_due() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes).await;
    let heat = monitored(RequestKind::Movie, 3, "Heat", Some(1995));
    monitor(&host, &heat);
    want(&host, &[wanted_row("m2", &heat, None, None, "wanted")]);

    let (summary, _) = pass_stopped_after(host.clone(), 2).await;

    assert_eq!(summary.targets, 1);
    assert_eq!(still_due(&host).len(), 1);
}

#[tokio::test]
async fn a_pass_cancelled_inside_a_title_leaves_the_rest_of_it_due() {
    let fakes = Fakes::new();
    let host = host(&fakes).await;
    monitor(&host, &show());
    want(&host, &[aired("e1", 1), aired("e2", 2)]);

    let (summary, _) = pass_stopped_after(host.clone(), 3).await;

    assert_eq!(summary.targets, 1);
    assert_eq!(still_due(&host).len(), 1);
}
