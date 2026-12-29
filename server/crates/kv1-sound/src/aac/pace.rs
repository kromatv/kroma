// The most bits a frame of two channels may take.
const MOST: usize = 12_000;
const FIRST: f32 = 4.0;
// How much is made up for in one frame, and over many.
const AT_ONCE: f32 = 0.05;
const IN_TIME: f32 = 0.1;

/// Keeps to a bitrate over many frames, by how much more than what goes unheard
/// each of them may change.
pub(super) struct Pace {
    ease: f32,
    target: f32,
    over: f32,
}

impl Pace {
    /// How often a frame that came out too large is tried.
    pub(super) const TURNS: u8 = 6;

    /// `target` is how many bits a frame takes on average.
    pub(super) fn new(target: f32) -> Self {
        Self {
            ease: FIRST,
            target,
            over: 0.0,
        }
    }

    pub(super) fn ease(&self) -> f32 {
        self.ease
    }

    /// Whether a frame of `bits` may stay as it is after `turn` others.
    pub(super) fn takes(&mut self, bits: usize, turn: u8) -> bool {
        if bits > MOST {
            self.ease *= 1.5 + f32::from(turn);
            return false;
        }
        let over = (bits as f32 / self.target - 1.0).clamp(-0.9, 2.0);
        self.over = self.over * 0.98 + over * 0.02;
        let ease = self.ease * (AT_ONCE * over + IN_TIME * self.over).exp();
        self.ease = ease.clamp(0.05, 1000.0);
        true
    }
}
