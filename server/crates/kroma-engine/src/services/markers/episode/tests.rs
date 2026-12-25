use super::*;

fn window(start_s: f64, len_s: f64) -> WindowFp {
    WindowFp {
        data: Vec::new(),
        window_start_s: start_s,
        len_s,
    }
}

fn pick(start_s: f32, end_s: f32) -> Pick {
    Pick {
        start_s,
        end_s,
        support: 3,
    }
}

#[test]
fn a_third_of_the_episode_is_searched_for_the_intro_up_to_fifteen_minutes() {
    let windows = (intro_window(1320.0), intro_window(3600.0));

    assert_eq!((windows.0.secs, windows.1.secs), (440, 900));
    assert!(!windows.0.from_end);
}

#[test]
fn the_credits_are_searched_in_the_last_nine_minutes_at_most() {
    let windows = (credits_window(1320.0), credits_window(3600.0));

    assert_eq!((windows.0.secs, windows.1.secs), (462, 540));
    assert!(windows.1.from_end);
}

#[test]
fn a_third_of_the_siblings_must_agree_and_never_fewer_than_one() {
    let supports = (
        intro_rules(600.0, 10).min_support,
        credits_rules(540.0, 2).min_support,
    );

    assert_eq!(supports, (3, 1));
}

#[test]
fn credits_are_at_least_fifteen_seconds_long() {
    assert_eq!(credits_rules(540.0, 10).min_len_s, 15.0);
}

#[test]
fn the_intro_is_where_the_shared_audio_lies_in_the_file() {
    let opening = window(0.0, 600.0);

    assert_eq!(intro_ms(pick(30.0, 90.5), &opening), (30_000, 90_500));
}

#[test]
fn credits_that_run_into_the_end_of_the_window_run_to_the_end_of_the_file() {
    let ending = window(2_000.0, 540.0);

    assert_eq!(
        credits_ms(pick(450.0, 535.0), &ending),
        (2_450_000, 2_540_000)
    );
}

#[test]
fn credits_followed_by_a_scene_end_where_the_shared_audio_ends() {
    let ending = window(2_000.0, 540.0);

    assert_eq!(
        credits_ms(pick(400.0, 480.0), &ending),
        (2_400_000, 2_480_000)
    );
}

fn heard(range: (u64, u64)) -> Option<Decision> {
    Some((range, "fingerprint"))
}

#[test]
fn the_shared_title_sequence_beats_an_intro_chapter_cut_at_a_nearby_scene() {
    let got = reconcile(
        MarkerKind::Intro,
        Some((152_000, 231_000)),
        heard((152_500, 250_300)),
    );

    assert_eq!(got, Some(((152_500, 250_300), "fingerprint")));
}

#[test]
fn an_intro_chapter_far_from_what_the_audio_found_gives_way_to_the_audio() {
    let got = reconcile(
        MarkerKind::Intro,
        Some((0, 60_000)),
        heard((180_000, 240_000)),
    );

    assert_eq!(got, Some(((180_000, 240_000), "fingerprint")));
}

#[test]
fn a_credits_chapter_wins_wherever_the_episode_showed_the_credits() {
    let got = reconcile(
        MarkerKind::Credits,
        Some((2_934_000, 3_006_800)),
        Some(((2_993_900, 3_006_800), "video")),
    );

    assert_eq!(got, Some(((2_934_000, 3_006_800), "chapters")));
}

#[test]
fn one_source_alone_is_kept_and_none_yields_nothing() {
    let got = (
        reconcile(MarkerKind::Intro, Some((0, 60_000)), None),
        reconcile(MarkerKind::Credits, None, heard((5_000, 60_000))),
        reconcile(MarkerKind::Intro, None, None),
    );

    assert_eq!(
        got,
        (
            Some(((0, 60_000), "chapters")),
            Some(((5_000, 60_000), "fingerprint")),
            None
        )
    );
}

#[test]
fn credits_the_audio_missed_or_heard_too_briefly_are_in_doubt() {
    let doubts = (
        credits_in_doubt(None),
        credits_in_doubt(Some((2_990_000, 3_003_000))),
        credits_in_doubt(Some((2_940_000, 3_003_000))),
    );

    assert_eq!(doubts, (true, true, false));
}

#[test]
fn the_picture_moves_the_start_back_when_the_audio_heard_only_the_end_of_the_roll() {
    let got = credits_with_picture(
        Some((2_994_000, 3_007_000)),
        Some((2_934_000, 3_007_000)),
        3_007_000,
    );

    assert_eq!(got, Some(((2_934_000, 3_007_000), "video")));
}

#[test]
fn the_picture_replaces_a_brief_match_far_from_the_roll_it_shows_at_the_end() {
    let got = credits_with_picture(
        Some((1_947_000, 1_964_000)),
        Some((2_155_000, 2_246_000)),
        2_246_000,
    );

    assert_eq!(got, Some(((2_155_000, 2_246_000), "video")));
}

#[test]
fn the_audio_stands_when_the_picture_agrees_or_sees_nothing() {
    let got = (
        credits_with_picture(
            Some((1_217_000, 1_240_000)),
            Some((1_218_000, 1_246_000)),
            1_303_000,
        ),
        credits_with_picture(Some((1_217_000, 1_240_000)), None, 1_303_000),
        credits_with_picture(None, Some((3_085_000, 3_163_000)), 3_163_000),
        credits_with_picture(None, None, 3_163_000),
    );

    assert_eq!(
        got,
        (
            Some(((1_217_000, 1_240_000), "fingerprint")),
            Some(((1_217_000, 1_240_000), "fingerprint")),
            Some(((3_085_000, 3_163_000), "video")),
            None
        )
    );
}

#[test]
fn a_season_of_six_asks_one_sibling_and_one_of_seven_asks_two() {
    assert_eq!([1, 4, 6, 7, 10].map(support), [1, 1, 1, 2, 3]);
}

#[test]
fn credits_that_stop_ten_seconds_short_run_to_the_end_and_eleven_do_not() {
    let window = window(1000.0, 200.0);

    assert_eq!(
        credits_ms(pick(100.0, 190.0), &window),
        (1_100_000, 1_200_000)
    );
    assert_eq!(
        credits_ms(pick(100.0, 189.0), &window),
        (1_100_000, 1_189_000)
    );
}

#[test]
fn half_a_minute_of_shared_audio_is_a_whole_roll() {
    assert!(credits_in_doubt(Some((0, 29_999))));
    assert!(!credits_in_doubt(Some((0, 30_000))));
}

#[test]
fn the_picture_wins_ten_seconds_earlier_or_thirty_seconds_elsewhere() {
    let source = |audio, picture| {
        credits_with_picture(Some(audio), Some(picture), 100_000)
            .unwrap()
            .1
    };
    let to_the_end = (80_000, 90_000);
    let short_of_it = (20_000, 89_999);

    assert_eq!(source(to_the_end, (69_999, 90_000)), "video");
    assert_eq!(source(to_the_end, (70_000, 90_000)), "fingerprint");
    assert_eq!(source(short_of_it, (50_001, 90_000)), "video");
    assert_eq!(source(short_of_it, (50_000, 90_000)), "fingerprint");
    assert_eq!(source(short_of_it, (50_001, 89_999)), "fingerprint");
}
