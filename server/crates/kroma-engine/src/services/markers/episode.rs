//! What an episode's intro and credits can be: the windows its audio is read
//! from, the shape each segment may have, and how the segment its season shares
//! and its chapter titles become one marker of each kind.

use super::season::{Pick, Rules};
use crate::model::MarkerKind;
use crate::services::fingerprint::{Window, WindowFp, abs_ms};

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
/// stands only when the season shares no title sequence with the episode.
pub fn reconcile(
    kind: MarkerKind,
    chapter: Option<(u64, u64)>,
    found: Option<Decision>,
) -> Option<Decision> {
    match (chapter, found) {
        (_, Some(f)) if kind == MarkerKind::Intro => Some(f),
        (Some(c), _) => Some((c, "chapters")),
        (None, f) => f,
    }
}

#[cfg(test)]
mod tests;
