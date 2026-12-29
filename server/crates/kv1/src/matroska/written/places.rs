use super::super::ebml::{child, children};
use super::entry::Entry;
use crate::bytes::{believed, number};

const POINT: u64 = 0xBB;
const PLACE: u64 = 0xB7;

/// Where a subtitle sits, by the index.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Place {
    pub(super) track: u64,
    /// Where its cluster begins in the file.
    pub(super) cluster: u64,
    /// How far into the content of the cluster it is, where the index says.
    pub(super) inside: Option<u64>,
    pub(super) time: i64,
    pub(super) lasting: Option<u64>,
}

/// Gives each of `entries` the places the index of the file names for it.
pub(super) fn of_each(entries: &mut [Entry], index: &[u8], segment: u64) {
    for (_, point) in children(index).filter(|(id, _)| *id == POINT) {
        let Some(time) = child(point, 0xB3).and_then(|time| i64::try_from(number(time)).ok())
        else {
            continue;
        };
        for (_, place) in children(point).filter(|(id, _)| *id == PLACE) {
            let track = child(place, 0xF7).map(number);
            let entry = entries.iter_mut().find(|entry| Some(entry.number) == track);
            let Some((entry, cluster)) = entry.zip(child(place, 0xF1).map(number)) else {
                continue;
            };
            entry.places.push(Place {
                track: entry.number,
                cluster: segment.saturating_add(cluster),
                inside: child(place, 0xF0).map(number),
                time: believed(time),
                lasting: child(place, 0xB2).map(number),
            });
        }
    }
    entries
        .iter_mut()
        .for_each(|entry| entry.places.sort_by_key(|place| place.time));
}
