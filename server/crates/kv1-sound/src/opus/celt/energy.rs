use super::changes::CHANGES;
use super::shape::Shape;
use super::tables::BANDS;
use crate::opus::range::Packed;

/// The finest a band's loudness is told, in bits.
pub(super) const FINEST: i32 = 8;
const LOWEST: f32 = -9.0;
const FEW: [u8; 3] = [2, 1, 0];

// How much of the loudness before stays, and how much less of a change the band
// after it takes, for each length of a frame.
const KEPT: [f32; 4] = [0.898_437_5, 0.796_875, 0.648_437_5, 0.5];
const PASSED: [f32; 4] = [0.920_013_4, 0.679_992_7, 0.369_995_12, 0.200_012_2];
const PASSED_ALONE: f32 = 0.149_993_9;

/// How loud each band of two channels is, as a power of two beside the usual.
pub(super) type Levels = [[f32; BANDS]; 2];

/// Reads the loudness of each band to the nearest doubling, from that of the
/// frame before, or from nothing for a frame that stands alone.
pub(super) fn read(packed: &mut Packed, shape: &Shape, levels: &mut Levels) {
    let is_alone = packed.told() + 3 <= packed.bits() && packed.bit(3);
    let changes = &CHANGES[shape.size][usize::from(is_alone)];
    let (kept, passed) = match is_alone {
        true => (0.0, PASSED_ALONE),
        false => (KEPT[shape.size], PASSED[shape.size]),
    };
    let mut below = [0.0; 2];
    for band in shape.bands.clone() {
        for (levels, below) in levels.iter_mut().zip(&mut below).take(shape.channels) {
            let change = change(packed, changes[band]) as f32;
            levels[band] = kept * levels[band].max(LOWEST) + *below + change;
            *below += change - passed * change;
        }
    }
}

fn change(packed: &mut Packed, [none, fading]: [u8; 2]) -> i32 {
    match packed.bits() - packed.told() {
        15.. => spread(packed, u32::from(none) << 7, u32::from(fading) << 6),
        2.. => match packed.one_of(&FEW, 2) {
            0 => 0,
            1 => -1,
            _ => 1,
        },
        1 => -i32::from(packed.bit(1)),
        _ => -1,
    }
}

// A change is the less likely the greater it is, until all are as unlikely.
fn spread(packed: &mut Packed, none: u32, fading: u32) -> i32 {
    const ALL: u32 = 1 << 15;
    let place = packed.place(ALL);
    let (mut from, mut wide) = (0, none);
    let mut change = 0;
    if place >= none {
        change = 1;
        from = none;
        wide = (((ALL - 32 - none) * (16_384 - fading)) >> 15) + 1;
        while wide > 1 && place >= from + 2 * wide {
            from += 2 * wide;
            wide = (((2 * wide - 2) * fading) >> 15) + 1;
            change += 1;
        }
        if wide <= 1 {
            let further = (place - from) >> 1;
            change += further as i32;
            from += 2 * further;
        }
        if place < from + wide {
            change = -change;
        } else {
            from += wide;
        }
    }
    packed.settle(from, (from + wide).min(ALL), ALL);
    change
}

/// Reads the part of a doubling, in as many bits as `fine` says for each band.
pub(super) fn refine(
    packed: &mut Packed,
    (shape, fine): (&Shape, &[i32; BANDS]),
    levels: &mut Levels,
) {
    for band in shape.bands.clone().filter(|band| fine[*band] > 0) {
        for levels in levels.iter_mut().take(shape.channels) {
            let part = packed.raw(fine[band] as u32) as f32 + 0.5;
            levels[band] += part / (1 << fine[band]) as f32 - 0.5;
        }
    }
}

/// Gives the bits that are left to the bands, first to those not `is_last`.
pub(super) fn finish(
    packed: &mut Packed,
    (shape, fine, is_last): (&Shape, &[i32; BANDS], &[bool; BANDS]),
    levels: &mut Levels,
) {
    let mut left = packed.bits() - packed.told();
    let channels = shape.channels as i32;
    let bands = [false, true]
        .into_iter()
        .flat_map(|last| {
            shape
                .bands
                .clone()
                .filter(move |band| is_last[*band] == last)
        })
        .filter(|band| fine[*band] < FINEST);
    for band in bands {
        if left < channels {
            break;
        }
        for levels in levels.iter_mut().take(shape.channels) {
            let part = packed.raw(1) as f32 - 0.5;
            levels[band] += part / (2 << fine[band]) as f32;
        }
        left -= channels;
    }
}

#[cfg(test)]
mod tests;
