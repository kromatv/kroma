use crate::bits::Bits;

/// How a track cuts its high notes into bands and tells them, until it says otherwise.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(in crate::aac) struct Head {
    /// Whether how loud they are is told in steps of 3 dB, and not of 1.5.
    pub(super) is_coarse: bool,
    pub(super) cut: Cut,
    pub(super) limits: Limits,
}

/// What the bands are made from.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Cut {
    pub(super) first: u8,
    pub(super) last: u8,
    /// How many of the finest bands are left to the low notes.
    pub(super) skipped: u8,
    pub(super) scale: u8,
    pub(super) is_altered: bool,
    /// How many bands of noise there are in an octave.
    pub(super) noise: u8,
}

/// How much louder than the low notes the high ones may be made.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Limits {
    pub(super) bands: u8,
    pub(super) most: u8,
    pub(super) is_each_apart: bool,
    pub(super) is_sharp: bool,
}

impl Head {
    pub(super) fn read(bits: &mut Bits<'_>) -> Self {
        const UNUSED: usize = 2;
        let is_coarse = bits.flag();
        let [first, last, skipped] = [4, 4, 3].map(|width| bits.take(width) as u8);
        bits.skip(UNUSED);
        let (has_bands, has_limits) = (bits.flag(), bits.flag());
        let [scale, altered, noise] = if has_bands {
            [2, 1, 2].map(|width| bits.take(width) as u8)
        } else {
            [2, 1, 2]
        };
        Self {
            is_coarse,
            cut: Cut {
                first,
                last,
                skipped,
                scale,
                is_altered: altered == 1,
                noise,
            },
            limits: if has_limits {
                Limits::read(bits)
            } else {
                Limits::USUAL
            },
        }
    }
}

impl Limits {
    const USUAL: Self = Self {
        bands: 2,
        most: 2,
        is_each_apart: true,
        is_sharp: true,
    };

    fn read(bits: &mut Bits<'_>) -> Self {
        Self {
            bands: bits.take(2) as u8,
            most: bits.take(2) as u8,
            is_each_apart: bits.flag(),
            is_sharp: bits.flag(),
        }
    }
}

#[cfg(test)]
mod tests;
