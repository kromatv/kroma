use kv1_sound::aac;

use super::Unread;
use crate::bytes::rescaled;
use crate::source::{Chosen, Opening, Source};
use crate::track::{Codec, PICTURE, Sample, Track};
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

    fn sounds(&self, chosen: &Chosen<'_>, asked: &[(usize, Wanted)]) -> Result<Vec<Sound>, Unread> {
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

// The sounds `asked` for as the `first` samples of the film say they are read, or as more
// of them do where those say too little.
pub(super) fn sounds(
    source: &Source,
    (first, chosen): (&First<'_>, &Chosen<'_>),
    asked: &[(usize, Wanted)],
) -> Result<Vec<Sound>, Unread> {
    const MORE: usize = 64;
    let sounds = first.sounds(chosen, asked);
    let mut each = chosen.sounds.iter().zip(asked);
    let goes_on = each.any(|(track, (_, wanted))| is_told_later(track, *wanted));
    if sounds.is_ok() || !goes_on {
        return sounds;
    }
    let mut buf = Vec::new();
    let opening = source.opening(chosen, (MORE, &mut buf))?;
    First::of(opening, &buf, chosen).sounds(chosen, asked)
}

// Whether the samples of the track may have to say how it is read.
fn is_told_later(track: &Track, wanted: Wanted) -> bool {
    let is_unsure = |stream: aac::Stream| !stream.is_known();
    wanted != Wanted::Kept
        && track.codec == Codec::Aac
        && aac::Stream::of(&track.config).is_some_and(is_unsure)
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
    let sure = decoded.len().saturating_sub(UNSURE);
    let ahead = shown.iter().zip(&decoded).take(sure);
    ahead
        .map(|(shown, decoded)| shown - decoded)
        .max()
        .unwrap_or(0)
        .max(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::track::testing::track;
    use kv1_sound::Form;

    const SOUND: usize = PICTURE + 1;

    fn at(of: usize, time: i64) -> Sample {
        Sample {
            of,
            time,
            is_key: false,
            at: 0,
            len: 0,
        }
    }

    fn pictures(times: &[i64]) -> Vec<Sample> {
        times.iter().map(|time| at(PICTURE, *time)).collect()
    }

    #[test]
    fn pictures_shown_as_they_are_decoded_wait_for_nothing() {
        assert_eq!(wait(&pictures(&[0, 40, 80, 120])), 0);
        assert_eq!(wait(&[]), 0);
    }

    #[test]
    fn a_picture_waits_as_long_as_it_is_decoded_ahead_of_its_turn() {
        let mut opening = pictures(&[0, 160, 80, 40, 120]);
        opening.extend(pictures(&[200; 16]));

        assert_eq!(wait(&opening), 80);
    }

    #[test]
    fn sound_does_not_have_the_pictures_wait() {
        let mut opening = pictures(&[0, 40, 80]);
        opening.insert(1, at(SOUND, 0));
        opening.extend(pictures(&[120; 16]));

        assert_eq!(wait(&opening), 0);
    }

    #[test]
    fn the_last_pictures_read_are_not_counted_on() {
        let mut opening = pictures(&[0, 40]);
        opening.extend(pictures(&[900; 15]));
        opening.push(at(PICTURE, 80));

        assert_eq!(wait(&opening), 0);
    }

    #[test]
    fn only_aac_that_is_read_and_says_too_little_is_looked_at_further() {
        const LOW_NOTES_ALONE: [u8; 2] = [0x13, 0x10];
        const ALL: [u8; 2] = [0x11, 0x90];
        let made = Wanted::from(Form::Stereo);
        let goes_on = |codec, config: [u8; 2], wanted| {
            let track = Track {
                config: config.to_vec(),
                ..track(codec)
            };
            is_told_later(&track, wanted)
        };

        assert!(goes_on(Codec::Aac, LOW_NOTES_ALONE, made));
        assert!(!goes_on(Codec::Aac, LOW_NOTES_ALONE, Wanted::Kept));
        assert!(!goes_on(Codec::Aac, ALL, made));
        assert!(!goes_on(Codec::Opus, LOW_NOTES_ALONE, made));
    }

    #[test]
    fn a_moment_is_told_on_the_clock_of_each_track() {
        let picture = Track {
            scale: 1000,
            ..track(Codec::H264)
        };
        let sound = Track {
            scale: 48_000,
            ..track(Codec::Ac3)
        };
        let chosen = Chosen {
            picture: &picture,
            sounds: vec![&sound],
        };

        assert_eq!(since(500, PICTURE, &chosen), 500);
        assert_eq!(since(500, SOUND, &chosen), 24_000);
    }
}
