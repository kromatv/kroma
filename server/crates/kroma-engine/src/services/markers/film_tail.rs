//! Where a film's credits start, read from its final stretch and its chapter
//! cut. The picture finds the credits as a roll of text on dark, or failing
//! that as the dark stretch the file ends on; a chapter the studio cut there
//! wins when the picture backs it, since it is exact to the frame.

use super::video::FrameStats;

const MIN_DARK: f32 = 0.6;
const MIN_TEXTURE: f32 = 0.002;
const MAX_TEXTURE: f32 = 0.35;
const MAX_TRAIL_S: usize = 120;
const MAX_GAP_S: usize = 8;
const MIN_TAIL_S: usize = 60;
const MIN_TAIL_TEXTURE: f32 = 0.2;

const AGREE_MS: u64 = 90_000;
const BACK_MS: u64 = 400_000;
const AHEAD_MS: u64 = 30_000;
const TITLED_AHEAD_MS: u64 = 300_000;
const OPENING_MS: u64 = 60_000;
const MIN_OPENING_DARK: f32 = 0.6;
const MIN_BETWEEN_DARK: f32 = 0.7;

/// One frame a second of a film's final stretch, from `start_ms` to the end
/// of the file at `end_ms`.
pub struct FilmTail {
    pub start_ms: u64,
    pub end_ms: u64,
    pub frames: Vec<FrameStats>,
}

/// A film's chapter layout as the credits are read against it: where every
/// chapter starts, the chapter titled as the credits, and the range the
/// chapters alone would give the credits.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ChapterCut {
    pub starts: Vec<u64>,
    pub titled: Option<(u64, u64)>,
    pub alone: Option<(u64, u64)>,
}

struct Anchored<'a> {
    tail: &'a FilmTail,
    anchor_ms: u64,
}

impl FilmTail {
    /// Where the picture alone puts the credits, in ms of the file.
    pub fn credits_ms(&self) -> Option<u64> {
        let at =
            super::video::credits_start(&self.frames).or_else(|| dark_tail_start(&self.frames))?;
        Some(self.start_ms + at as u64 * 1000)
    }

    /// The credits range for `cut` and the source it came from: a chapter the
    /// picture backs, else the picture, else the chapters alone.
    pub fn credits_with(&self, cut: &ChapterCut) -> Option<(u64, u64, &'static str)> {
        let Some(anchor_ms) = self.credits_ms() else {
            return cut.alone.map(|(s, e)| (s, e, "chapters"));
        };
        let read = Anchored {
            tail: self,
            anchor_ms,
        };
        if let Some((s, e)) = cut.titled.filter(|&(s, _)| read.backs_titled(s)) {
            return Some((s, e, "chapters"));
        }
        let start = cut
            .starts
            .iter()
            .copied()
            .filter(|&c| read.opens(c, AHEAD_MS))
            .max();
        Some(match start {
            Some(s) => (s, self.end_ms, "chapters"),
            None => (anchor_ms, self.end_ms, "video"),
        })
    }

    fn index(&self, ms: u64) -> usize {
        (ms.saturating_sub(self.start_ms) / 1000) as usize
    }

    fn dark_share(&self, from_ms: u64, to_ms: u64) -> f32 {
        let end = self.index(to_ms).min(self.frames.len());
        let span = &self.frames[self.index(from_ms).min(end)..end];
        if span.is_empty() {
            return 0.0;
        }
        span.iter().filter(|f| dark(f)).count() as f32 / span.len() as f32
    }
}

impl Anchored<'_> {
    fn backs_titled(&self, start_ms: u64) -> bool {
        start_ms.abs_diff(self.anchor_ms) <= AGREE_MS || self.opens(start_ms, TITLED_AHEAD_MS)
    }

    fn opens(&self, start_ms: u64, ahead_ms: u64) -> bool {
        let reach = self.anchor_ms.saturating_sub(BACK_MS)..=self.anchor_ms + ahead_ms;
        if start_ms < self.tail.start_ms || !reach.contains(&start_ms) {
            return false;
        }
        let opening = self.tail.dark_share(start_ms, start_ms + OPENING_MS);
        let before = self.anchor_ms.saturating_sub(start_ms);
        opening >= MIN_OPENING_DARK
            && (before <= AHEAD_MS
                || self.tail.dark_share(start_ms, self.anchor_ms) >= MIN_BETWEEN_DARK)
    }
}

fn dark(f: &FrameStats) -> bool {
    f.dark >= MIN_DARK
}

fn textured(f: &FrameStats) -> bool {
    dark(f) && (MIN_TEXTURE..=MAX_TEXTURE).contains(&f.edges)
}

fn dark_tail_start(frames: &[FrameStats]) -> Option<usize> {
    let last = frames.iter().rposition(dark)?;
    if frames.len() - 1 - last > MAX_TRAIL_S {
        return None;
    }
    let start = stretch_start(&frames[..=last]);
    let run = &frames[start..=last];
    let texture = run.iter().filter(|f| textured(f)).count() as f32;
    (run.len() >= MIN_TAIL_S && texture >= MIN_TAIL_TEXTURE * run.len() as f32).then_some(start)
}

fn stretch_start(frames: &[FrameStats]) -> usize {
    let mut start = frames.len().saturating_sub(1);
    let mut gap = 0usize;
    for (i, f) in frames.iter().enumerate().rev() {
        if dark(f) {
            start = i;
            gap = 0;
            continue;
        }
        gap += 1;
        if gap > MAX_GAP_S {
            break;
        }
    }
    start
}

#[cfg(test)]
mod tests;
