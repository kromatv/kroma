use super::books::{Book, books};
use super::frame::Frame;
use super::{BANDS, CHANNELS};
use crate::bits::Bits;

/// The deepest samples there are.
pub(super) const DEEPEST: usize = 26;
const LINEAR: usize = 5;
const FINE: usize = 6;

/// How the channels of a frame are coded.
pub(super) struct Coding {
    /// How many parts the frame is made of.
    pub(super) parts: usize,
    pub(super) channels: Vec<Channel>,
}

pub(super) struct Channel {
    pub(super) bands: usize,
    /// How many of them are held sample by sample. The others are one shape each.
    pub(super) sampled: usize,
    /// The channel it takes its higher bands from.
    pub(super) source: Option<usize>,
    pub(super) depths: Numbers,
    pub(super) changes: &'static Book,
    pub(super) scales: Scales,
    /// How samples of each depth are held, and what they are worth.
    pub(super) samples: [(Held, f32); DEEPEST + 1],
}

/// How a number is held.
#[derive(Clone, Copy)]
pub(super) enum Numbers {
    Coded(&'static Book),
    Plain(usize),
}

/// How the scale factors of a channel are held.
#[derive(Clone, Copy)]
pub(super) enum Scales {
    /// Each as how far it is from the one before.
    Coded(&'static Book),
    Coarse,
    Fine,
}

/// How eight samples of a band are held.
#[derive(Clone, Copy)]
pub(super) enum Held {
    Coded(&'static Book),
    /// Four at once.
    Together,
    Plain,
}

impl Scales {
    pub(super) fn of(choice: usize) -> Option<Self> {
        match choice {
            LINEAR => Some(Self::Coarse),
            FINE => Some(Self::Fine),
            _ => books().scales.get(choice).map(Self::Coded),
        }
    }
}

/// The numbers a frame tells of a channel, as they are.
#[derive(Clone, Copy)]
struct Told {
    bands: usize,
    sampled: usize,
    source: usize,
    changes: usize,
    scales: usize,
    depths: usize,
    samples: [(Held, f32); DEEPEST + 1],
}

impl Coding {
    /// `None` where it says what no stream may.
    pub(super) fn read(bits: &mut Bits<'_>, frame: &Frame) -> Option<Self> {
        let parts = bits.take(4) as usize + 1;
        let count = bits.take(3) as usize + 1;
        if count > CHANNELS {
            return None;
        }
        let mut told = vec![Told::default(); count];
        for (number, width) in Told::NUMBERS {
            for channel in &mut told {
                *number(channel) = bits.take(width) as usize;
            }
        }
        read_books(bits, &mut told);
        bits.skip(16 * usize::from(frame.is_checked));
        let channels = told.iter().map(|channel| channel.meant(count));
        Some(Self {
            parts,
            channels: channels.collect::<Option<_>>()?,
        })
    }
}

impl Default for Told {
    fn default() -> Self {
        Self {
            bands: 0,
            sampled: 0,
            source: 0,
            changes: 0,
            scales: 0,
            depths: 0,
            samples: [(Held::Plain, 1.0); DEEPEST + 1],
        }
    }
}

type Number = fn(&mut Told) -> &mut usize;

impl Told {
    /// The order they come in, each for all channels, and how many bits each has.
    const NUMBERS: [(Number, usize); 6] = [
        (|told| &mut told.bands, 5),
        (|told| &mut told.sampled, 5),
        (|told| &mut told.source, 3),
        (|told| &mut told.changes, 2),
        (|told| &mut told.scales, 3),
        (|told| &mut told.depths, 3),
    ];

    fn meant(&self, count: usize) -> Option<Channel> {
        let bands = self.bands + 2;
        (bands <= BANDS && self.source <= count).then_some(())?;
        Some(Channel {
            bands,
            sampled: self.sampled + 1,
            source: self.source.checked_sub(1),
            depths: match self.depths {
                LINEAR => Numbers::Plain(4),
                FINE => Numbers::Plain(5),
                choice => Numbers::Coded(books().depths.get(choice)?),
            },
            changes: &books().changes[self.changes],
            scales: Scales::of(self.scales)?,
            samples: self.samples,
        })
    }
}

// Which book samples of each depth come from, and then what those of a book are
// worth.
fn read_books(bits: &mut Bits<'_>, told: &mut [Told]) {
    const WIDTHS: [usize; 10] = [1, 2, 2, 2, 2, 3, 3, 3, 3, 3];
    const WORTH: [f32; 4] = [1.0, 1.125, 1.25, 1.4375];
    for (depth, width) in (1..).zip(WIDTHS) {
        for channel in &mut *told {
            channel.samples[depth].0 = held(depth, bits.take(width) as usize);
        }
    }
    for depth in 1..=WIDTHS.len() {
        for channel in &mut *told {
            if let (Held::Coded(_), worth) = &mut channel.samples[depth] {
                *worth = WORTH[bits.take(2) as usize];
            }
        }
    }
}

fn held(depth: usize, choice: usize) -> Held {
    const TOGETHER: usize = 7;
    match books().samples(depth, choice) {
        Some(book) => Held::Coded(book),
        None if depth <= TOGETHER => Held::Together,
        None => Held::Plain,
    }
}

impl Numbers {
    pub(super) fn read(self, bits: &mut Bits<'_>) -> usize {
        match self {
            Self::Coded(book) => book.read(bits) as usize,
            Self::Plain(width) => bits.take(width) as usize,
        }
    }
}

#[cfg(test)]
mod tests;
