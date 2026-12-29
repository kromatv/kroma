use super::bank::Bank;
use super::frame::Frame;
use super::samples::{LONGEST, Mixed, Samples};
use super::{BANDS, CHANNELS};
use crate::room::Place::{self, AroundLeft, AroundRight, Bass, Behind, Left, Middle, Right};

/// How loud each channel is on each speaker.
type Gains<const SPEAKERS: usize> = [[f32; CHANNELS]; SPEAKERS];

/// Turns the bands of all channels into sound for each speaker. They are mixed
/// before they are put together, so that five channels cost no more than two where
/// only two are heard.
pub(super) struct Mixer<const SPEAKERS: usize> {
    banks: [Bank; SPEAKERS],
}

impl<const SPEAKERS: usize> Mixer<SPEAKERS> {
    pub(super) fn new() -> Self {
        Self {
            banks: std::array::from_fn(|_| Bank::new()),
        }
    }

    /// Adds `slots` of silence to `sound`.
    pub(super) fn silence(&mut self, slots: usize, sound: &mut Vec<f32>) {
        sound.resize(sound.len() + slots * SPEAKERS * BANDS, 0.0);
        self.banks.iter_mut().for_each(Bank::silence);
    }

    /// Adds the first `slots` of `samples` to `sound`, a sample for each speaker
    /// after another.
    pub(super) fn mix(
        &mut self,
        (frame, samples): (&Frame, &Samples),
        slots: usize,
        sound: &mut Vec<f32>,
    ) {
        let from = sound.len();
        sound.resize(from + slots * SPEAKERS * BANDS, 0.0);
        let (all, _) = sound[from..].as_chunks_mut::<SPEAKERS>();
        for (speaker, gains) in gains::<SPEAKERS>(frame).iter().enumerate() {
            let bands = bands(samples, gains);
            for (bands, all) in bands.iter().zip(all.as_chunks_mut::<BANDS>().0) {
                let heard = self.banks[speaker].put_together(bands, frame.is_exact);
                for (all, heard) in all.iter_mut().zip(heard) {
                    all[speaker] = heard;
                }
            }
        }
        if let Some(speaker) = speaker_of::<SPEAKERS>(Bass) {
            let heard = all.iter_mut().zip(samples.bass.sound());
            heard.for_each(|(all, heard)| all[speaker] = heard);
        }
    }
}

// The one speaker a channel is heard on, if there is such a one.
fn speaker_of<const SPEAKERS: usize>(place: Place) -> Option<usize> {
    place
        .gain::<SPEAKERS>()
        .iter()
        .position(|gain| *gain == 1.0)
}

// The bands of one speaker, slot by slot.
#[inline(always)]
fn bands(samples: &Samples, gains: &[f32; CHANNELS]) -> [[f32; BANDS]; LONGEST] {
    let mut bands = [[0f32; BANDS]; LONGEST];
    for band in 0..BANDS {
        let mut mixed: Mixed = [0.0; LONGEST];
        for (channel, gain) in gains.iter().enumerate().filter(|(_, gain)| **gain != 0.0) {
            samples.add((channel, band), *gain, &mut mixed);
        }
        for (slot, mixed) in bands.iter_mut().zip(mixed) {
            slot[band] = mixed;
        }
    }
    bands
}

// Where the channels of a layout are heard, but for the bass.
fn places(layout: usize) -> &'static [Place] {
    match layout {
        0 => &[Middle],
        5 => &[Middle, Left, Right],
        6 => &[Left, Right, Behind],
        7 => &[Middle, Left, Right, Behind],
        8 => &[Left, Right, AroundLeft, AroundRight],
        9 => &[Middle, Left, Right, AroundLeft, AroundRight],
        _ => &[Left, Right],
    }
}

// How loud each channel is on each speaker.
fn gains<const SPEAKERS: usize>(frame: &Frame) -> Gains<SPEAKERS> {
    const SUM_AND_DIFFERENCE: usize = 3;
    let places = places(frame.layout);
    let mut gains = [[0.0; CHANNELS]; SPEAKERS];
    for (channel, place) in places.iter().enumerate() {
        let gain = place.gain::<SPEAKERS>();
        let speakers = gains.iter_mut().zip(gain);
        speakers.for_each(|(speaker, gain)| speaker[channel] = gain);
    }
    let [front, back] = frame.is_joined;
    let is_joined = |place| match place {
        Left => front || frame.layout == SUM_AND_DIFFERENCE,
        AroundLeft => back,
        _ => false,
    };
    for (left, _) in places
        .iter()
        .enumerate()
        .filter(|(_, place)| is_joined(**place))
    {
        gains.iter_mut().for_each(|speaker| join(speaker, left));
    }
    gains
}

// A left channel and the right one after it that are held as what they have in
// common and what they do not.
fn join(speaker: &mut [f32; CHANNELS], left: usize) {
    let (one, other) = (speaker[left], speaker[left + 1]);
    (speaker[left], speaker[left + 1]) = (one + other, one - other);
}

#[cfg(test)]
mod tests;
