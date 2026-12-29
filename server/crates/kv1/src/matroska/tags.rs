use super::ebml::{child, children};
use crate::bytes::number;
use crate::track::{Kind, Track, Weight};

const TAG: u64 = 0x7373;
const TARGET: u64 = 0x63C0;
const TARGET_TRACK: u64 = 0x63C5;
const SAID: u64 = 0x67C8;
const NAME: u64 = 0x45A3;
const TEXT: u64 = 0x4487;
const TRACK_NUMBER: u64 = 0xD7;
const TRACK_NAME: u64 = 0x73C5;

/// What the program that wrote a file left in its tags about each track.
pub(super) struct Tags<'a> {
    pub(super) tags: &'a [u8],
    pub(super) tracks: &'a [u8],
}

impl<'a> Tags<'a> {
    /// How many seconds the track `number` lasts. The film itself lasts as long as
    /// the longest of its tracks, which may be one of subtitles.
    pub(super) fn lasting(&self, number: u64) -> Option<f64> {
        seconds(self.said(number, b"DURATION")?)
    }

    /// Tells each of `tracks` what its samples come to, unless that does not go
    /// with the `film` bytes they take together: a film cut by a program that
    /// leaves tags alone keeps those of the longer one.
    pub(super) fn weigh(&self, tracks: &mut [Track], film: u64) {
        const LEAST: f64 = 0.9;
        let weights: Vec<Option<Weight>> = tracks
            .iter()
            .map(|track| self.weight(track.number))
            .collect();
        let shown = tracks
            .iter()
            .zip(&weights)
            .filter(|(track, _)| track.kind != Kind::Neither);
        let together = shown
            .map(|(_, weight)| weight.map(|weight| weight.bytes))
            .sum::<Option<u64>>();
        if together.is_some_and(|bytes| bytes <= film && bytes as f64 >= film as f64 * LEAST) {
            tracks
                .iter_mut()
                .zip(weights)
                .for_each(|(track, weight)| track.weight = weight);
        }
    }

    fn weight(&self, number: u64) -> Option<Weight> {
        let count = |name| {
            std::str::from_utf8(self.said(number, name)?)
                .ok()?
                .parse()
                .ok()
        };
        Some(Weight {
            samples: count(b"NUMBER_OF_FRAMES")?,
            bytes: count(b"NUMBER_OF_BYTES")?,
        })
    }

    fn said(&self, number: u64, name: &[u8]) -> Option<&'a [u8]> {
        let of = self.unique(number)?;
        children(self.tags)
            .filter(|(id, tag)| *id == TAG && target(tag) == Some(of))
            .flat_map(|(_, tag)| children(tag).filter(|(id, _)| *id == SAID))
            .find(|(_, said)| child(said, NAME) == Some(name))
            .and_then(|(_, said)| child(said, TEXT))
            .map(|text| text.trim_ascii_end())
    }

    // The number the tags of a file name the track by.
    fn unique(&self, track: u64) -> Option<u64> {
        children(self.tracks)
            .find(|(_, entry)| child(entry, TRACK_NUMBER).map(number) == Some(track))
            .and_then(|(_, entry)| child(entry, TRACK_NAME).map(number))
    }
}

fn target(tag: &[u8]) -> Option<u64> {
    child(child(tag, TARGET)?, TARGET_TRACK).map(number)
}

// Hours, minutes and seconds, as in 01:59:48.250000000.
fn seconds(said: &[u8]) -> Option<f64> {
    let said = std::str::from_utf8(said).ok()?.trim_end_matches('\0');
    let mut parts = said.split(':').map(str::parse::<f64>);
    let (hours, minutes, seconds) = (parts.next()?, parts.next()?, parts.next()?);
    let seconds = hours.ok()? * 3600.0 + minutes.ok()? * 60.0 + seconds.ok()?;
    (seconds > 0.0).then_some(seconds)
}

#[cfg(test)]
mod tests;
