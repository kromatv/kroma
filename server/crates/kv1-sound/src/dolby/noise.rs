/// Noise as loud as a line that was given no bits may be.
pub(super) struct Noise(u32);

impl Default for Noise {
    fn default() -> Self {
        Self(0x0123_4567)
    }
}

impl Noise {
    pub(super) const LOUDEST: f32 = 0.707;

    #[inline(always)]
    pub(super) fn next(&mut self) -> f32 {
        const LARGEST: f32 = 2_147_483_648.0;
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0.cast_signed() as f32 * (Self::LOUDEST / LARGEST)
    }
}
