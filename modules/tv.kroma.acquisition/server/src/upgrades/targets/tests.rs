use super::*;
use crate::search::test_support::TestRules;
use kroma_scene::{Evaluation, Quality};

fn row(id: &str, season: Option<u32>, episode: Option<u32>) -> WantedRow {
    WantedRow {
        id: id.into(),
        request_id: None,
        kind: if season.is_some() { "episode" } else { "movie" }.into(),
        tmdb_id: 7,
        imdb_id: None,
        title: "T".into(),
        year: None,
        season,
        episode,
        air_date: None,
        status: "available".into(),
        last_search_at: None,
    }
}

fn file(season: Option<u32>, episode: Option<u32>, quality: Quality, rank: u32) -> JudgedFile {
    JudgedFile {
        file_id: format!("f{season:?}{episode:?}"),
        rel_path: None,
        season,
        episode,
        episode_end: None,
        release: None,
        runtime_minutes: None,
        evaluation: Evaluation {
            quality,
            quality_rank: Some(rank),
            formats: Vec::new(),
            format_score: 0,
            revision: 1,
        },
        below_target: false,
    }
}

fn cutoff_rank(rules: &TestRules) -> u32 {
    rules.profile.cutoff_rank()
}

#[test]
fn a_film_below_its_cutoff_is_searched() {
    let rules = TestRules::new();
    let rows = [row("m", None, None)];
    let files = [file(None, None, Quality::WebDl720, 1)];

    let targets = upgrade_targets(RequestKind::Movie, &rows, &files, &rules.profile);

    assert_eq!(targets.len(), 1);
    assert_eq!(targets[0].kind, "movie");
}

#[test]
fn a_film_at_its_cutoff_is_left_alone() {
    let rules = TestRules::new();
    let rows = [row("m", None, None)];
    let files = [file(None, None, Quality::Bluray1080, cutoff_rank(&rules))];

    assert!(upgrade_targets(RequestKind::Movie, &rows, &files, &rules.profile).is_empty());
}

#[test]
fn a_season_whose_every_episode_is_below_takes_a_pack() {
    let rules = TestRules::new();
    let rows = [row("a", Some(1), Some(1)), row("b", Some(1), Some(2))];
    let files = [
        file(Some(1), Some(1), Quality::WebDl720, 1),
        file(Some(1), Some(2), Quality::WebDl720, 1),
    ];

    let targets = upgrade_targets(RequestKind::Show, &rows, &files, &rules.profile);

    assert_eq!(targets.len(), 1);
    assert_eq!(targets[0].kind, "season");
    assert_eq!(targets[0].episodes, Some(vec![1, 2]));
}

#[test]
fn a_season_partly_below_takes_the_episodes_that_are() {
    let rules = TestRules::new();
    let rows = [row("a", Some(1), Some(1)), row("b", Some(1), Some(2))];
    let files = [
        file(Some(1), Some(1), Quality::WebDl720, 1),
        file(Some(1), Some(2), Quality::Bluray1080, cutoff_rank(&rules)),
    ];

    let targets = upgrade_targets(RequestKind::Show, &rows, &files, &rules.profile);

    assert_eq!(targets.len(), 1);
    assert_eq!(targets[0].kind, "episode");
    assert_eq!(targets[0].episodes, Some(vec![1]));
}

#[test]
fn a_season_whose_every_episode_is_at_its_cutoff_is_left_alone() {
    let rules = TestRules::new();
    let rows = [row("a", Some(1), Some(1)), row("b", Some(1), Some(2))];
    let files = [
        file(Some(1), Some(1), Quality::Bluray1080, cutoff_rank(&rules)),
        file(Some(1), Some(2), Quality::Bluray1080, cutoff_rank(&rules)),
    ];

    let targets = upgrade_targets(RequestKind::Show, &rows, &files, &rules.profile);

    assert!(targets.is_empty());
}
