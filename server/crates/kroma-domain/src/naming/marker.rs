//! Season/episode marker detection (`S01E02`, `s1e2`, `S01E02-E03`, `1x02`): the
//! cue that classifies a file as a TV episode.

use std::ops::Range;

const SEASONS: u32 = 100;
const LONG_RUN_SEASONS: u32 = 999;
// `1x02` is shaped like a resolution (`1920x1080`), so its season stays low.
const CROSSED_SEASONS: u32 = 50;
const EPISODES: u32 = 9999;
// `x264`, `x265`.
const CODECS: [u32; 2] = [264, 265];
// The most episodes one file holds: a number further on is a year or a size.
const TOGETHER: u32 = 99;

/// A season/episode marker found in a filename stem, plus the byte span it
/// occupies (so the caller can split the stem into show-vs-episode-title parts).
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Marker {
    pub(super) season: u32,
    pub(super) episode: u32,
    pub(super) episode_end: Option<u32>,
    pub(super) start: usize,
    pub(super) end: usize,
}

/// Find the first plausible season/episode marker in a filename stem.
pub(super) fn find_marker(stem: &str) -> Option<Marker> {
    let lower = stem.to_ascii_lowercase();
    let name = lower.as_bytes();
    let anywhere = 0..name.len();
    anywhere
        .clone()
        .find_map(|at| lettered(name, at, SEASONS))
        .or_else(|| anywhere.into_iter().find_map(|at| crossed(name, at)))
}

/// [`find_marker`] for a file known to be an episode, of `season` unless its
/// name says another: `S211E06`, `Episode 259` and a leading `215` count too.
pub(super) fn find_loose_marker(stem: &str, season: u32) -> Option<Marker> {
    let lower = stem.to_ascii_lowercase();
    let name = lower.as_bytes();
    let anywhere = 0..name.len();
    anywhere
        .clone()
        .find_map(|at| lettered(name, at, LONG_RUN_SEASONS))
        .or_else(|| {
            anywhere
                .into_iter()
                .find_map(|at| absolute(name, at, season))
        })
        .or_else(|| leading(name, season))
}

// `S01E02`, and `S01 E02`.
fn lettered(name: &[u8], at: usize, seasons: u32) -> Option<Marker> {
    let (season, end) = number(name, past(name, at, b's')?)?;
    let end = end + usize::from(matches!(name.get(end), Some(b' ' | b'.' | b'_')));
    let (episode, end) = number(name, past(name, end, b'e')?)?;
    if season > seasons {
        return None;
    }
    let first = Marker::read(season, episode, at..end)?;
    Some(first.with_the_next(name, b'e'))
}

// `1x02`.
fn crossed(name: &[u8], at: usize) -> Option<Marker> {
    let (season, end) = number(name, opening(name, at)?)?;
    let (episode, end) = number(name, past(name, end, b'x')?)?;
    if season > CROSSED_SEASONS || (CODECS.contains(&episode) && ends_the_channels(name, at)) {
        return None;
    }
    let first = Marker::read(season, episode, at..end)?;
    Some(first.with_the_next(name, b'x'))
}

// The `1` of `DD5.1x264`.
fn ends_the_channels(name: &[u8], at: usize) -> bool {
    match name[..at] {
        [.., before, channels, b'.'] => channels.is_ascii_digit() && !before.is_ascii_digit(),
        _ => false,
    }
}

// `Episode 259`, `Ep. 259`, `E12`.
fn absolute(name: &[u8], at: usize, season: u32) -> Option<Marker> {
    let word = &name[opening(name, at)?..];
    let letters = ["episode", "ep", "e"]
        .iter()
        .find(|letters| word.starts_with(letters.as_bytes()))?
        .len();
    let gap = word[letters..]
        .iter()
        .take_while(|c| matches!(c, b'.' | b' ' | b'_' | b'-'))
        .count();
    let (episode, end) = number(name, at + letters + gap)?;
    Marker::read(season, episode, at..end)
}

// `215 - Title`.
fn leading(name: &[u8], season: u32) -> Option<Marker> {
    let (episode, end) = number(name, 0)?;
    if name.get(end).is_some_and(u8::is_ascii_alphanumeric) {
        return None;
    }
    Marker::read(season, episode, 0..end)
}

impl Marker {
    fn read(season: u32, episode: u32, span: Range<usize>) -> Option<Self> {
        (episode <= EPISODES).then_some(Self {
            season,
            episode,
            episode_end: None,
            start: span.start,
            end: span.end,
        })
    }

    // The other episodes of the same file, as many as follow.
    fn with_the_next(mut self, name: &[u8], mark: u8) -> Self {
        while let Some((episode, end)) = self.next_episode(name, mark) {
            self.episode_end = Some(episode);
            self.end = end;
        }
        self
    }

    // `E03`, `-E03` or `-03`. The last takes a whole number: `-1080p` is none.
    fn next_episode(&self, name: &[u8], mark: u8) -> Option<(u32, usize)> {
        let dash = past(name, self.end, b'-');
        let marked = self
            .season_again(name, mark)
            .or_else(|| past(name, dash.unwrap_or(self.end), mark));
        let (episode, end) = number(name, marked.or(dash)?)?;
        let whole = marked.is_some() || !name.get(end).is_some_and(u8::is_ascii_alphanumeric);
        let last = self.episode_end.unwrap_or(self.episode);
        let follows = episode > last && episode - last <= TOGETHER;
        (follows && whole).then_some((episode, end))
    }

    // `S01E02-S01E03`, `1x02-1x03`: past the season said once more.
    fn season_again(&self, name: &[u8], mark: u8) -> Option<usize> {
        let joined = matches!(name.get(self.end), Some(b'-' | b' ' | b'.' | b'_'));
        let at = self.end + usize::from(joined);
        let at = if mark == b'e' {
            past(name, at, b's')?
        } else {
            at
        };
        let (season, end) = number(name, at)?;
        past(name, end, mark).filter(|_| season == self.season)
    }
}

fn past(name: &[u8], at: usize, letter: u8) -> Option<usize> {
    (name.get(at) == Some(&letter)).then_some(at + 1)
}

// `at`, when nothing of a longer word stands before it.
fn opening(name: &[u8], at: usize) -> Option<usize> {
    let within = at > 0 && name[at - 1].is_ascii_alphanumeric();
    (!within).then_some(at)
}

// The number that starts at `at`, and where it ends.
fn number(name: &[u8], at: usize) -> Option<(u32, usize)> {
    let digits = name[at..].iter().take_while(|c| c.is_ascii_digit()).count();
    let end = at + digits;
    let value = std::str::from_utf8(&name[at..end]).ok()?.parse().ok()?;
    Some((value, end))
}

#[cfg(test)]
mod tests;
