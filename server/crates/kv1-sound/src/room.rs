use std::f32::consts::FRAC_1_SQRT_2;

/// How many speakers play all of a sound alone, in stereo, and in a home cinema.
pub(crate) const MONO: usize = 1;
pub(crate) const STEREO: usize = 2;
pub(crate) const CINEMA: usize = 6;

/// How loud a channel is heard on each speaker: the left and the right, or those
/// of a home cinema, which are the left, the middle, the right, the two around and
/// the bass.
pub(crate) type Gain<const SPEAKERS: usize> = [f32; SPEAKERS];

/// Where a channel is meant to be heard.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Place {
    Left,
    Middle,
    Right,
    AroundLeft,
    AroundRight,
    /// Further behind than those around, where there are both.
    FarLeft,
    FarRight,
    Behind,
    Bass,
}

pub(crate) const LESS: f32 = FRAC_1_SQRT_2;

// How loud each place is on two speakers and on six, in the order they are named.
const GAINS: [(Gain<STEREO>, Gain<CINEMA>); 9] = [
    ([1.0, 0.0], [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
    ([LESS, LESS], [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]),
    ([0.0, 1.0], [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
    ([LESS, 0.0], [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]),
    ([0.0, LESS], [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]),
    ([LESS, 0.0], [0.0, 0.0, 0.0, LESS, 0.0, 0.0]),
    ([0.0, LESS], [0.0, 0.0, 0.0, 0.0, LESS, 0.0]),
    ([0.5, 0.5], [0.0, 0.0, 0.0, LESS, LESS, 0.0]),
    ([0.0, 0.0], [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]),
];

impl Place {
    /// Two speakers have no use for the bass a film has beside its channels, and one
    /// plays what both of them do.
    pub(crate) fn gain<const SPEAKERS: usize>(self) -> Gain<SPEAKERS> {
        let (two, six) = &GAINS[self as usize];
        let one = [two.iter().sum::<f32>() * LESS];
        let all: &[f32] = match SPEAKERS {
            MONO => &one,
            STEREO => two,
            _ => six,
        };
        std::array::from_fn(|speaker| all.get(speaker).copied().unwrap_or(0.0))
    }
}

/// A sample of a channel, as a decoder makes it.
pub(crate) trait Sample: Copy {
    fn loud(self) -> f32;
}

impl Sample for i32 {
    fn loud(self) -> f32 {
        self as f32
    }
}

impl Sample for f32 {
    fn loud(self) -> f32 {
        self
    }
}

/// Puts `channels` after `sound`, a sample for each speaker after another. Each is
/// as loud as its gain says, times `loudness`.
pub(crate) fn mix<S: Sample, const SPEAKERS: usize>(
    channels: &[Vec<S>],
    (gains, loudness): (&[Gain<SPEAKERS>], f32),
    sound: &mut Vec<f32>,
) {
    let from = sound.len();
    let lasting = channels.first().map_or(0, Vec::len);
    sound.resize(from + SPEAKERS * lasting, 0.0);
    add(channels, (gains, loudness), &mut sound[from..]);
}

/// The same, over the sound that is there.
pub(crate) fn add<S: Sample, const SPEAKERS: usize>(
    channels: &[Vec<S>],
    (gains, loudness): (&[Gain<SPEAKERS>], f32),
    sound: &mut [f32],
) {
    let (all, _) = sound.as_chunks_mut::<SPEAKERS>();
    let heard = channels.iter().zip(gains);
    for (channel, gain) in heard.filter(|(_, gain)| **gain != [0.0; SPEAKERS]) {
        let gain = gain.map(|gain| gain * loudness);
        for (speakers, sample) in all.iter_mut().zip(channel) {
            for (speaker, gain) in speakers.iter_mut().zip(gain) {
                *speaker += sample.loud() * gain;
            }
        }
    }
}

#[cfg(test)]
mod tests;
