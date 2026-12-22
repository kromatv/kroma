use super::*;

fn several(files: &[&str]) -> bool {
    let videos: Vec<&Path> = files.iter().map(Path::new).collect();
    names_several_episodes(&videos)
}

fn pack(season: Option<u32>, files: &[&str]) -> Result<Vec<(u32, u32)>> {
    let row = DownloadRow {
        season,
        ..Default::default()
    };
    let videos: Vec<&Path> = files.iter().map(Path::new).collect();
    let files = pack_episodes(&row, &videos)?;
    Ok(files
        .iter()
        .map(|file| (file.season, file.episode))
        .collect())
}

#[test]
fn two_files_of_different_episodes_name_several() {
    assert!(several(&["The.Court.S01E17.mkv", "The.Court.S01E18.mkv"]));
}

#[test]
fn files_that_glue_the_episode_word_name_several() {
    assert!(several(&[
        "The Court (2026) S01 EP17 TRUE WEB-DL - 1080p - AVC.mkv",
        "The Court (2026) S01 EP18 TRUE WEB-DL - 1080p - AVC.mkv",
    ]));
}

#[test]
fn an_unnumbered_extra_does_not_make_an_episode_several() {
    assert!(!several(&["The.Court.S01E17.mkv", "sample.mkv"]));
}

#[test]
fn an_episode_split_across_two_files_is_still_one() {
    assert!(!several(&[
        "The.Court.S01E17.CD1.mkv",
        "The.Court.S01E17.CD2.mkv"
    ]));
}

#[test]
fn what_an_episode_was_grabbed_for_wins_over_its_file_name() {
    let row = DownloadRow {
        season: Some(3),
        episodes: Some(vec![7, 8]),
        ..Default::default()
    };

    let file = single_episode(&row, Path::new("/d/The.Court.S02E05.1080p.mkv")).unwrap();

    assert_eq!((file.season, file.episode), (3, 7));
    assert_eq!(file.src, Path::new("/d/The.Court.S02E05.1080p.mkv"));
    assert_eq!(file.parsed.resolution, Some(kroma_scene::Res::R1080));
}

#[test]
fn an_episode_grabbed_for_no_number_takes_those_of_its_file_name() {
    let row = DownloadRow {
        episodes: Some(Vec::new()),
        ..Default::default()
    };

    let file = single_episode(&row, Path::new("The.Court.S02E05.mkv")).unwrap();

    assert_eq!((file.season, file.episode), (2, 5));
}

#[test]
fn an_episode_nothing_numbers_is_refused() {
    let refused = single_episode(&DownloadRow::default(), Path::new("The.Court.mkv"));

    assert!(refused.is_err());
}

#[test]
fn a_pack_keeps_the_episodes_of_the_season_it_was_grabbed_for() {
    let files = [
        "The.Court.S02E01.mkv",
        "The.Court.S01E02.mkv",
        "The.Court.Making.Of.mkv",
        "The.Court.S01E01.mkv",
    ];

    let kept = pack(Some(1), &files).unwrap();

    assert_eq!(kept, [(1, 2), (1, 1)]);
}

#[test]
fn a_pack_grabbed_for_no_season_keeps_every_numbered_file() {
    let files = ["The.Court.S02E01.mkv", "The.Court.S01E02.mkv"];

    let kept = pack(None, &files).unwrap();

    assert_eq!(kept, [(2, 1), (1, 2)]);
}
