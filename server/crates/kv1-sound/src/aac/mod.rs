//! AAC (low complexity). It is made in stereo and in one pass: how coarse each band
//! is coded is worked out from what is not heard, and never searched for. It is read
//! with every channel it has, as ISO/IEC 14496-3 tells it.

mod bands;
mod books;
mod channel;
mod decoder;
mod hearing;
mod highs;
mod lasting;
mod layout;
mod pace;
mod sections;
mod silence;
mod spectrum;
mod stream;
mod tables;
#[cfg(test)]
mod testing;
mod window;

use crate::writer::Writer;
use bands::{Bands, Layout};
use channel::Channel;
pub(crate) use decoder::Decoder;
use hearing::{Heard, energies};
pub use lasting::lasting;
use pace::Pace;
pub use silence::silent_aac;
use spectrum::Spectrum;
pub use stream::Stream;
use window::{Chooser, Window};

const LINES: usize = 1024;
/// How many samples of each channel a frame holds.
pub(crate) const SAMPLES: usize = LINES;
const SHORT: usize = 128;

/// How many samples come out later than they went in: the overlap and the block
/// that is looked at ahead.
pub(crate) const DELAY: u64 = 2 * LINES as u64;

pub(crate) struct Encoder {
    chooser: Chooser,
    spectrum: Spectrum,
    long: Bands,
    short: Bands,
    /// The block before, the one that is coded and the one that comes, of each
    /// side.
    sides: [Vec<f32>; 2],
    lines: [Vec<f32>; 2],
    channels: [Channel; 2],
    pace: Pace,
    out: Writer,
}

impl Encoder {
    pub(crate) fn new(rate: u32, kbps: f32) -> Self {
        let rate = rate as f32;
        Self {
            chooser: Chooser::default(),
            spectrum: Spectrum::new(),
            long: Bands::long(rate),
            short: Bands::short(rate),
            sides: [(); 2].map(|()| vec![0.0; 3 * LINES]),
            lines: [(); 2].map(|()| vec![0.0; LINES]),
            channels: Default::default(),
            pace: Pace::new(kbps * 1000.0 * LINES as f32 / rate),
            out: Writer::default(),
        }
    }

    /// The frame of 1024 `pairs` of samples, as loud as 16 bits can be. What it
    /// holds went in `DELAY` samples before.
    pub(crate) fn frame(&mut self, pairs: &[f32]) -> &[u8] {
        for (at, side) in self.sides.iter_mut().enumerate() {
            side.copy_within(LINES.., 0);
            let samples = pairs.iter().skip(at).step_by(2);
            side[2 * LINES..]
                .iter_mut()
                .zip(samples)
                .for_each(|(kept, sample)| *kept = *sample);
        }
        let next = self
            .sides
            .each_ref()
            .map(|side| &side[window::NEXT_SHORT - 1..][..=LINES]);
        let (window, groups) = self.chooser.choose(next);
        for (side, lines) in self.sides.iter().zip(&mut self.lines) {
            self.spectrum.of(window, &side[..2 * LINES], lines);
        }
        self.code(window, &groups);
        self.out.bytes()
    }

    fn code(&mut self, window: Window, groups: &[usize]) {
        let bands = if window == Window::Short {
            &self.short
        } else {
            &self.long
        };
        let layout = Layout { bands, groups };
        let lines = self.lines.each_ref().map(Vec::as_slice);
        let energies = energies(lines, &layout);
        for turn in 0..Pace::TURNS {
            let heard = Heard::of(&energies, &layout, self.pace.ease());
            for (at, channel) in self.channels.iter_mut().enumerate() {
                channel.quantize(at, lines, (&heard, &layout));
            }
            write_head(&mut self.out, window, (&layout, &heard));
            for channel in &mut self.channels {
                channel.write(&mut self.out, &layout);
            }
            self.out.put(END, 3);
            self.out.close();
            if self.pace.takes(self.out.bytes().len() * 8, turn) {
                break;
            }
        }
    }
}

const PAIR: u32 = 1;
const END: u32 = 7;

fn write_head(out: &mut Writer, window: Window, (layout, heard): (&Layout<'_>, &Heard)) {
    out.clear();
    out.put(PAIR, 3);
    out.put(0, 4);
    out.flag(true);
    write_shape(out, window, layout);
    let is_middle = &heard.is_middle[..layout.count()];
    let any = is_middle.contains(&true);
    out.put(u32::from(any), 2);
    if any {
        is_middle.iter().for_each(|is_middle| out.flag(*is_middle));
    }
}

fn write_shape(out: &mut Writer, window: Window, layout: &Layout<'_>) {
    let bands = layout.bands.spans.len() as u32;
    out.flag(false);
    out.put(window as u32, 2);
    out.flag(false);
    if window != Window::Short {
        out.put(bands, 6);
        return out.flag(false);
    }
    out.put(bands, 4);
    let goes_on = layout
        .groups
        .iter()
        .flat_map(|blocks| (0..*blocks).map(|block| block > 0));
    goes_on.skip(1).for_each(|goes_on| out.flag(goes_on));
}

#[cfg(test)]
mod tests;
