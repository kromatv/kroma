use super::stage::{Stage, landed, series};
use crate::points::torrents::DownloadRow;

const RELEASE: &str = "The.Court.S01.1080p.WEB-DL.x264-GRP";

fn downloaded(file: &str) -> String {
    format!("downloads/{RELEASE}/{file}.1080p.WEB-DL.x264-GRP.mkv")
}

fn filed(season: u32, episode: u32) -> String {
    format!(
        "The Court (2026)/Season {season:02}/The Court - S{season:02}E{episode:02} - WEBDL-1080p.mkv"
    )
}

fn stage(tag: &str, files: &[&str]) -> Stage {
    let stage = Stage::new(tag);
    for file in files {
        stage.holds(&downloaded(file));
    }
    stage
}

fn pack(stage: &Stage) -> DownloadRow {
    DownloadRow {
        season: Some(1),
        ..series(stage, "season", RELEASE)
    }
}

fn named_in_order(stage: &Stage, files: &[&str]) -> DownloadRow {
    DownloadRow {
        content_rel_paths: files
            .iter()
            .map(|file| format!("{file}.1080p.WEB-DL.x264-GRP.mkv"))
            .collect(),
        ..pack(stage)
    }
}

#[test]
fn a_season_pack_files_each_episode_in_the_order_the_download_names_them() {
    let files = ["The.Court.S01E02", "The.Court.S01E01"];
    let stage = stage("pack", &files);

    let paths = stage.import(&named_in_order(&stage, &files)).unwrap();

    let at = |episode| {
        stage
            .path("series")
            .join(filed(1, episode))
            .display()
            .to_string()
    };
    assert_eq!(paths, [at(2), at(1)]);
    assert_eq!(
        stage.files("series"),
        landed(&[
            (&filed(1, 1), &downloaded(files[1])),
            (&filed(1, 2), &downloaded(files[0]))
        ])
    );
}

#[test]
fn a_season_pack_leaves_out_the_other_seasons_and_the_unnumbered_files() {
    let stage = stage(
        "pack-mixed",
        &[
            "The.Court.S01E01",
            "The.Court.S02E01",
            "The.Court.Making.Of",
        ],
    );

    stage.import(&pack(&stage)).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[(&filed(1, 1), &downloaded("The.Court.S01E01"))])
    );
}

#[test]
fn a_pack_grabbed_for_no_season_files_every_season_it_holds() {
    let stage = stage("pack-all", &["The.Court.S01E01", "The.Court.S02E01"]);
    let row = DownloadRow {
        season: None,
        ..pack(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[
            (&filed(1, 1), &downloaded("The.Court.S01E01")),
            (&filed(2, 1), &downloaded("The.Court.S02E01"))
        ])
    );
}

#[test]
fn each_episode_of_a_pack_lands_with_its_own_subtitles() {
    let stage = stage("pack-subtitles", &["The.Court.S01E01", "The.Court.S01E02"]);
    let subtitle = downloaded("The.Court.S01E02").replace(".mkv", ".fr.srt");
    stage.holds(&subtitle);

    let paths = stage.import(&pack(&stage)).unwrap();

    assert_eq!(paths.len(), 2);
    assert_eq!(
        stage.files("series"),
        landed(&[
            (&filed(1, 1), &downloaded("The.Court.S01E01")),
            (&filed(1, 2).replace(".mkv", ".fr.srt"), &subtitle),
            (&filed(1, 2), &downloaded("The.Court.S01E02"))
        ])
    );
}

#[test]
fn a_pack_of_another_season_is_refused_by_naming_the_season_it_was_grabbed_for() {
    let stage = stage(
        "pack-other-season",
        &["The.Court.S02E01", "The.Court.Extra"],
    );

    let refused = stage.import(&pack(&stage)).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "season pack held no episode of season Some(1)"
    );
    assert!(stage.files("series").is_empty());
}

#[test]
fn a_pack_with_no_numbered_file_is_refused() {
    let stage = stage("pack-unnumbered", &["The.Court.Making.Of"]);

    let refused = stage.import(&pack(&stage)).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "season pack had no files with parsable episode numbers"
    );
}

const IN_TWO_PARTS: [&str; 2] = ["The.Court.S01E01.CD1", "The.Court.S01E01.CD2"];

fn second_file_of(season: u32, episode: u32) -> String {
    filed(season, episode).replace(".mkv", " (2).mkv")
}

#[test]
fn an_episode_a_pack_holds_in_two_files_lands_in_two_files() {
    let stage = stage("pack-parts", &IN_TWO_PARTS);
    let row = named_in_order(&stage, &IN_TWO_PARTS);

    let first = stage.import(&row).unwrap();
    let again = stage.import(&row).unwrap();

    assert_eq!(first, again);
    assert_eq!(
        stage.files("series"),
        landed(&[
            (&second_file_of(1, 1), &downloaded(IN_TWO_PARTS[1])),
            (&filed(1, 1), &downloaded(IN_TWO_PARTS[0]))
        ])
    );
}

#[test]
fn an_upgrade_in_two_files_replaces_the_old_file_once_and_keeps_both() {
    let stage = stage("pack-parts-upgrade", &IN_TWO_PARTS);
    stage.holds_episode(&format!("series/{}", filed(1, 1)), 1, 1);
    let row = DownloadRow {
        upgrade: true,
        ..named_in_order(&stage, &IN_TWO_PARTS)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[
            (&second_file_of(1, 1), &downloaded(IN_TWO_PARTS[1])),
            (&filed(1, 1), &downloaded(IN_TWO_PARTS[0]))
        ])
    );
}

#[test]
fn an_upgraded_pack_replaces_the_episodes_it_holds_and_no_other() {
    let stage = stage("pack-upgrade", &["The.Court.S01E01", "The.Court.S01E02"]);
    let old = |episode: u32| {
        format!("The Court (2026)/Season 01/The Court - S01E{episode:02} - HDTV-720p.mkv")
    };
    for episode in 1..=3 {
        stage.holds_episode(&format!("series/{}", old(episode)), 1, episode);
    }
    let row = DownloadRow {
        upgrade: true,
        ..pack(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("series"),
        landed(&[
            (&filed(1, 1), &downloaded("The.Court.S01E01")),
            (&filed(1, 2), &downloaded("The.Court.S01E02")),
            (&old(3), &format!("series/{}", old(3)))
        ])
    );
}

#[test]
fn a_pack_that_fails_halfway_keeps_what_landed_and_every_file_it_was_to_replace() {
    let files = ["The.Court.S01E01", "The.Court.S02E01"];
    let stage = stage("pack-partial", &files);
    let old = "The Court (2026)/Season 01/The Court - S01E01 - HDTV-720p.mkv";
    stage
        .holds_episode(&format!("series/{old}"), 1, 1)
        .holds("series/The Court (2026)/Season 02");
    let row = DownloadRow {
        upgrade: true,
        season: None,
        ..named_in_order(&stage, &files)
    };

    let failed = stage.import(&row);

    assert!(failed.is_err());
    assert_eq!(
        stage.files("series/The Court (2026)/Season 01"),
        landed(&[
            (
                "The Court - S01E01 - HDTV-720p.mkv",
                &format!("series/{old}")
            ),
            (
                "The Court - S01E01 - WEBDL-1080p.mkv",
                &downloaded("The.Court.S01E01")
            )
        ])
    );
}
