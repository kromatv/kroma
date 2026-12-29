use super::Unread;
use crate::bytes::rescaled;
use crate::source::{Chosen, Opening};
use crate::track::{PICTURE, Sample, Track};
use crate::wanted::{Sound, Wanted};

/// The first samples of a film, on a clock that begins with it.
pub(super) struct First<'a> {
    pub(super) begins: i64,
    pub(super) samples: Vec<Sample>,
    held: &'a [u8],
}

impl<'a> First<'a> {
    pub(super) fn of(
        Opening {
            mut samples,
            begins,
        }: Opening,
        held: &'a [u8],
        chosen: &Chosen<'_>,
    ) -> Self {
        let begins = begins.max(0);
        for sample in &mut samples {
            sample.time -= since(begins, sample.of, chosen);
        }
        Self {
            begins,
            samples,
            held,
        }
    }

    pub(super) fn of_track(&self, of: usize) -> impl Iterator<Item = (i64, &'a [u8])> {
        let all = self.samples.iter().filter(move |sample| sample.of == of);
        all.filter_map(|sample| Some((sample.time, self.held.get(sample.range())?)))
    }

    pub(super) fn sounds(
        &self,
        chosen: &Chosen<'_>,
        asked: &[(usize, Wanted)],
    ) -> Result<Vec<Sound>, Unread> {
        let each = chosen.sounds.iter().zip(asked).zip(PICTURE + 1..);
        let sound = |((track, (_, wanted)), of): ((&&Track, &(usize, Wanted)), usize)| {
            let first: Vec<_> = self.of_track(of).collect();
            if first.is_empty() {
                return Err(Unread::Unknown("sound that begins late in the film"));
            }
            Sound::of((*track).clone(), *wanted, &first)
        };
        each.map(sound).collect()
    }
}

// `begins`, which is on the clock of the picture, on the one of the track at `of`.
pub(super) fn since(begins: i64, of: usize, chosen: &Chosen<'_>) -> i64 {
    let track = chosen.tracks().find(|(at, _)| *at == of);
    track.map_or(begins, |(_, track)| {
        rescaled(begins, (chosen.picture.scale, track.scale))
    })
}

// The most a picture is decoded ahead of its turn, by the first ones. The last
// few read may be shown after some that were not.
pub(super) fn wait(opening: &[Sample]) -> i64 {
    const UNSURE: usize = 16;
    let pictures = opening.iter().filter(|sample| sample.of == PICTURE);
    let decoded: Vec<i64> = pictures.map(|sample| sample.time).collect();
    let mut shown = decoded.clone();
    shown.sort_unstable();
    let sure = decoded.len().saturating_sub(UNSURE).max(1);
    let ahead = shown.iter().zip(&decoded).take(sure);
    ahead
        .map(|(shown, decoded)| shown - decoded)
        .max()
        .unwrap_or(0)
        .max(0)
}
