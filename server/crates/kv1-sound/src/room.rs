use std::f32::consts::FRAC_1_SQRT_2;

/// How loud a channel goes into the left and the right.
pub(crate) type Gain = [f32; 2];

pub(crate) const LEFT: Gain = [1.0, 0.0];
pub(crate) const RIGHT: Gain = [0.0, 1.0];
pub(crate) const CENTER: Gain = [FRAC_1_SQRT_2; 2];
/// Two speakers have no use for the bass a film has beside its channels.
pub(crate) const BASS: Gain = [0.0; 2];
/// At the side or behind.
pub(crate) const AROUND_LEFT: Gain = [FRAC_1_SQRT_2, 0.0];
pub(crate) const AROUND_RIGHT: Gain = [0.0, FRAC_1_SQRT_2];
pub(crate) const BEHIND: Gain = [0.5; 2];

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

/// Puts `channels` after `sound`, a left and a right sample after another. Each is
/// as loud as its gain says, times `loudness`.
pub(crate) fn mix<S: Sample>(
    channels: &[Vec<S>],
    (gains, loudness): (&[Gain], f32),
    sound: &mut Vec<f32>,
) {
    let from = sound.len();
    let lasting = channels.first().map_or(0, Vec::len);
    sound.resize(from + 2 * lasting, 0.0);
    add(channels, (gains, loudness), &mut sound[from..]);
}

/// The same, over the sound that is there.
pub(crate) fn add<S: Sample>(
    channels: &[Vec<S>],
    (gains, loudness): (&[Gain], f32),
    sound: &mut [f32],
) {
    let (pairs, _) = sound.as_chunks_mut::<2>();
    for (channel, gain) in channels
        .iter()
        .zip(gains)
        .filter(|(_, gain)| **gain != BASS)
    {
        let [left, right] = gain.map(|gain| gain * loudness);
        for (pair, sample) in pairs.iter_mut().zip(channel) {
            pair[0] += sample.loud() * left;
            pair[1] += sample.loud() * right;
        }
    }
}

#[cfg(test)]
mod tests;
