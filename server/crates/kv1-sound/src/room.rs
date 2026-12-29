use std::f32::consts::FRAC_1_SQRT_2;

/// How many there are for sound in stereo, and for that of a home cinema.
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

impl Place {
    /// Two speakers have no use for the bass a film has beside its channels.
    pub(crate) fn gain<const SPEAKERS: usize>(self) -> Gain<SPEAKERS> {
        const LESS: f32 = FRAC_1_SQRT_2;
        let (two, six): (Gain<STEREO>, Gain<CINEMA>) = match self {
            Self::Left => ([1.0, 0.0], [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
            Self::Middle => ([LESS; 2], [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]),
            Self::Right => ([0.0, 1.0], [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
            Self::AroundLeft => ([LESS, 0.0], [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]),
            Self::AroundRight => ([0.0, LESS], [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]),
            Self::FarLeft => ([LESS, 0.0], [0.0, 0.0, 0.0, LESS, 0.0, 0.0]),
            Self::FarRight => ([0.0, LESS], [0.0, 0.0, 0.0, 0.0, LESS, 0.0]),
            Self::Behind => ([0.5; 2], [0.0, 0.0, 0.0, LESS, LESS, 0.0]),
            Self::Bass => ([0.0; 2], [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]),
        };
        let all: &[f32] = if SPEAKERS == STEREO { &two } else { &six };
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
