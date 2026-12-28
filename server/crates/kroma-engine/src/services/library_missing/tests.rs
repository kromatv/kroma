use std::cell::RefCell;

use super::*;
use crate::test_support::{seed_show_episode, test_state, test_state_with_tmdb};

#[derive(Default)]
struct Progress(RefCell<Vec<(usize, usize)>>);

impl Progress {
    fn record(&self) -> impl Fn(usize, usize) + '_ {
        move |done, total| self.0.borrow_mut().push((done, total))
    }
    fn seen(&self) -> Vec<(usize, usize)> {
        self.0.borrow().clone()
    }
}

fn never_cancelled() -> impl Fn() -> bool {
    || false
}

fn gap_rows(state: &crate::state::SharedState) -> i64 {
    state
        .db
        .value("SELECT COUNT(*) FROM library_gaps", [])
        .unwrap()
}

#[test]
fn refuses_to_scan_without_tmdb() {
    let state = test_state();
    let progress = Progress::default();
    let err = scan(&state, &progress.record(), &never_cancelled()).unwrap_err();
    assert!(err.to_string().contains("TMDB is not configured"), "{err}");
    assert!(
        progress.seen().is_empty(),
        "nothing was scanned, so nothing to report"
    );
}

#[test]
fn an_empty_library_is_a_clean_scan() {
    let state = test_state_with_tmdb("k");
    let progress = Progress::default();
    let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();

    assert_eq!(summary.shows, 0);
    assert_eq!(summary.with_gaps, 0);
    assert_eq!(summary.episodes, 0);
    assert_eq!(progress.seen().last().copied(), Some((0, 0)));
}

#[test]
fn skips_a_show_that_has_not_been_enriched() {
    let state = test_state_with_tmdb("k");
    seed_show_episode(&state, "shw-1", "ep-1");
    let progress = Progress::default();

    let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();
    assert_eq!(
        summary.shows, 0,
        "an un-enriched show is not a scanned show"
    );
    assert_eq!(summary.episodes, 0);
    assert_eq!(gap_rows(&state), 0, "and it records no gaps for it");
}

#[test]
fn reports_the_real_total_while_it_walks() {
    let state = test_state_with_tmdb("k");
    seed_show_episode(&state, "shw-1", "ep-1");
    seed_show_episode(&state, "shw-2", "ep-2");
    let progress = Progress::default();

    scan(&state, &progress.record(), &never_cancelled()).unwrap();
    let seen = progress.seen();
    assert!(seen.iter().all(|&(_, total)| total == 2), "{seen:?}");
    assert_eq!(seen.first().copied(), Some((0, 2)));
    assert_eq!(seen.last().copied(), Some((2, 2)));
}

#[test]
fn stops_when_cancelled() {
    let state = test_state_with_tmdb("k");
    seed_show_episode(&state, "shw-1", "ep-1");
    let progress = Progress::default();

    let summary = scan(&state, &progress.record(), &|| true).unwrap();
    assert_eq!(summary.shows, 0);
    assert_eq!(gap_rows(&state), 0);
    assert_eq!(progress.seen(), vec![(1, 1)], "only the closing report");
}

use crate::test_support::FakeTmdb;

fn tmdb_show(seasons: &[u32]) -> serde_json::Value {
    serde_json::json!({
        "name": "Show",
        "first_air_date": "2020-01-01",
        "poster_path": "/p.jpg",
        "seasons": seasons
            .iter()
            .map(|n| serde_json::json!({ "season_number": n }))
            .collect::<Vec<_>>(),
    })
}

fn tmdb_episodes(eps: &[(u32, Option<&str>)]) -> serde_json::Value {
    serde_json::json!({
        "episodes": eps
            .iter()
            .map(|(n, air)| serde_json::json!({ "episode_number": n, "air_date": air }))
            .collect::<Vec<_>>(),
    })
}

fn link_to_tmdb(state: &crate::state::SharedState, show_id: &str, tmdb_id: u64) {
    let mut meta: crate::model::Metadata = serde_json::from_str(
        r#"{"tmdbId":0,"title":"Show","overview":null,"genres":[],"tmdbUrl":"https://x/1"}"#,
    )
    .unwrap();
    meta.tmdb_id = tmdb_id;
    state
        .db
        .execute(
            &format!(
                "UPDATE shows SET metadata = json('{}') WHERE id = '{show_id}'",
                serde_json::to_string(&meta).unwrap()
            ),
            [],
        )
        .unwrap();
}

fn gaps(state: &crate::state::SharedState) -> Vec<(u32, u32)> {
    let conn = state.db.get().unwrap();
    let mut stmt = conn
        .prepare("SELECT season, episode FROM library_gaps ORDER BY season, episode")
        .unwrap();
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap();
    rows.map(|r| r.unwrap()).collect()
}

