//! AAC (low complexity). It is made for two speakers or for the six of a room, in one
//! pass: how coarse each band is coded is worked out from what is not heard, and never
//! searched for. It is read with every channel it has, as ISO/IEC 14496-3 tells it.

mod bands;
mod books;
mod channel;
mod decoder;
mod hearing;
mod highs;
mod lasting;
mod layout;
mod pace;
mod part;
mod sections;
mod silence;
mod spectrum;
mod stream;
mod tables;
#[cfg(test)]
mod testing;
mod window;

use crate::room::{CINEMA, STEREO};
use crate::writer::Writer;
pub(crate) use decoder::Decoder;
pub use lasting::lasting;
use layout::usual;
use pace::Pace;
use part::Part;
pub use silence::silent_aac;
use spectrum::Spectrum;
pub use stream::Stream;

const LINES: usize = 1024;
/// How many samples of each channel a frame holds.
pub(crate) const SAMPLES: usize = LINES;
const SHORT: usize = 128;

/// How many samples come out later than they went in: the overlap and the block
/// that is looked at ahead.
pub(crate) const DELAY: u64 = 2 * LINES as u64;

// Where the speakers of each channel are, in the order a frame has them: the middle
// of a room comes before its left.
const OF_TWO: [usize; STEREO] = [0, 1];
const OF_A_ROOM: [usize; CINEMA] = [1, 0, 2, 3, 4, 5];

pub(crate) struct Encoder {
    parts: Vec<Part>,
    /// How many samples each moment has.
    speakers: usize,
    spectrum: Spectrum,
    pace: Pace,
    out: Writer,
}

impl Encoder {
    /// For `speakers` of them, two or those of a room, and `kbps` in all.
    pub(crate) fn new(rate: u32, speakers: usize, kbps: f32) -> Self {
        let rate = rate as f32;
        let mut order = if speakers == STEREO {
            &OF_TWO[..]
        } else {
            &OF_A_ROOM
        };
        let parts = usual(speakers).iter().map(|element| {
            let (own, others) = order.split_at(element.places.len());
            order = others;
            Part::new(element, own, rate)
        });
        Self {
            parts: parts.collect(),
            speakers,
            spectrum: Spectrum::new(),
            pace: Pace::new(kbps * 1000.0 * LINES as f32 / rate),
            out: Writer::default(),
        }
    }

    /// The frame of 1024 samples for each speaker, one of every speaker after another
    /// and as loud as 16 bits can be. What it holds went in `DELAY` samples before.
    pub(crate) fn frame(&mut self, samples: &[f32]) -> &[u8] {
        for part in &mut self.parts {
            part.hear(samples, self.speakers, &mut self.spectrum);
        }
        for turn in 0..Pace::TURNS {
            self.out.clear();
            let sizes = self.parts.iter_mut().map(|part| {
                let ease = self.pace.ease();
                part.write(&mut self.out, ease)
            });
            let fullest = sizes.max().unwrap_or_default();
            self.out.put(END, 3);
            self.out.close();
            if self.pace.takes((self.out.bits(), fullest), turn) {
                break;
            }
        }
        self.out.bytes()
    }
}

const END: u32 = 7;

#[cfg(test)]
mod tests;
