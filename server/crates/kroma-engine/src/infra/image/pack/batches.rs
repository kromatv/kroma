//! The small pictures the system keeps in the memory nobody uses, some at a
//! time.

use std::fs::File;
use std::io;
#[cfg(target_os = "linux")]
use std::num::NonZeroU64;
use std::path::Path;

#[cfg(target_os = "linux")]
use rustix::fs::{fadvise, Advice};

use super::super::sized::is_cut;
use super::{ends_of, locked, near_each_other, pack_of, FileExt as _, Pack, Place};

const PER_CALL: usize = 128 * 1024;

/// Pictures of the one file that holds the small ones side by side, in the
/// order they lie in it.
pub struct Batch(Vec<Place>);

/// The pictures of that one file `room` bytes are enough for, `each` to a
/// batch: those cut to a width, which every list draws, before the originals.
pub fn batches_within(data_dir: &Path, room: u64, each: usize) -> Vec<Batch> {
    let Some(pack) = pack_of(data_dir) else {
        return Vec::new();
    };
    let mut left = room;
    let fits = |place: &Place| {
        left.checked_sub(place.len as u64)
            .map(|after| left = after)
            .is_some()
    };
    let mut fitting: Vec<Place> = pack.cut_ones_first().into_iter().take_while(fits).collect();
    fitting.sort_unstable_by_key(|place| place.at);
    let batches = fitting.chunks(each.max(1));
    batches.map(|some| Batch(some.to_vec())).collect()
}

impl Batch {
    /// Has the system read the pictures it no longer holds, and waits for the
    /// disk. Those it still holds cost next to nothing and stay the first it
    /// gives up. Gives how many bytes the batch covers. Blocking.
    pub fn fetch(&self, data_dir: &Path) -> u64 {
        let Some(pack) = pack_of(data_dir) else {
            return 0;
        };
        let runs = near_each_other(&self.0);
        runs.iter().for_each(|run| pack.ask_for(run));
        let come = runs.iter().filter_map(|run| pack.wait_for(run).ok());
        come.sum()
    }
}

impl Pack {
    fn cut_ones_first(&self) -> Vec<Place> {
        let places = locked(&self.places);
        let there = places.iter().filter(|(_, place)| place.len > 0);
        let mut named: Vec<(bool, Place)> =
            there.map(|(name, place)| (!is_cut(name), *place)).collect();
        drop(places);
        named.sort_unstable_by_key(|(original, place)| (*original, place.at));
        named.into_iter().map(|(_, place)| place).collect()
    }

    fn ask_for(&self, run: &[Place]) {
        let (from, to) = ends_of(run);
        (from..to)
            .step_by(PER_CALL)
            .for_each(|at| will_need(&self.pictures, at));
    }

    fn wait_for(&self, run: &[Place]) -> io::Result<u64> {
        let (from, to) = ends_of(run);
        self.pictures
            .read_exact_at(&mut [0], to.saturating_sub(1))?;
        Ok(to - from)
    }
}

#[cfg(target_os = "linux")]
fn will_need(file: &File, at: u64) {
    let _ = fadvise(file, at, NonZeroU64::new(PER_CALL as u64), Advice::WillNeed);
}

#[cfg(not(target_os = "linux"))]
fn will_need(_file: &File, _at: u64) {}

#[cfg(test)]
mod tests;
