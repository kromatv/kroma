//! How much of a session's output is kept behind the people reading it.
//!
//! A remux only moves forward, so a segment deleted is a segment gone: the
//! window has to be measured from the SLOWEST reader, not the furthest ahead. A
//! player that prefetches minutes of buffer, and a second viewer further back on
//! the same key, both used to drag the cutoff past the trailing reader and 404
//! the segments it was about to play.

use std::sync::atomic::{AtomicU64, Ordering};

use super::cut::segments_of;
use super::naming::seg_index;

// History kept behind the slowest reader, so it bounds a backward seek rather
// than a buffer depth. In seconds of film: ffmpeg cuts where it finds a
// keyframe, so a count of segments would hold anything from one minute to ten.
const KEEP_BEHIND_SECONDS: f64 = 270.0;

pub(super) struct Window {
    // Lowest segment asked for since the last reap, i.e. the trailing edge of
    // what someone is actually reading. `u64::MAX` = nothing asked for yet.
    low: AtomicU64,
    pruned: AtomicU64,
}

impl Window {
    pub(super) const fn new() -> Self {
        Window {
            low: AtomicU64::new(u64::MAX),
            pruned: AtomicU64::new(0),
        }
    }

    /// Folds a request into the retention floor. `false` when the segment is
    /// already pruned, in which case the floor is left alone: an index from
    /// behind the prune mark would underflow the cutoff, hold the whole window
    /// open, and keep the session too fresh for anything to reclaim it.
    pub(super) fn note(&self, idx: u64) -> bool {
        if self.is_pruned(idx) {
            return false;
        }
        self.low.fetch_min(idx, Ordering::Relaxed);
        true
    }

    pub(super) fn is_pruned(&self, idx: u64) -> bool {
        idx < self.pruned.load(Ordering::Relaxed)
    }

    /// The slowest reader's place since the last time it was asked for, or
    /// `None` where nobody read, and then everything is kept rather than pruned
    /// against a stale mark.
    pub(super) fn floor(&self) -> Option<u64> {
        let floor = self.low.swap(u64::MAX, Ordering::Relaxed);
        (floor != u64::MAX).then_some(floor)
    }

    pub(super) fn prune(&self, cutoff: u64) {
        self.pruned.fetch_max(cutoff, Ordering::Relaxed);
    }
}

/// The first segment of `playlist` to keep for a reader at `floor`, or `None` to
/// keep everything.
pub(super) fn kept_from(playlist: &str, floor: u64) -> Option<u64> {
    let mut held = 0.0;
    segments_of(playlist)
        .iter()
        .rev()
        .filter_map(|segment| Some((seg_index(segment.name)?, segment.seconds)))
        .filter(|(idx, _)| *idx < floor)
        .find(|(_, seconds)| {
            held += seconds;
            held >= KEEP_BEHIND_SECONDS
        })
        .map(|(idx, _)| idx)
        .filter(|idx| *idx > 0)
}

#[cfg(test)]
mod tests {
    use std::fmt::Write;

    use super::*;

    fn window(low: Option<u64>) -> Window {
        let w = Window::new();
        if let Some(idx) = low {
            w.note(idx);
        }
        w
    }

    fn playlist(seconds: &[f64]) -> String {
        let mut text = String::from("#EXTM3U\n");
        for (idx, seconds) in seconds.iter().enumerate() {
            let _ = write!(text, "#EXTINF:{seconds:.6},\nseg_{idx:05}.m4s\n");
        }
        text
    }

    #[test]
    fn a_session_nobody_read_this_round_keeps_everything() {
        assert_eq!(window(None).floor(), None);
    }

    #[test]
    fn a_reader_further_ahead_does_not_move_the_floor_of_one_behind_it() {
        let w = window(Some(5));

        w.note(5_000);

        assert_eq!(w.floor(), Some(5));
    }

    #[test]
    fn what_is_kept_behind_a_reader_is_a_length_of_film() {
        let short = playlist(&[2.0; 400]);
        let long = playlist(&[10.0; 400]);

        assert_eq!(kept_from(&short, 300), Some(300 - 135));
        assert_eq!(kept_from(&long, 300), Some(300 - 27));
    }

    #[test]
    fn a_reader_near_the_beginning_keeps_everything() {
        let film = playlist(&[6.0; 400]);

        assert_eq!(kept_from(&film, 0), None);
        assert_eq!(kept_from(&film, 44), None);
        assert_eq!(kept_from(&film, 45), None);
        assert_eq!(kept_from(&film, 46), Some(1));
    }

    #[test]
    fn a_playlist_that_cannot_be_read_keeps_everything() {
        assert_eq!(kept_from("", 5_000), None);
    }

    #[test]
    fn a_request_for_a_pruned_segment_does_not_reopen_the_window() {
        let w = window(None);
        w.prune(100);

        assert!(!w.note(99), "a backward seek the reaper already deleted");
        assert_eq!(w.floor(), None);
        assert!(w.note(100));
        assert_eq!(w.floor(), Some(100));
    }

    #[test]
    fn a_later_round_never_brings_back_what_an_earlier_one_took() {
        let w = window(None);
        w.prune(100);

        w.prune(20);

        assert!(w.is_pruned(99));
        assert!(!w.is_pruned(100));
    }

    #[test]
    fn the_floor_resets_each_round_so_a_seek_back_is_not_pruned() {
        let w = window(Some(145));
        assert_eq!(w.floor(), Some(145));

        w.note(120);

        assert_eq!(w.floor(), Some(120));
    }
}
