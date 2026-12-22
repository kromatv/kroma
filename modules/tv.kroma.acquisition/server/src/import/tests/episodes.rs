use super::stage::{Stage, landed, series};
use crate::points::torrents::DownloadRow;

const RELEASE: &str = "The.Court.S02E05.1080p.WEB-DL.x264-GRP";
const VIDEO: &str =
    "downloads/The.Court.S02E05.1080p.WEB-DL.x264-GRP/The.Court.S02E05.1080p.WEB-DL.x264-GRP.mkv";
const FILED: &str = "The Court (2026)/Season 02/The Court - S02E05 - WEBDL-1080p.mkv";

fn stage(tag: &str) -> Stage {
    let stage = Stage::new(tag);
    stage.holds(VIDEO);
    stage
}

fn episode(stage: &Stage) -> DownloadRow {
    series(stage, "episode", RELEASE)
}

#[test]
fn an_episode_lands_under_the_numbers_its_file_name_gives() {
    let stage = stage("episode-parsed");

    let paths = stage.import(&episode(&stage)).unwrap();

    assert_eq!(
        paths,
        [stage.path("series").join(FILED).display().to_string()]
    );
    assert_eq!(stage.files("series"), landed(&[(FILED, VIDEO)]));
}

#[test]
fn an_episode_lands_under_the_numbers_it_was_grabbed_for_before_those_of_its_name() {
    let stage = stage("episode-grabbed");
    let row = DownloadRow {
        season: Some(3),
        episodes: Some(vec![7, 8]),
        ..episode(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[(
            "The Court (2026)/Season 03/The Court - S03E07 - WEBDL-1080p.mkv",
            VIDEO
        )])
    );
}

#[test]
fn an_episode_no_one_gave_a_season_lands_in_the_first() {
    let stage = Stage::new("episode-no-season");
    stage.holds("downloads/The.Court/The.Court.mkv");
    let row = DownloadRow {
        episodes: Some(vec![4]),
        ..series(&stage, "episode", "The.Court")
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[(
            "The Court (2026)/Season 01/The Court - S01E04.mkv",
            "downloads/The.Court/The.Court.mkv"
        )])
    );
}

#[test]
fn an_episode_no_one_numbered_is_refused_and_nothing_lands() {
    let stage = Stage::new("episode-no-number");
    stage.holds("downloads/The.Court/The.Court.mkv");

    let refused = stage
        .import(&series(&stage, "episode", "The.Court"))
        .unwrap_err();

    assert_eq!(
        refused.to_string(),
        "could not determine the episode number"
    );
    assert!(stage.files("series").is_empty());
}

#[test]
fn an_episode_joins_the_folder_its_series_already_has() {
    let stage = stage("episode-home");
    let held = "series/La Cour/Season 2/La Cour - S02E01.mkv";
    stage.holds_episode(held, 2, 1);

    stage.import(&episode(&stage)).unwrap();

    assert_eq!(
        stage.files("series/La Cour/Season 2"),
        landed(&[
            ("La Cour - S02E01.mkv", held),
            ("The Court - S02E05 - WEBDL-1080p.mkv", VIDEO)
        ])
    );
}

#[test]
fn the_subtitles_beside_an_episode_land_under_its_new_name() {
    let stage = stage("episode-subtitles");
    let subtitle = VIDEO.replace(".mkv", ".en.srt");
    stage.holds(&subtitle);

    let paths = stage.import(&episode(&stage)).unwrap();

    assert_eq!(paths.len(), 1);
    assert_eq!(
        stage.files("series"),
        landed(&[
            (&FILED.replace(".mkv", ".en.srt"), &subtitle),
            (FILED, VIDEO)
        ])
    );
}

#[test]
fn an_upgraded_episode_replaces_the_copy_of_that_episode_only() {
    let stage = stage("episode-upgrade");
    let fourth = "The Court (2026)/Season 02/The Court - S02E04 - HDTV-720p.mkv";
    let fifth = "The Court (2026)/Season 02/The Court - S02E05 - HDTV-720p.mkv";
    stage
        .holds_episode(&format!("series/{fourth}"), 2, 4)
        .holds_episode(&format!("series/{fifth}"), 2, 5);
    let row = DownloadRow {
        upgrade: true,
        ..episode(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[(fourth, &format!("series/{fourth}")), (FILED, VIDEO)])
    );
}

#[test]
fn an_upgraded_episode_of_a_series_the_catalogue_lacks_still_lands() {
    let stage = stage("episode-unknown-series");
    let row = DownloadRow {
        upgrade: true,
        tmdb_id: 1,
        ..episode(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(stage.files("series"), landed(&[(FILED, VIDEO)]));
}
