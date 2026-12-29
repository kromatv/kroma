//! The first four seconds of a film in half seconds, which ffmpeg writes beside
//! the segments. Those end at keyframes, often ten seconds apart, and are of no
//! use before their end; these end anywhere, so they are there sooner.

use std::collections::{BTreeMap, HashMap};
use std::sync::{Mutex, MutexGuard, PoisonError};

use tokio::sync::OnceCell;

use super::carried::Carried;
use super::cut::segments_of;
use super::excerpt::{excerpt, last_decoded};
use super::naming::{INIT, seg_index, seg_name};
use super::part::Part;
use super::shelf::Shelf;

pub(super) const DIR: &str = "prelude";
pub(super) const PIECE_SECONDS: f64 = 0.5;
pub(super) const PIECES: usize = 8;
// The last piece is whole once a picture past it is read, which may be decoded a
// little before it is shown.
const MARGIN: f64 = 0.6;

const NAMED: &str = "prelude_";
const REST: &str = ".rest.m4s";

pub(super) struct Prelude {
    pub(super) written: Carried,
    /// Its playlist, or `None` for a film shorter than it.
    pub(super) listed: OnceCell<Option<String>>,
    last: Mutex<BTreeMap<u64, Vec<(u32, u64)>>>,
}

impl Prelude {
    pub(super) fn beside(session: &Shelf) -> Self {
        Self {
            written: Carried::on(session.prelude()),
            listed: OnceCell::new(),
            last: Mutex::default(),
        }
    }

    /// The playlist ffmpeg wrote of it, empty until [`is_whole`].
    pub(super) fn playlist(&self) -> &str {
        self.listed
            .get()
            .and_then(Option::as_deref)
            .unwrap_or_default()
    }

    pub(super) async fn init(&self) -> Option<Vec<u8>> {
        let bytes = self.written.shelf.read(INIT).await?;
        Some(self.written.served(bytes, None, None).await)
    }

    pub(super) async fn piece(&self, idx: u64) -> Option<Vec<u8>> {
        let bytes = self.written.shelf.read(&seg_name(idx)).await?;
        let piece = self.written.served(bytes, Some(idx), None).await;
        self.last().insert(idx, last_decoded(&piece));
        Some(piece)
    }

    /// What `segment` holds past the last piece.
    pub(super) async fn rest_of(&self, segment: Vec<u8>) -> Vec<u8> {
        let last = self.last_decoded().await;
        excerpt(&segment, |moment| {
            last.get(&moment.track).is_none_or(|last| moment.at > *last)
        })
        .unwrap_or(segment)
    }

    async fn last_decoded(&self) -> HashMap<u32, u64> {
        for idx in 0..PIECES as u64 {
            let is_known = self.last().contains_key(&idx);
            if !is_known && self.piece(idx).await.is_none() {
                self.last().insert(idx, Vec::new());
            }
        }
        self.last().values().flatten().copied().collect()
    }

    fn last(&self) -> MutexGuard<'_, BTreeMap<u64, Vec<(u32, u64)>>> {
        self.last.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Where a prelude that begins at `start` or a little before is written up to.
pub(super) fn written_until(start: f64) -> f64 {
    start + PIECE_SECONDS * PIECES as f64 + MARGIN
}

/// Whether every piece is in the playlist ffmpeg has `written`.
pub(super) fn is_whole(written: &str) -> bool {
    segments_of(written).len() >= PIECES
}

/// The pieces in the playlist ffmpeg has `written`, each with how long it lasts.
pub(super) fn pieces(written: &str) -> Vec<(f64, String)> {
    segments_of(written)
        .iter()
        .take(PIECES)
        .map(|piece| (piece.seconds, piece.name.replacen("seg_", NAMED, 1)))
        .collect()
}

pub(super) fn piece_of(name: &str) -> Option<u64> {
    seg_index(&format!("seg_{}", name.strip_prefix(NAMED)?))
}

/// The name of `part` of what a segment holds past the prelude.
pub(super) fn rest_name(part: Part) -> String {
    part.name().replace(".m4s", REST)
}

pub(super) fn rest_named(name: &str) -> Option<Part> {
    Part::of_name(&format!("{}.m4s", name.strip_suffix(REST)?))
}

#[cfg(test)]
mod tests;
