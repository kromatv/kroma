//! Sounds to read, with what ffmpeg makes of them.

/// Values, and how many bits each takes.
pub(super) type Fields = Vec<(u32, u32)>;

/// Some samples of a track one after the other, and some of what is heard of it.
pub(super) struct Sound {
    pub(super) packets: &'static [u8],
    /// One sample in so many that ffmpeg makes of it for two speakers, in 16 bits.
    pub(super) by_ffmpeg: &'static [u8],
    pub(super) apart: usize,
}

impl Sound {
    pub(super) fn blocks(&self) -> Vec<&'static [u8]> {
        let mut blocks = Vec::new();
        let mut rest = self.packets;
        while let Some((length, more)) = rest.split_first_chunk::<2>() {
            let (block, more) = more.split_at(u16::from_be_bytes(*length).into());
            blocks.push(block);
            rest = more;
        }
        blocks
    }

    /// Fails where a sample of `heard` is not the one ffmpeg makes, but for the rounding.
    pub(super) fn assert_heard(&self, heard: &[[f32; 2]]) {
        let (expected, _) = self.by_ffmpeg.as_chunks::<4>();
        assert_eq!(heard.len().div_ceil(self.apart), expected.len());
        for (nth, (heard, [a, b, c, d])) in
            heard.iter().step_by(self.apart).zip(expected).enumerate()
        {
            let expected = [[*a, *b], [*c, *d]].map(|bytes| f32::from(i16::from_le_bytes(bytes)));
            let is_near = heard
                .iter()
                .zip(expected)
                .all(|(one, by)| (one - by).abs() < 1.2);
            assert!(
                is_near,
                "sample {}: {heard:?}, not {expected:?}",
                nth * self.apart
            );
        }
    }
}

/// A channel of noise so loud in its first two bands, and of nothing above.
pub(super) fn hisses(loud: u32) -> Fields {
    let shape = [(0, 1), (0, 2), (0, 1), (2, 6), (0, 1)];
    let bands = [(13, 4), (2, 5), (256 + loud, 9), (0, 1), (0, 3)];
    [&[(0, 3), (0, 4), (90, 8)], &shape[..], &bands].concat()
}
