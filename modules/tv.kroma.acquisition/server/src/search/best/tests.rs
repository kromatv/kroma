use kroma::domain::RequestKind;
use kroma::testing::blocking;

use super::test_world::{host, Fakes};
use super::*;
use crate::search::test_support::{indexer, TestRules};

const DUNE_1080: &str = "Dune.2021.1080p.BluRay.x264-GRP";
const DUNE_720: &str = "Dune.2021.720p.WEB-DL.x264-GRP";

fn dune() -> SearchTarget {
    SearchTarget::movie(438631, None, "Dune".into(), Some(2021))
}

fn fills(verdict: Verdict) -> bool {
    verdict.is_wanted()
}

fn blocked(release_title: &str) -> Blocked {
    Blocked {
        id: "b1".into(),
        kind: crate::wire::Kind(RequestKind::Movie),
        tmdb_id: 438631,
        release_title: release_title.into(),
        info_hash: None,
        indexer_id: None,
        reason: "stalled".into(),
        added_at: 0,
    }
}

async fn sweep(fakes: Fakes, blocked: Vec<Blocked>) -> (Outcome, Vec<String>) {
    sweep_holding(fakes, blocked, Vec::new()).await
}

async fn sweep_holding(
    fakes: Fakes,
    blocked: Vec<Blocked>,
    held: Vec<String>,
) -> (Outcome, Vec<String>) {
    let host = host(&fakes).await;
    blocking(move || {
        let rules = TestRules::new();
        let judge = rules.judge();
        let target = dune();
        let covered = HashSet::new();
        let aim = Aim {
            target: &target,
            judge: &judge,
            tmdb_id: 438631,
            files: &[],
            blocked: &blocked,
            accept: Accept::unless_covered(fills, &[], &covered),
            held: &held,
        };
        let mut errors = Vec::new();
        let out = best_release(&host, &[indexer(1)], &aim, &mut errors);
        (out, errors)
    })
    .await
}

#[tokio::test]
async fn the_higher_ranked_release_of_a_sweep_wins() {
    let fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);

    let (out, errors) = sweep(fakes, Vec::new()).await;

    assert_eq!(out.best.unwrap().view.title, DUNE_1080);
    assert_eq!(out.seen, 2);
    assert!(errors.is_empty());
}

#[tokio::test]
async fn a_blocked_release_is_never_the_best() {
    let fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);

    let (out, _) = sweep(fakes, vec![blocked(DUNE_1080)]).await;

    assert_eq!(out.best.unwrap().view.title, DUNE_720);
}

#[tokio::test]
async fn a_release_the_kill_switch_holds_gives_way_to_one_it_does_not() {
    let mut fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);
    fakes.releases[0]["protocol"] = "usenet".into();
    fakes.releases[1]["protocol"] = "torrent".into();

    let (out, _) = sweep_holding(fakes, Vec::new(), vec!["torrent".into()]).await;

    assert_eq!(out.best.unwrap().view.title, DUNE_720);
}

#[tokio::test]
async fn a_release_nobody_can_download_is_skipped() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.releases[0]["magnet"] = serde_json::Value::Null;

    let (out, _) = sweep(fakes, Vec::new()).await;

    assert!(out.best.is_none());
    assert_eq!(out.seen, 1);
}

#[tokio::test]
async fn a_release_under_the_link_alone_is_still_grabbable() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.releases[0]["magnet"] = serde_json::Value::Null;
    fakes.releases[0]["link"] = "http://t/dune.torrent".into();

    let (out, _) = sweep(fakes, Vec::new()).await;

    assert_eq!(out.best.unwrap().magnet_or_url, "http://t/dune.torrent");
}

#[tokio::test]
async fn a_release_whose_indexer_gave_no_size_is_not_grabbed_past_a_size_limit() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.releases[0]["size_bytes"] = serde_json::Value::Null;

    let (out, _) = sweep(fakes, Vec::new()).await;

    assert!(out.best.is_none());
    let refusal = out.top_reject.unwrap_or_default();
    assert!(refusal.contains("size not reported"), "{refusal}");
}

#[tokio::test]
async fn a_release_of_known_size_still_wins_over_one_of_unknown_size() {
    let mut fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);
    fakes.releases[1]["size_bytes"] = serde_json::Value::Null;

    let (out, _) = sweep(fakes, Vec::new()).await;

    assert_eq!(out.best.unwrap().view.title, DUNE_720);
}

#[tokio::test]
async fn a_sweep_nothing_fits_says_what_the_first_refusal_was() {
    let fakes = Fakes::new().offering(&["Arrival.2016.1080p.BluRay.x264-GRP"]);

    let (out, _) = sweep(fakes, Vec::new()).await;

    assert!(out.best.is_none());
    assert!(out.top_reject.is_some());
}

#[tokio::test]
async fn an_indexer_that_fails_is_reported_and_the_sweep_goes_on() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.search_error = Some("timed out".into());

    let (out, errors) = sweep(fakes, Vec::new()).await;

    assert!(out.best.is_none());
    assert_eq!(errors.len(), 1);
    assert!(errors[0].starts_with("Tracker: "), "{errors:?}");
}
