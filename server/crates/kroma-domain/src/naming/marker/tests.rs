use super::*;

#[test]
fn sxxeyy_basic() {
    let m = find_marker("Show.S01E02").unwrap();
    assert_eq!((m.season, m.episode, m.episode_end), (1, 2, None));
    // The reported span exactly covers the marker text.
    assert_eq!(&"Show.S01E02"[m.start..m.end], "S01E02");
}

#[test]
fn multi_episode_dash_concatenated_and_bare() {
    let dash = find_marker("Show.S01E02-E03").unwrap();
    assert_eq!(
        (dash.season, dash.episode, dash.episode_end),
        (1, 2, Some(3))
    );
    // "S01E02E03" (no separator) still yields the second episode.
    let cat = find_marker("Show.S01E02E03").unwrap();
    assert_eq!(cat.episode_end, Some(3));
    // "S01E02-03": a bare trailing number after the dash.
    let bare = find_marker("Show.S01E02-03").unwrap();
    assert_eq!(bare.episode_end, Some(3));
}

#[test]
fn nxnn_form() {
    let m = find_marker("Firefly 1x02 The Train Job").unwrap();
    assert_eq!((m.season, m.episode, m.episode_end), (1, 2, None));
}

#[test]
fn resolution_is_not_a_marker() {
    // 1920x1080: season 1920 is out of the NxNN bound, so no marker.
    assert!(find_marker("Heat 1995 1920x1080").is_none());
}

#[test]
fn a_codec_after_the_sound_channels_is_not_a_marker() {
    for stem in ["Film.2019.DD5.1x264", "Film DDP 7.1x265", "Film.AAC2.0x264"] {
        assert_eq!(find_marker(stem), None, "{stem}");
    }
    for stem in ["Show.1x264", "Show.2019.1x264", "Show.S.5.1x05"] {
        assert!(find_marker(stem).is_some(), "{stem}");
    }
}

#[test]
fn implausible_season_rejected() {
    // s200e01: season 200 > 100 fails the plausibility guard.
    assert!(find_marker("Thing.S200E01").is_none());
}

#[test]
fn half_a_marker_is_not_a_marker() {
    assert!(find_marker("Show S01 Complete").is_none());
    assert!(find_marker("Kill Bill Vol 2").is_none());
    assert!(find_marker("Show 1x").is_none());
}

#[test]
fn no_marker_returns_none() {
    assert!(find_marker("The Matrix 1999").is_none());
}

#[test]
fn nxnn_rejected_after_alphanumeric() {
    // The digit run must sit at a boundary; "abc1x02" is part of a token.
    assert!(find_marker("abc1x02").is_none());
}

#[test]
fn a_separator_between_season_and_episode_still_reads_as_a_marker() {
    for stem in ["Show S01 E05 - Title", "Show.S01.E05", "Show_S01_E05"] {
        let m = find_marker(stem).unwrap();

        assert_eq!((m.season, m.episode), (1, 5), "{stem}");
    }
}

#[test]
fn a_season_past_one_hundred_reads_only_as_a_loose_marker() {
    let strict = find_marker("S211E06 - Title");
    let loose = find_loose_marker("S211E06 - Title", 1).unwrap();

    assert!(strict.is_none());
    assert_eq!((loose.season, loose.episode, loose.end), (211, 6, 7));
}

#[test]
fn an_absolute_episode_takes_the_season_it_is_given() {
    for (stem, end) in [
        ("Episode 259", 11),
        ("Ep. 259", 7),
        ("Ep259", 5),
        ("Show E12", 8),
    ] {
        let m = find_loose_marker(stem, 3).unwrap();

        assert_eq!((m.season, m.end), (3, end), "{stem}");
    }
    assert_eq!(find_loose_marker("Show E12", 3).unwrap().episode, 12);
}

#[test]
fn a_leading_number_is_the_episode() {
    let titled = find_loose_marker("215 - Episode Title", 2).unwrap();
    let bare = find_loose_marker("03", 1).unwrap();

    assert_eq!((titled.season, titled.episode), (2, 215));
    assert_eq!((titled.start, titled.end), (0, 3));
    assert_eq!(bare.episode, 3);
}

