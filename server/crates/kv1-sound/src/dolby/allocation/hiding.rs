use super::super::model::Model;
use super::BANDS;

// The bands in which loud sound hides less of what follows it.
const LOW: usize = 22;

/// What the sounds of lower bands leave hidden in the next one.
pub(super) struct Hiding<'a> {
    levels: &'a [i16; BANDS + 1],
    model: &'a Model,
    fast_gain: i32,
    is_bass: bool,
    fast: i32,
    slow: i32,
    // How much less a sound hides in the lowest bands.
    less: i32,
}

impl<'a> Hiding<'a> {
    /// `levels` are how loud each band is, with the gain of the channel and what
    /// its first band begins with.
    pub(super) fn new(
        (levels, fast_gain, (fast, slow)): (&'a [i16; BANDS + 1], i32, (i32, i32)),
        model: &'a Model,
        is_bass: bool,
    ) -> Self {
        const LEAST: i32 = 768;
        Self {
            levels,
            model,
            fast_gain,
            is_bass,
            fast: (fast << 8) + LEAST,
            slow: (slow << 8) + LEAST,
            less: 0,
        }
    }

    fn level(&self, band: usize) -> i32 {
        i32::from(self.levels[band])
    }

    /// The lowest bands, and which one comes after them.
    pub(super) fn low(&mut self, hidden: &mut [i32; BANDS], end: usize) -> usize {
        let mut band = 0;
        while band < 7 {
            self.lessen(band);
            self.fast = self.level(band) - self.fast_gain;
            self.slow = self.level(band) - self.model.slow_gain;
            hidden[band] = self.fast - self.less;
            band += 1;
            if band > 2 && !self.is_last(band - 1) && self.level(band - 1) <= self.level(band) {
                break;
            }
        }
        for (band, hidden) in hidden.iter_mut().enumerate().take(end.min(LOW)).skip(band) {
            self.lessen(band);
            self.fade(band);
            *hidden = (self.fast - self.less).max(self.slow);
        }
        band.max(end.min(LOW))
    }

    // Nothing is known above the last band of the bass.
    fn is_last(&self, band: usize) -> bool {
        self.is_bass && band == 6
    }

    fn lessen(&mut self, band: usize) {
        if self.is_last(band) {
            return;
        }
        let (here, next) = (self.level(band), self.level(band + 1));
        self.less = match band {
            20.. => (self.less - 128).max(0),
            _ if here + 256 == next => {
                if band < 7 {
                    384
                } else {
                    320
                }
            }
            _ if here > next => (self.less - 64).max(0),
            _ => self.less,
        };
    }

    fn fade(&mut self, band: usize) {
        let level = self.level(band);
        self.fast = (self.fast - self.model.fast_decay).max(level - self.fast_gain);
        self.slow = (self.slow - self.model.slow_decay).max(level - self.model.slow_gain);
    }

    /// The next band above them.
    pub(super) fn fades(&mut self, band: usize) -> i32 {
        self.fade(band);
        self.fast.max(self.slow)
    }
}
