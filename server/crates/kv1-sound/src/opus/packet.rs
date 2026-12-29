use std::ops::Range;

/// The most frames a packet has, all of them no longer than 120 ms.
const MOST: usize = 48;
const LONGEST: u32 = 5760;

/// What made the frames of a packet.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Mode {
    Speech,
    Both,
    Music,
}

/// Frames of sound that follow each other, all of a kind.
#[derive(Debug, PartialEq)]
pub(crate) struct Packet<'a> {
    pub(super) mode: Mode,
    /// How high the sound goes: up to 4, 6, 8, 12 or 20 kHz.
    pub(super) height: usize,
    /// How many samples a frame lasts at 48 kHz.
    pub(super) each: u32,
    pub(super) channels: usize,
    pub(super) frames: Vec<&'a [u8]>,
}

struct Rest<'a>(&'a [u8]);

impl<'a> Rest<'a> {
    fn byte(&mut self) -> Option<u8> {
        let (byte, rest) = self.0.split_first()?;
        self.0 = rest;
        Some(*byte)
    }

    fn size(&mut self) -> Option<usize> {
        match usize::from(self.byte()?) {
            size @ 0..252 => Some(size),
            size => Some(size + 4 * usize::from(self.byte()?)),
        }
    }

    fn take(&mut self, size: usize) -> Option<&'a [u8]> {
        let (taken, rest) = self.0.split_at_checked(size)?;
        self.0 = rest;
        Some(taken)
    }

    // What fills the packet is after its frames.
    fn drop_filling(&mut self) -> Option<()> {
        let mut filling = 0;
        loop {
            match self.byte()? {
                255 => filling += 254,
                more => {
                    let left = self.0.len().checked_sub(filling + usize::from(more))?;
                    self.0 = &self.0[..left];
                    return Some(());
                }
            }
        }
    }
}

impl<'a> Packet<'a> {
    /// The packet that `bytes` start with, and what is after it. One that others
    /// come after says where it ends.
    pub(crate) fn read(bytes: &'a [u8], says_end: bool) -> Option<(Self, &'a [u8])> {
        let mut rest = Rest(bytes);
        let kind = rest.byte()?;
        let sizes = Sizes::read(&mut rest, kind & 3, says_end)?;
        let frames: Option<Vec<_>> = sizes.0.iter().map(|size| rest.take(*size)).collect();
        let packet = Self::of(kind, frames?);
        let is_short = packet.lasting() <= LONGEST;
        is_short.then_some((packet, rest.0))
    }

    fn of(kind: u8, frames: Vec<&'a [u8]>) -> Self {
        let configuration = usize::from(kind >> 3);
        let length = configuration & 3;
        let (mode, height, lasting) = match configuration {
            0..12 => (
                Mode::Speech,
                configuration / 4,
                [480, 960, 1920, 2880][length],
            ),
            12..16 => (Mode::Both, 3 + (length >> 1), 480 << (length & 1)),
            _ => (
                Mode::Music,
                [0, 2, 3, 4][configuration / 4 - 4],
                120 << length,
            ),
        };
        Self {
            mode,
            height,
            each: lasting,
            channels: 1 + usize::from(kind >> 2 & 1),
            frames,
        }
    }

    /// How many samples it lasts at 48 kHz.
    pub(super) fn lasting(&self) -> u32 {
        self.each * self.frames.len() as u32
    }

    /// The bands of its frames that are made as music.
    pub(super) fn bands(&self) -> Range<usize> {
        let first = if self.mode == Mode::Music { 0 } else { 17 };
        first..[13, 17, 17, 19, 21][self.height]
    }
}

/// How long each frame of a packet is.
struct Sizes(Vec<usize>);

impl Sizes {
    fn read(rest: &mut Rest, code: u8, says_end: bool) -> Option<Self> {
        let (count, varies) = Self::count(rest, code)?;
        let others = if varies { count - 1 } else { 0 };
        let told = others + usize::from(says_end);
        let mut sizes = (0..told).map(|_| rest.size()).collect::<Option<Vec<_>>>()?;
        let last = match sizes.last().filter(|_| says_end) {
            Some(size) => *size,
            None => Self::share(rest, &sizes, count - told)?,
        };
        sizes.resize(count, last);
        Some(Self(sizes))
    }

    // How many frames there are, and whether each has a size of its own.
    fn count(rest: &mut Rest, code: u8) -> Option<(usize, bool)> {
        let (count, varies) = match code {
            0 => (1, false),
            1 => (2, false),
            2 => (2, true),
            _ => {
                let count = rest.byte()?;
                if count & 0x40 != 0 {
                    rest.drop_filling()?;
                }
                (usize::from(count & 0x3F), count & 0x80 != 0)
            }
        };
        (1..=MOST).contains(&count).then_some((count, varies))
    }

    // What each of the frames whose size is not told has of what is left.
    fn share(rest: &Rest, told: &[usize], sharing: usize) -> Option<usize> {
        let left = rest.0.len().checked_sub(told.iter().sum())?;
        left.is_multiple_of(sharing).then_some(left / sharing)
    }
}

#[cfg(test)]
mod tests;