#[test]
fn a_name_without_an_episode_number_has_no_loose_marker() {
    for stem in [
        "Episode Title",
        "example.S03Es03",
        "1080p Title",
        "20240512 - News",
    ] {
        assert!(find_loose_marker(stem, 1).is_none(), "{stem}");
    }
}

fn read(stem: &str) -> Option<(u32, u32, Option<u32>, String)> {
    let m = find_marker(stem)?;
    Some((
        m.season,
        m.episode,
        m.episode_end,
        stem[m.end..].to_string(),
    ))
}

fn spans(stem: &str) -> Option<(u32, u32, String)> {
    read(stem).and_then(|(_, first, last, after)| Some((first, last?, after)))
}

#[test]
fn a_file_of_several_episodes_ends_on_the_last_of_them() {
    for stem in [
        "Show.S01E02-04.Title",
        "Show.S01E02-E04.Title",
        "Show.S01E02E03E04.Title",
        "Show.S01E02-E03-E04.Title",
        "Show.S01E02-03-04.Title",
        "Show.S01E02-S01E04.Title",
        "Show.S01E02.S01E03.S01E04.Title",
        "Show S01E02 S01E04.Title",
        "Show_S01E02_S01E04.Title",
        "Show.1x02-04.Title",
        "Show.1x02x03x04.Title",
        "Show.1x02-1x04.Title",
        "Show 1x02 1x04.Title",
    ] {
        assert_eq!(spans(stem), Some((2, 4, ".Title".into())), "{stem}");
    }
}

#[test]
fn an_episode_said_in_full_may_touch_what_follows() {
    for stem in ["Show.S01E02E03v2", "Show.S01E02-E03v2", "Show.1x02x03v2"] {
        assert_eq!(spans(stem), Some((2, 3, "v2".into())), "{stem}");
    }
}

#[test]
fn a_number_that_is_no_later_episode_is_left_after_the_marker() {
    for (stem, after) in [
        ("Show.S01E02-1080p", "-1080p"),
        ("Show.S01E02-10bit", "-10bit"),
        ("Show.S01E02-2019-WEB", "-2019-WEB"),
        ("Show.S01E02-02", "-02"),
        ("Show.S01E02-01", "-01"),
        ("Show.S01E02-S02E03", "-S02E03"),
        ("Show.S01E02-Extras", "-Extras"),
        ("Show.S01E02 E03", " E03"),
        ("Show.S01E02-", "-"),
        ("Show.1x02-2x03", "-2x03"),
        ("Show.1x02-720p", "-720p"),
    ] {
        assert_eq!(read(stem), Some((1, 2, None, after.into())), "{stem}");
    }
}

#[test]
fn a_file_holds_at_most_a_hundred_episodes() {
    assert_eq!(spans("Show.S01E01-100"), Some((1, 100, String::new())));
    assert_eq!(read("Show.S01E01-101"), Some((1, 1, None, "-101".into())));
}

#[test]
fn the_highest_season_and_episode_are_the_last_ones_read() {
    let marker = |stem: &str| find_marker(stem).map(|m| (m.season, m.episode));

    assert_eq!(marker("S100E9999"), Some((100, 9999)));
    assert_eq!(marker("S101E01"), None);
    assert_eq!(marker("S01E10000"), None);
    assert_eq!(marker("S01E99999999999"), None);
    assert_eq!(marker("50x9999"), Some((50, 9999)));
    assert_eq!(marker("51x01"), None);
    assert_eq!(marker("01x10000"), None);
}

#[test]
fn a_letter_with_no_number_is_no_marker() {
    for stem in ["Show SE02", "Show S01E", "Show S1", "Show x02", "s", "1x"] {
        assert_eq!(find_marker(stem), None, "{stem}");
    }
}

#[test]
fn a_loose_marker_takes_the_season_its_name_says_first() {
    let loose = |stem: &str| find_loose_marker(stem, 3).map(|m| (m.season, m.episode));

    assert_eq!(loose("S999E01"), Some((999, 1)));
    assert_eq!(loose("S1000E01"), None);
    assert_eq!(loose("Episode 9999"), Some((3, 9999)));
    assert_eq!(loose("Episode 10000"), None);
    assert_eq!(loose("9999"), Some((3, 9999)));
    assert_eq!(loose("10000"), None);
    assert_eq!(loose("0005 - Title"), Some((3, 5)));
    assert_eq!(loose("Recipe 12"), None);
}
