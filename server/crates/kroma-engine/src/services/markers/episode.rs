//! What an episode's intro and credits can be: the windows its audio is read
//! from, the shape each segment may have, and how the segment its season shares
//! and its chapter titles become one marker of each kind.

use super::fingerprint::{Window, WindowFp, abs_ms};
use super::season::{Pick, Rules};
use crate::model::MarkerKind;

const INTRO_SHARE: f64 = 1.0 / 3.0;
const INTRO_CAP_S: f64 = 900.0;
const CREDITS_SHARE: f64 = 0.35;
const CREDITS_CAP_S: f64 = 540.0;
const INTRO: Rules = Rules {
    min_len_s: 15.0,
    max_len_s: 125.0,
    latest_start_s: 0.0,
    min_support: 1,
};
const CREDITS: Rules = Rules {
    min_len_s: 15.0,
    max_len_s: CREDITS_CAP_S as f32,
    latest_start_s: 0.0,
    min_support: 1,
};
const RUNS_TO_END_S: f64 = 10.0;
const CHAPTER_AGREES_MS: u64 = 10_000;
const WHOLE_ROLL_MS: u64 = 30_000;
const RUNS_TO_END_MS: u64 = 10_000;
const PICTURE_EARLIER_MS: u64 = 10_000;
const PICTURE_ELSEWHERE_MS: u64 = 30_000;

/// A marker's bounds in ms of the file, and the source that found it.
pub type Decision = ((u64, u64), &'static str);

/// The opening of an episode of `duration_s` its intro is searched in.
pub fn intro_window(duration_s: f64) -> Window {
    window(duration_s, (INTRO_SHARE, INTRO_CAP_S), false)
}

/// The ending of an episode of `duration_s` its credits are searched in.
pub fn credits_window(duration_s: f64) -> Window {
    window(duration_s, (CREDITS_SHARE, CREDITS_CAP_S), true)
}

fn window(duration_s: f64, (share, cap_s): (f64, f64), from_end: bool) -> Window {
    Window {
        secs: (duration_s * share).min(cap_s).round() as u32,
        from_end,
        duration_s,
    }
}

/// The intro rules for a season of `episodes` read through windows of up to
/// `window_s`: a third of the siblings must share the segment.
pub fn intro_rules(window_s: f32, episodes: usize) -> Rules {
    season_rules(INTRO, window_s, episodes)
}

/// [`intro_rules`] for the credits.
pub fn credits_rules(window_s: f32, episodes: usize) -> Rules {
    season_rules(CREDITS, window_s, episodes)
}

fn season_rules(base: Rules, window_s: f32, episodes: usize) -> Rules {
    Rules {
        latest_start_s: window_s,
        min_support: support(episodes),
        ..base
    }
}

fn support(episodes: usize) -> usize {
    (episodes.saturating_sub(1) / 3).max(1)
}

/// Where the intro `pick` of `window` lies in the file, in ms.
pub fn intro_ms(pick: Pick, window: &WindowFp) -> (u64, u64) {
    (
        abs_ms(window.window_start_s, pick.start_s),
        abs_ms(window.window_start_s, pick.end_s),
    )
}

/// Where the credits `pick` of `window` lie in the file, in ms. Credits that
/// run into the end of the window run to the end of the file.
pub fn credits_ms(pick: Pick, window: &WindowFp) -> (u64, u64) {
    let end = if window.len_s - f64::from(pick.end_s) <= RUNS_TO_END_S {
        window.len_s as f32
    } else {
        pick.end_s
    };
    (
        abs_ms(window.window_start_s, pick.start_s),
        abs_ms(window.window_start_s, end),
    )
}

/// Whether the credits the audio found are worth checking against the
/// picture: none, or too short a stretch to be a whole roll.
pub fn credits_in_doubt(audio: Option<(u64, u64)>) -> bool {
    audio.is_none_or(|(start, end)| end - start < WHOLE_ROLL_MS)
}

/// The credits of an episode of `duration_ms` from its audio and, when it was
/// read, its picture. The picture wins when the audio found only the end of a
/// roll the picture starts earlier, or a stretch short of the end while the
/// picture rolls to it from elsewhere; otherwise the audio stands.
pub fn credits_with_picture(
    audio: Option<(u64, u64)>,
    picture: Option<(u64, u64)>,
    duration_ms: u64,
) -> Option<Decision> {
    match (audio, picture) {
        (Some(a), Some(p)) if picture_wins(a, p, duration_ms) => Some((p, "video")),
        (Some(a), _) => Some((a, "fingerprint")),
        (None, p) => p.map(|p| (p, "video")),
    }
}

fn picture_wins(audio: (u64, u64), picture: (u64, u64), duration_ms: u64) -> bool {
    let to_end = |(_, end): (u64, u64)| duration_ms.saturating_sub(end) <= RUNS_TO_END_MS;
    if to_end(audio) {
        return picture.0 + PICTURE_EARLIER_MS < audio.0;
    }
    to_end(picture) && audio.0.abs_diff(picture.0) > PICTURE_ELSEWHERE_MS
}

/// Chapters and what the episode itself showed together for a marker of
/// `kind`. A credits chapter is the authored bound and wins. An intro chapter
/// wins only when it starts near what the audio found; one that does not is a
/// stray title, and the audio wins.
pub fn reconcile(
    kind: MarkerKind,
    chapter: Option<(u64, u64)>,
    found: Option<Decision>,
) -> Option<Decision> {
    match (chapter, found) {
        (Some(c), Some(f))
            if kind == MarkerKind::Intro && c.0.abs_diff(f.0.0) > CHAPTER_AGREES_MS =>
        {
            Some(f)
        }
        (Some(c), _) => Some((c, "chapters")),
        (None, f) => f,
    }
}

#[cfg(test)]
mod tests {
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
    fn an_intro_chapter_near_the_audio_bound_is_the_authored_marker() {
        let got = reconcile(
            MarkerKind::Intro,
            Some((61_000, 120_000)),
            heard((58_000, 118_000)),
        );

        assert_eq!(got, Some(((61_000, 120_000), "chapters")));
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
}
