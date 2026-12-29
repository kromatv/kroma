use super::bands::{Bands, MOST, STEP};
use super::channel::{COUNT, LINES};
use super::frame::Frame;
use super::noise::Noise;
use super::tables::MADE_BANDS;
use crate::bits::Bits;

/// The line the first step begins at.
const FIRST: usize = 25;

/// High lines that are not sent: they are made of the ones under them and of
/// noise.
#[derive(Default)]
pub(super) struct Extension {
    is_on: bool,
    pub(super) is_made: [bool; COUNT],
    /// The first line that is copied, the first that is made and the end.
    from: usize,
    start: usize,
    end: usize,
    bands: Bands,
    /// How much of a copy and how much noise is in each band.
    copied: [[f32; MOST]; COUNT],
    noise: [[f32; MOST]; COUNT],
    is_told: [bool; COUNT],
}

impl Extension {
    pub(super) fn begin(&mut self) {
        self.is_told = [false; COUNT];
    }

    /// The first line that is made, where any is.
    pub(super) fn start(&self) -> Option<usize> {
        self.is_on.then_some(self.start)
    }

    /// `None` where the frame cannot be read.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (frame, is_first): (&Frame, bool),
    ) -> Option<()> {
        if !frame.is_enhanced {
            self.is_on = false;
            self.is_made = [false; COUNT];
        } else if is_first || bits.flag() {
            self.is_on = bits.flag();
            if self.is_on {
                self.change(bits, (frame, is_first))?;
            } else {
                self.is_made = [false; COUNT];
                self.is_told = [false; COUNT];
            }
        }
        if self.is_on {
            self.read_loudness(bits, frame);
        }
        Some(())
    }

    fn change(&mut self, bits: &mut Bits<'_>, (frame, is_first): (&Frame, bool)) -> Option<()> {
        const SINGLE: u32 = 1;
        // Further up only every other step can be the edge.
        let edge = |step: usize| if step > 7 { 2 * step - 7 } else { step };
        for channel in frame.full() {
            self.is_made[channel] = frame.layout == SINGLE || bits.flag();
        }
        self.from = bits.take(2) as usize * STEP + FIRST;
        let first = edge(bits.take(3) as usize + 2);
        let end = edge(bits.take(3) as usize + 5);
        self.start = first * STEP + FIRST;
        self.end = end * STEP + FIRST;
        self.is_on = false;
        let is_told = bits.flag();
        let usual = is_first.then_some(&MADE_BANDS[..]);
        self.bands.read(bits, first..end, (is_told, usual))?;
        self.is_on = true;
        Some(())
    }

    fn read_loudness(&mut self, bits: &mut Bits<'_>, frame: &Frame) {
        const FRACTIONS: u32 = 15;
        for channel in frame.full() {
            if !self.is_made[channel] {
                self.is_told[channel] = false;
                continue;
            }
            if self.is_told[channel] && !bits.flag() {
                continue;
            }
            self.is_told[channel] = true;
            let blend = bits.take(5) as f32 / 32.0;
            let all = bits.take(2) as i32 * 3;
            let mut line = self.start;
            for (band, size) in self.bands.sizes().iter().enumerate() {
                let middle = (line + size / 2) as f32 / self.end as f32;
                let noise = (middle - blend).clamp(0.0, 1.0);
                line += size;
                let (exponent, value) = (bits.take(4), bits.take(2));
                let value = if exponent == FRACTIONS {
                    2 * value
                } else {
                    value + 4
                };
                let loudness = value as f32 * 2f32.powi(2 - exponent as i32 - all);
                self.noise[channel][band] = (3.0 * noise).sqrt() * loudness;
                self.copied[channel][band] = (1.0 - noise).sqrt() * loudness;
            }
        }
    }

    /// Makes the high lines of `channel`, the edges of its bands `softened` by
    /// so much.
    pub(super) fn make(
        &self,
        channel: usize,
        lines: &mut [f32; LINES],
        (softened, noise): (Option<u32>, &mut Noise),
    ) {
        let begins_again = self.copy(lines);
        let loudness = self.loudness(lines);
        if let Some(softened) = softened {
            self.soften(lines, &begins_again, softened);
        }
        let mut from = self.start;
        for (band, size) in self.bands.sizes().iter().enumerate() {
            let copied = self.copied[channel][band];
            let added = self.noise[channel][band] * loudness[band] / Noise::LOUDEST;
            for line in &mut lines[from..from + size] {
                *line = *line * copied + noise.next() * added;
            }
            from += size;
        }
        lines[from..].fill(0.0);
    }

    // Tells the bands in which the copy begins again at its first line.
    fn copy(&self, lines: &mut [f32; LINES]) -> [bool; MOST] {
        let mut begins_again = [false; MOST];
        let (mut copied, mut made) = (self.from, self.start);
        for (band, size) in self.bands.sizes().iter().enumerate() {
            if copied + size > self.start {
                copied = self.from;
                begins_again[band] = true;
            }
            for _ in 0..*size {
                if copied == self.start {
                    copied = self.from;
                }
                lines[made] = lines[copied];
                (copied, made) = (copied + 1, made + 1);
            }
        }
        begins_again[0] = true;
        begins_again
    }

    fn loudness(&self, lines: &[f32; LINES]) -> [f32; MOST] {
        let mut loudness = [0f32; MOST];
        let mut from = self.start;
        for (loudness, size) in loudness.iter_mut().zip(self.bands.sizes()) {
            let squares: f32 = lines[from..from + size]
                .iter()
                .map(|line| line * line)
                .sum();
            *loudness = (squares / *size as f32).sqrt();
            from += size;
        }
        loudness
    }

    fn soften(&self, lines: &mut [f32; LINES], begins_again: &[bool; MOST], by: u32) {
        const AROUND: [i32; 5] = [1, 2, 3, 2, 1];
        let mut edge = self.start;
        for (size, begins_again) in self.bands.sizes().iter().zip(begins_again) {
            if *begins_again {
                for (line, times) in lines[edge - 2..].iter_mut().zip(AROUND) {
                    *line *= 2f32.powf(times as f32 * (by + 1) as f32 / -15.0);
                }
            }
            edge += size;
        }
    }
}

#[cfg(test)]
mod tests;
