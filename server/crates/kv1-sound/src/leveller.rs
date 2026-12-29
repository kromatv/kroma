use crate::room::{CINEMA, Gain, Place, STEREO};

const LOUDEST: f64 = 32_768.0;

/// How loud sound is held down, for a room where it may not be heard far.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Levels {
    /// What all of it is multiplied by before it is held down.
    pub before: f64,
    /// Above what level sound is held down, 1.0 being as loud as it can be.
    pub threshold: f64,
    /// How many times less it rises from there on.
    pub ratio: f64,
    /// How soon it is held down, in milliseconds.
    pub attack: f64,
    /// How soon it is let go again, in milliseconds.
    pub release: f64,
    /// How wide the bend around the threshold is.
    pub knee: f64,
    /// What all of it is multiplied by afterwards.
    pub gain: f64,
}

/// Sound held down as `Levels` say, the way `acompressor` of ffmpeg does, and kept
/// from being louder than it can be.
pub(crate) struct Leveller {
    curve: Curve,
    attack: f64,
    release: f64,
    before: f64,
    gain: f64,
    power: f64,
    ceiling: Ceiling,
}

/// Holds down what would be too loud for a sample, at once, and lets it go slowly.
struct Ceiling {
    loudest: f32,
    kept: f32,
}

impl Ceiling {
    // 1 dB under the loudest.
    const HIGHEST: f32 = 29_204.0;

    fn new(rate: u32) -> Self {
        const RELEASE: f32 = 0.08;
        Self {
            loudest: 0.0,
            kept: (-1.0 / (RELEASE * rate as f32)).exp(),
        }
    }

    #[inline(always)]
    fn hold(&mut self, all: &mut [f32]) {
        let now = all.iter().fold(0f32, |now, sample| now.max(sample.abs()));
        self.loudest = now.max(self.loudest * self.kept);
        if self.loudest > Self::HIGHEST {
            let less = Self::HIGHEST / self.loudest;
            all.iter_mut().for_each(|sample| *sample *= less);
        }
    }
}

struct Curve {
    slope: f64,
    threshold: f64,
    starts: f64,
    stops: f64,
    starts_at: f64,
    held_at_stop: f64,
}

impl Curve {
    fn of(levels: &Levels) -> Self {
        let bend = levels.knee.sqrt();
        let starts_at = levels.threshold / bend;
        let threshold = levels.threshold.ln();
        let stops = (levels.threshold * bend).ln();
        let slope = levels.ratio.recip();
        Self {
            slope,
            threshold,
            starts: starts_at.ln(),
            stops,
            starts_at: starts_at * starts_at,
            held_at_stop: (stops - threshold) * slope + threshold,
        }
    }

    // How much sound of `power` is multiplied by.
    fn held(&self, power: f64) -> f64 {
        if power <= self.starts_at {
            return 1.0;
        }
        let level = power.ln() * 0.5;
        let held = if level < self.stops {
            self.bent(level)
        } else {
            (level - self.threshold) * self.slope + self.threshold
        };
        (held - level).exp()
    }

    // The cubic that leaves the untouched line and joins the held one smoothly.
    fn bent(&self, level: f64) -> f64 {
        let width = self.stops - self.starts;
        let at = (level - self.starts) / width;
        let (from, to) = (self.starts, self.held_at_stop);
        let (leaving, joining) = (width, self.slope * width);
        let square = 3.0 * (to - from) - 2.0 * leaving - joining;
        let cube = 2.0 * (from - to) + leaving + joining;
        from + at * (leaving + at * (square + at * cube))
    }
}

impl Leveller {
    pub(crate) fn new(rate: u32, levels: &Levels) -> Self {
        let within = |milliseconds: f64| (4000.0 / (milliseconds * f64::from(rate))).min(1.0);
        Self {
            curve: Curve::of(levels),
            attack: within(levels.attack),
            release: within(levels.release),
            before: levels.before,
            gain: levels.before * levels.gain,
            power: 0.0,
            ceiling: Ceiling::new(rate),
        }
    }

    /// Holds down `sound`, a sample for each speaker after another, as loud as 16
    /// bits can be. All of them are held down alike, by how loud they would be on
    /// two.
    pub(crate) fn level<const SPEAKERS: usize>(&mut self, sound: &mut [f32]) {
        let gains = in_two::<SPEAKERS>();
        for all in sound.as_chunks_mut::<SPEAKERS>().0 {
            let side = |side: usize| -> f64 {
                let gains = gains.iter().map(|gain| f64::from(gain[side]));
                let sum = all.iter().zip(gains);
                sum.map(|(sample, gain)| f64::from(*sample) * gain).sum()
            };
            let heard = (side(0).abs() + side(1).abs()) * self.before / (2.0 * LOUDEST);
            let power = heard * heard;
            let pace = if power > self.power {
                self.attack
            } else {
                self.release
            };
            self.power += (power - self.power) * pace;
            let gain = (self.curve.held(self.power) * self.gain) as f32;
            all.iter_mut().for_each(|sample| *sample *= gain);
            self.ceiling.hold(all);
        }
    }
}

// How loud each speaker would be on two.
fn in_two<const SPEAKERS: usize>() -> [Gain<STEREO>; SPEAKERS] {
    use Place::{AroundLeft, AroundRight, Bass, Left, Middle, Right};
    const ALL: [Place; CINEMA] = [Left, Middle, Right, AroundLeft, AroundRight, Bass];
    std::array::from_fn(|speaker| match SPEAKERS {
        STEREO => [Left, Right][speaker].gain(),
        _ => ALL[speaker].gain(),
    })
}

#[cfg(test)]
mod tests;
