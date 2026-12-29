const LOUDEST: f64 = 32_768.0;

/// How loud sound is held down, for a room where it may not be heard far.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Levels {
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

/// Stereo sound held down as `Levels` say, the way `acompressor` of ffmpeg does.
pub(crate) struct Leveller {
    curve: Curve,
    attack: f64,
    release: f64,
    gain: f64,
    power: f64,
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
            gain: levels.gain,
            power: 0.0,
        }
    }

    /// Holds down `sound`, a left and a right sample after another, as loud as 16
    /// bits can be.
    pub(crate) fn level(&mut self, sound: &mut [f32]) {
        for pair in sound.as_chunks_mut::<2>().0 {
            let heard = pair
                .iter()
                .map(|sample| f64::from(sample.abs()))
                .sum::<f64>()
                / (2.0 * LOUDEST);
            let power = heard * heard;
            let pace = if power > self.power {
                self.attack
            } else {
                self.release
            };
            self.power += (power - self.power) * pace;
            let gain = (self.curve.held(self.power) * self.gain) as f32;
            pair.iter_mut().for_each(|sample| *sample *= gain);
        }
    }
}

#[cfg(test)]
mod tests;
