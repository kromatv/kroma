mod moved;
mod smaller;

use std::ops::Range;

use crate::film::Film;
use crate::fragment::{Lines, Pictures, Runs, Shot, Sounds, head};
use crate::track::{PICTURE, Sample};
use crate::wanted::Sound;

const BRAND: &[u8; 24] = b"\0\0\0\x18stypmsdh\0\0\0\0msdhmsix";
/// Room for the head of a piece, which begins it.
pub(crate) const ROOM_FOR_HEADS: usize = 64 << 10;

/// What was read of a piece of film, ready to be written for a player.
pub(crate) struct Piece {
    pub(crate) read: Vec<u8>,
    pub(crate) sounds: Vec<Heard>,
    pictures: Vec<Sample>,
    // What the pictures are in, once they were made smaller.
    shrunk: Option<Vec<u8>>,
    // When each is decoded, and when the one after the last would be.
    decoded: Vec<i64>,
    // What is shown first of each and all those after it, and when the piece ends.
    begins: Vec<i64>,
}

/// The sound of a piece: when it begins, in samples, and where each of its own
/// samples is.
#[derive(Default)]
pub(crate) struct Heard {
    pub(crate) from: u64,
    pub(crate) step: u32,
    pub(crate) places: Vec<Range<usize>>,
    /// What the places are in, where it is not what was read.
    pub(crate) made: Option<Vec<u8>>,
}

/// Some of the pictures and of the sound of a piece.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Share {
    pub(crate) pictures: Range<usize>,
    pub(crate) sounds: Vec<Range<usize>>,
}

impl Piece {
    /// The piece `samples` make, which were read into `read`, before a picture
    /// shown at `next`. A picture is decoded `wait` before it is shown.
    pub(crate) fn new(read: Vec<u8>, samples: &[Sample], (next, wait): (Option<i64>, i64)) -> Self {
        let of = |of: usize| samples.iter().filter(move |sample| sample.of == of);
        let pictures: Vec<Sample> = of(PICTURE).copied().collect();
        let last = samples
            .iter()
            .map(|sample| sample.of)
            .max()
            .unwrap_or(PICTURE);
        let shown: Vec<i64> = pictures.iter().map(|sample| sample.time).collect();
        Self {
            decoded: decoded(&shown, (next, wait)),
            begins: begins(&shown, next),
            sounds: (PICTURE + 1..=last)
                .map(|sound| Heard::at(of(sound)))
                .collect(),
            pictures,
            shrunk: None,
            read,
        }
    }

    pub(crate) fn all(&self) -> Share {
        Share {
            pictures: 0..self.pictures.len(),
            sounds: self
                .sounds
                .iter()
                .map(|sound| 0..sound.places.len())
                .collect(),
        }
    }

    /// How long `share` lasts, on the clock of the picture.
    pub(crate) fn lasting(&self, share: &Share) -> i64 {
        let at = |index: usize| self.begins.get(index).copied().unwrap_or(0);
        at(share.pictures.end) - at(share.pictures.start)
    }

    /// The piece in shares, a new one at each picture that comes once `cut` ticks
    /// of the picture's clock or more were shown since the last. A tick of each
    /// sound is so many of them as `ticks` says.
    pub(crate) fn shares(&self, cut: i64, ticks: &[f64]) -> Vec<Share> {
        let mut starts = vec![0];
        for (index, time) in self.begins.iter().enumerate().take(self.pictures.len()) {
            let last = starts.last().and_then(|last| self.begins.get(*last));
            if last.is_some_and(|last| time - last >= cut) {
                starts.push(index);
            }
        }
        let heard = |sound: &Heard, (index, tick): (usize, f64)| match self.begins.get(index) {
            _ if index == 0 => 0,
            Some(time) if index < self.pictures.len() => sound.before(*time as f64 / tick),
            _ => sound.places.len(),
        };
        let sounds = || self.sounds.iter().zip(ticks);
        let ends = starts.iter().skip(1).copied().chain([self.pictures.len()]);
        let shares = starts.iter().zip(ends).map(|(from, to)| Share {
            pictures: *from..to,
            sounds: sounds()
                .map(|(sound, tick)| heard(sound, (*from, *tick))..heard(sound, (to, *tick)))
                .collect(),
        });
        shares.collect()
    }

    /// The fragment that holds `share` of the piece.
    pub(crate) fn written(&self, film: &Film, (sequence, share): (u32, &Share)) -> Vec<u8> {
        let mut written = BRAND.to_vec();
        self.write(film, (sequence, share, &[]), &mut written);
        written
    }

    /// The fragment that holds all of the piece, written over what was read of it
    /// where there is room, so that no piece is in memory twice.
    pub(crate) fn finished(mut self, film: &Film, sequence: u32) -> Vec<u8> {
        let all = self.all();
        let head = [&BRAND[..], &self.head(film, (sequence, &all, &[]))].concat();
        let prefix = &film.picture().prefix;
        if !self.leaves_room(head.len(), prefix.len()) {
            return self.written(film, (sequence, &all));
        }
        let mut sounds = Vec::new();
        self.put_sounds(film, &all, &mut sounds);
        self.read[..head.len()].copy_from_slice(&head);
        let mut at = head.len();
        for picture in &self.pictures {
            let begins = at + prefix.len();
            self.read[at..begins].copy_from_slice(prefix);
            self.read.copy_within(picture.range(), begins);
            at = begins + picture.len;
        }
        self.read.truncate(at);
        self.read.reserve_exact(sounds.len());
        self.read.extend(sounds);
        self.read
    }