#[test]
fn only_aired_episodes_that_are_absent_count_as_missing() {
    let state = test_state_with_tmdb("test-key");
    let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
    link_to_tmdb(&state, &show, 1396);

    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (200, tmdb_show(&[1])),
        "/tv/1396/season/1" => (
            200,
            tmdb_episodes(&[
                (1, Some("2020-01-01")), // aired AND on disk -> not a gap
                (2, Some("2020-01-08")), // aired, absent      -> a gap
                (3, Some("2999-01-01")), // future             -> not yet
                (4, None),               // undated            -> not yet
            ]),
        ),
        _ => (404, serde_json::json!({})),
    });

    let progress = Progress::default();
    let summary = scan(&state, &progress.record(), &never_cancelled()).unwrap();
    assert_eq!(summary.shows, 1);
    assert_eq!(summary.with_gaps, 1);
    assert_eq!(summary.episodes, 1);
    assert_eq!(gaps(&state), [(1, 2)]);
}

#[test]
fn a_season_whose_files_cover_its_episode_count_is_not_fetched() {
    let state = test_state_with_tmdb("test-key");
    let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
    link_to_tmdb(&state, &show, 1396);
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (
            200,
            serde_json::json!({
                "name": "Show",
                "seasons": [{ "season_number": 1, "episode_count": 1 }],
            }),
        ),
        _ => (500, serde_json::json!({})),
    });

    let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();

    assert_eq!(summary.shows, 1);
    assert_eq!(summary.episodes, 0);
}

#[test]
fn a_season_missing_a_file_is_still_fetched() {
    let state = test_state_with_tmdb("test-key");
    let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
    link_to_tmdb(&state, &show, 1396);
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (
            200,
            serde_json::json!({
                "name": "Show",
                "seasons": [{ "season_number": 1, "episode_count": 2 }],
            }),
        ),
        "/tv/1396/season/1" => (
            200,
            tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
        ),
        _ => (404, serde_json::json!({})),
    });

    scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();

    assert_eq!(gaps(&state), [(1, 2)]);
}

#[test]
fn a_show_that_is_complete_has_its_old_gaps_cleared() {
    let state = test_state_with_tmdb("test-key");
    let (show, _ep) = seed_show_episode(&state, "shw-1", "ep-s1e1");
    link_to_tmdb(&state, &show, 1396);

    {
        let _tmdb = FakeTmdb::start(|path| match path {
            "/tv/1396" => (200, tmdb_show(&[1])),
            _ => (
                200,
                tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
            ),
        });
        scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
        assert_eq!(gaps(&state), [(1, 2)]);
    }

    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (200, tmdb_show(&[1])),
        _ => (200, tmdb_episodes(&[(1, Some("2020-01-01"))])),
    });
    let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
    assert_eq!(summary.with_gaps, 0);
    assert!(
        gaps(&state).is_empty(),
        "a completed show is still reported as missing"
    );
}

#[test]
fn a_show_tmdb_has_forgotten_skips_without_failing_the_run() {
    let state = test_state_with_tmdb("test-key");
    let (a, _) = seed_show_episode(&state, "shw-gone", "ep-a");
    let (b, _) = seed_show_episode(&state, "shw-ok", "ep-b");
    link_to_tmdb(&state, &a, 999_999);
    link_to_tmdb(&state, &b, 1396);

    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (200, tmdb_show(&[1])),
        "/tv/1396/season/1" => (
            200,
            tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
        ),
        _ => (404, serde_json::json!({})),
    });

    let summary = scan(&state, &Progress::default().record(), &never_cancelled()).unwrap();
    assert_eq!(summary.shows, 2);
    assert_eq!(summary.with_gaps, 1);
    assert_eq!(summary.episodes, 1);
}

#[test]
fn a_gap_ledger_that_refuses_the_write_fails_the_scan_rather_than_reporting_it_clean() {
    let state = test_state_with_tmdb("test-key");
    let (show, _) = seed_show_episode(&state, "shw-1", "ep-1");
    link_to_tmdb(&state, &show, 1396);
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (200, tmdb_show(&[1])),
        _ => (
            200,
            tmdb_episodes(&[(1, Some("2020-01-01")), (2, Some("2020-01-08"))]),
        ),
    });
    state
        .db
        .get()
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER no_gaps BEFORE INSERT ON library_gaps \
             BEGIN SELECT RAISE(ABORT, 'refused'); END",
        )
        .unwrap();

    assert!(scan(&state, &Progress::default().record(), &never_cancelled()).is_err());
}

#[test]
fn a_cancelled_scan_stops_where_it_was() {
    let state = test_state_with_tmdb("test-key");
    let (show, _) = seed_show_episode(&state, "shw-1", "ep-1");
    link_to_tmdb(&state, &show, 1396);
    let _tmdb = FakeTmdb::start(|_| (200, tmdb_show(&[1])));

    let summary = scan(&state, &Progress::default().record(), &|| true).unwrap();
    assert_eq!(
        summary.shows, 0,
        "cancellation is checked before the TMDB call"
    );
}
