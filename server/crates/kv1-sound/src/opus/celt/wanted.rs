use super::shape::Shape;
use super::tables::{BANDS, MOST};
use crate::opus::range::Packed;

const TILTS: [u8; 11] = [126, 124, 119, 109, 87, 41, 19, 9, 4, 2, 0];
const EVEN: i32 = 5;

/// What a frame asks for before its bits are shared among its bands.
pub(super) struct Wanted {
    /// What a band gets on top of its share, in eighths of a bit.
    pub(super) boosts: [i32; BANDS],
    /// The most each band can use.
    pub(super) most: [i32; BANDS],
    /// How much more the low bands get than the high ones, 5 for neither.
    pub(super) tilt: i32,
}

impl Wanted {
    pub(super) fn read(packed: &mut Packed, shape: &Shape) -> Self {
        let mut wanted = Self {
            boosts: [0; BANDS],
            most: std::array::from_fn(|band| most(shape, band)),
            tilt: EVEN,
        };
        let mut left = 8 * packed.bits();
        let mut rarity = 6;
        for band in shape.bands.clone() {
            let width = (shape.width(band) << shape.size) * shape.channels as i32;
            let step = (8 * width).min(width.max(48));
            let most = wanted.most[band];
            let boost = boost(packed, rarity, (step, most, &mut left));
            if boost > 0 {
                rarity = 2.max(rarity - 1);
            }
            wanted.boosts[band] = boost;
        }
        if packed.told_eighths() + 48 <= left {
            wanted.tilt = packed.one_of(&TILTS, 7) as i32;
        }
        wanted
    }
}

fn most(shape: &Shape, band: usize) -> i32 {
    let lines = (shape.width(band) << shape.size) * shape.channels as i32;
    ((i32::from(MOST[shape.size][shape.channels - 1][band]) + 64) * lines) >> 2
}

fn boost(packed: &mut Packed, rarity: u32, (step, most, left): (i32, i32, &mut i32)) -> i32 {
    let (mut boost, mut rarity) = (0, rarity);
    while packed.told_eighths() + 8 * (rarity as i32) < *left && boost < most && packed.bit(rarity)
    {
        boost += step;
        *left -= step;
        rarity = 1;
    }
    boost
}