    // Whether each picture, put after a head so long and the ones before it, comes
    // no later than where it was read.
    fn leaves_room(&self, head: usize, prefix: usize) -> bool {
        let mut at = head;
        let is_ahead = |picture: &Sample| {
            let begins = at + prefix;
            at = begins + picture.len;
            begins <= picture.at && picture.range().end <= self.read.len()
        };
        self.shrunk.is_none() && head <= self.read.len() && self.pictures.iter().all(is_ahead)
    }

    /// Writes the fragment that holds `share` of the piece and `texts`, each of
    /// them the lines it has in it and the bytes of them all.
    pub(crate) fn write(
        &self,
        film: &Film,
        (sequence, share, texts): (u32, &Share, &[(Lines, Vec<u8>)]),
        written: &mut Vec<u8>,
    ) {
        let lines: Vec<Lines> = texts.iter().map(|(lines, _)| lines.clone()).collect();
        written.reserve(self.read.len() + ROOM_FOR_HEADS);
        written.extend(self.head(film, (sequence, share, &lines)));
        let shown = self.pictures.get(share.pictures.clone());
        let places = shown.unwrap_or_default().iter().map(Sample::range);
        let bytes = self.shrunk.as_ref().unwrap_or(&self.read);
        put(written, &film.picture().prefix, (bytes, places));
        self.put_sounds(film, share, written);
        written.extend(texts.iter().flat_map(|(_, bytes)| bytes));
    }

    fn head(&self, film: &Film, (sequence, share, texts): (u32, &Share, &[Lines])) -> Vec<u8> {
        let sounds: Vec<Sounds> = self
            .heard(film, share)
            .map(|(sound, heard, share)| heard.sounds(&share, sound.prefix().len()))
            .collect();
        let runs = Runs {
            pictures: &self.shown(share, film.picture().prefix.len()),
            sounds: &sounds,
            texts,
        };
        head(sequence, &runs)
    }

    fn put_sounds(&self, film: &Film, share: &Share, written: &mut Vec<u8>) {
        for (sound, heard, share) in self.heard(film, share) {
            let places = heard.places.get(share).unwrap_or_default();
            let bytes = heard.made.as_ref().unwrap_or(&self.read);
            put(written, sound.prefix(), (bytes, places.iter().cloned()));
        }
    }

    fn heard<'a>(
        &'a self,
        film: &'a Film,
        share: &'a Share,
    ) -> impl Iterator<Item = (&'a Sound, &'a Heard, Range<usize>)> {
        let sounds = film.sounds().iter().zip(&self.sounds);
        let shares = sounds.zip(&share.sounds);
        shares.map(|((sound, heard), share)| (sound, heard, share.clone()))
    }

    fn shown(&self, share: &Share, prefix: usize) -> Pictures {
        let pictures = self
            .pictures
            .get(share.pictures.clone())
            .unwrap_or_default();
        let decoded = self.decoded.get(share.pictures.start..).unwrap_or_default();
        let each = pictures.iter().zip(decoded).map(|(sample, decoded)| Shot {
            decoded: *decoded,
            shown: sample.time,
            is_key: sample.is_key,
            len: (sample.len + prefix) as u32,
        });
        Pictures {
            each: each.collect(),
            until: decoded.get(pictures.len()).copied().unwrap_or(0),
        }
    }
}

fn put(
    written: &mut Vec<u8>,
    prefix: &[u8],
    (bytes, places): (&[u8], impl Iterator<Item = Range<usize>>),
) {
    for place in places {
        written.extend_from_slice(prefix);
        written.extend_from_slice(bytes.get(place).unwrap_or_default());
    }
}

impl Heard {
    fn at<'a>(samples: impl Iterator<Item = &'a Sample>) -> Self {
        Self {
            places: samples.map(Sample::range).collect(),
            ..Self::default()
        }
    }

    // How many of its blocks begin before `tick` of its clock.
    fn before(&self, tick: f64) -> usize {
        let blocks = (tick - self.from as f64) / f64::from(self.step.max(1));
        (blocks.max(0.0).ceil() as usize).min(self.places.len())
    }

    fn sounds(&self, share: &Range<usize>, prefix: usize) -> Sounds {
        let places = self.places.get(share.clone()).unwrap_or_default();
        Sounds {
            from: self.from + share.start as u64 * u64::from(self.step),
            step: self.step,
            sizes: places
                .iter()
                .map(|place| (place.len() + prefix) as u32)
                .collect(),
        }
    }
}

// When each of `shown` or one after it is shown, whichever is first, and when
// the last of them all stops being shown.
fn begins(shown: &[i64], next: Option<i64>) -> Vec<i64> {
    let mut order = shown.to_vec();
    order.sort_unstable();
    let ends = match *order.as_slice() {
        [.., before, last] => last + (last - before).max(1),
        [only] => only + 1,
        [] => 0,
    };
    let mut soonest = next.map_or(ends, |next| next.min(ends));
    let mut begins = vec![soonest];
    for time in shown.iter().rev() {
        soonest = soonest.min(*time);
        begins.push(soonest);
    }
    begins.reverse();
    begins
}

// A picture is decoded `wait` before the time its place in the order they are
// shown in gives, never after it is shown, and never before the film begins.
fn decoded(shown: &[i64], (next, wait): (Option<i64>, i64)) -> Vec<i64> {
    let mut order = shown.to_vec();
    order.sort_unstable();
    let latest = begins(shown, next);
    let until = latest.last().map_or(0, |ends| ends - wait);
    let each = order.iter().zip(&latest).enumerate();
    let mut decoded: Vec<i64> = each
        .map(|(index, (time, latest))| (time - wait).max(index as i64).min(*latest).max(0))
        .collect();
    decoded.push(until.max(decoded.last().map_or(0, |last| last + 1)));
    decoded
}

#[cfg(test)]
mod tests;
