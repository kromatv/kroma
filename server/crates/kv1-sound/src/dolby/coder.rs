//! Six channels made into AC-3, the sound every home cinema reads, at the most
//! bits it may have.

mod depths;
mod exponents;
mod head;
mod mantissas;
mod runs;
mod spectrum;

use depths::Depths;
use head::Speech;
use mantissas::Codes;
use spectrum::Spectrum;

use super::allocation::Allocation;
use super::channel::LINES;
use crate::writer::Writer;

const BLOCKS: usize = 6;
const BASS: usize = CHANNELS - 1;
/// How wide the channels are, in the steps of three lines a frame tells it in,
/// and the line that comes to at 20 kHz.
const WIDTH: u32 = 48;
const WIDEST: usize = 3 * WIDTH as usize + 73;
const WIDEST_BASS: usize = 7;

/// The left, the middle, the right, the two around and the bass.
pub(crate) const CHANNELS: usize = 6;
/// How many samples of each channel a frame holds.
pub(crate) const SAMPLES: usize = BLOCKS * LINES;
/// How many samples come out later than they went in.
pub(crate) const DELAY: u64 = LINES as u64;
/// The content of the `dac3` box of a track of these frames: 48 kHz, five channels
/// and a bass, 640 kb/s.
pub(crate) const CONFIG: [u8; 3] = [0x10, 0x3E, 0x40];

/// Makes frames for sound at 48 kHz, 640 kb/s of it.
pub(crate) struct Encoder {
    spectrum: Spectrum,
    voices: Vec<Voice>,
    depths: Depths,
    codes: Codes,
    writer: Writer,
    speech: Speech,
}

/// One channel over the blocks of a frame.
struct Voice {
    /// The line it ends before.
    end: usize,
    /// Its samples, after the last ones of the frame before.
    heard: [f32; LINES + SAMPLES],
    lines: [[f32; LINES]; BLOCKS],
    /// How many times each line is halved. Those of a run are in its first block.
    exponents: [[u8; LINES]; BLOCKS],
    /// How the exponents of each block come, 0 being the ones of before.
    strategies: [u8; BLOCKS],
    allocations: [Allocation; BLOCKS],
}

impl Voice {
    fn new(end: usize) -> Self {
        Self {
            end,
            heard: [0.0; LINES + SAMPLES],
            lines: [[0.0; LINES]; BLOCKS],
            exponents: [[0; LINES]; BLOCKS],
            strategies: [0; BLOCKS],
            allocations: std::array::from_fn(|_| Allocation::default()),
        }
    }

    fn hear(&mut self, samples: impl Iterator<Item = f32>) {
        self.heard.copy_within(SAMPLES.., 0);
        let heard = self.heard[LINES..].iter_mut();
        heard.zip(samples).for_each(|(heard, new)| *heard = new);
    }

    /// The block whose exponents each block has, and how it is coded.
    fn runs(&self) -> [usize; BLOCKS] {
        let mut first = 0;
        std::array::from_fn(|block| {
            if self.strategies[block] != 0 {
                first = block;
            }
            first
        })
    }
}

impl Encoder {
    /// `speech` is how loud it is in the sound, in LUFS, where that is known.
    pub(crate) fn new(speech: Option<f64>) -> Self {
        let full = (0..BASS).map(|_| Voice::new(WIDEST));
        Self {
            spectrum: Spectrum::new(),
            voices: full.chain([Voice::new(WIDEST_BASS)]).collect(),
            depths: Depths::default(),
            codes: Codes::default(),
            writer: Writer::default(),
            speech: Speech::of(speech),
        }
    }

    /// The frame of the next `SAMPLES` samples of each channel, one after another,
    /// as loud as 16 bits can be.
    pub(crate) fn frame(&mut self, sound: &[f32]) -> &[u8] {
        for (at, voice) in self.voices.iter_mut().enumerate() {
            voice.hear(sound.iter().skip(at).step_by(CHANNELS).copied());
            self.spectrum.read(voice);
            exponents::measure(voice);
            runs::choose(voice, at == BASS);
            exponents::share(voice);
        }
        self.depths.find(&mut self.voices);
        self.write();
        self.writer.bytes()
    }

    fn write(&mut self) {
        let writer = &mut self.writer;
        writer.clear();
        head::open(writer, self.speech);
        for block in 0..BLOCKS {
            head::begin(writer, block);
            exponents::write(writer, &self.voices, block);
            self.depths.write(writer, block);
            self.codes.write(writer, &self.voices, block);
        }
        head::close(writer);
    }
}

#[cfg(test)]
mod tests;
