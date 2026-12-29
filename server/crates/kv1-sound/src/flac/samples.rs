use crate::bits::Bits;

const DEEPEST: usize = 25;

/// Reads the samples of a channel of a frame, as many as `samples` has room for,
/// each of `depth` bits. `None` where the bits are not what a coder writes.
pub(super) fn read(bits: &mut Bits<'_>, depth: usize, samples: &mut [i32]) -> Option<()> {
    if bits.flag() {
        return None;
    }
    let kind = bits.take(6) as usize;
    let unused = if bits.flag() { bits.zeros() + 1 } else { 0 };
    let depth = depth
        .checked_sub(unused)
        .filter(|depth| (1..=DEEPEST).contains(depth))?;
    read_kind(bits, (kind, depth), samples)?;
    if unused > 0 {
        samples.iter_mut().for_each(|sample| *sample <<= unused);
    }
    Some(())
}

fn read_kind(
    bits: &mut Bits<'_>,
    (kind, depth): (usize, usize),
    samples: &mut [i32],
) -> Option<()> {
    match kind {
        0 => samples.fill(bits.signed(depth)),
        1 => samples.fill_with(|| bits.signed(depth)),
        8..=12 => fixed(bits, (kind - 8, depth), samples)?,
        32..64 => foretold(bits, (kind - 31, depth), samples)?,
        _ => return None,
    }
    Some(())
}

// Foretold from the samples before by one of five ways that are always the same.
fn fixed(bits: &mut Bits<'_>, (order, depth): (usize, usize), samples: &mut [i32]) -> Option<()> {
    const WAYS: [&[i32]; 5] = [&[], &[1], &[2, -1], &[3, -3, 1], &[4, -6, 4, -1]];
    first(bits, (order, depth), samples)?;
    rest(bits, order, samples)?;
    add_foretold(WAYS[order], 0, samples);
    Some(())
}

// Foretold by a way the stream says.
fn foretold(
    bits: &mut Bits<'_>,
    (order, depth): (usize, usize),
    samples: &mut [i32],
) -> Option<()> {
    const NONE: usize = 16;
    first(bits, (order, depth), samples)?;
    let width = bits.take(4) as usize + 1;
    let shift = u32::try_from(bits.signed(5)).ok()?;
    if width == NONE {
        return None;
    }
    let way: Vec<i32> = (0..order).map(|_| bits.signed(width)).collect();
    rest(bits, order, samples)?;
    add_foretold(&way, shift, samples);
    Some(())
}

fn first(bits: &mut Bits<'_>, (order, depth): (usize, usize), samples: &mut [i32]) -> Option<()> {
    samples.get_mut(..order)?.fill_with(|| bits.signed(depth));
    Some(())
}

// How far every other sample is from what was foretold.
fn rest(bits: &mut Bits<'_>, order: usize, samples: &mut [i32]) -> Option<()> {
    let width = match bits.take(2) {
        0 => 4,
        1 => 5,
        _ => return None,
    };
    let parts = 1usize << bits.take(4);
    let lasting = samples.len() / parts;
    if !samples.len().is_multiple_of(parts) || lasting < order {
        return None;
    }
    for (at, part) in samples.chunks_exact_mut(lasting).enumerate() {
        let part = if at == 0 { &mut part[order..] } else { part };
        read_part(bits, width, part);
    }
    Some(())
}

fn read_part(bits: &mut Bits<'_>, width: usize, part: &mut [i32]) {
    let low = bits.take(width) as usize;
    if low + 1 < 1 << width {
        for sample in part {
            let folded = bits.rice(low);
            *sample = (folded >> 1) as i32 ^ -((folded & 1) as i32);
        }
        return;
    }
    match bits.take(5) as usize {
        0 => part.fill(0),
        plain => part.fill_with(|| bits.signed(plain)),
    }
}

fn add_foretold(way: &[i32], shift: u32, samples: &mut [i32]) {
    let add = match way.len() {
        0..=4 => add_by::<4>,
        5..=8 => add_by::<8>,
        9..=12 => add_by::<12>,
        _ => add_by::<32>,
    };
    add(way, shift, samples);
}

// A way of up to `N` numbers, counted as `N` of them for the loop to be unrolled.
fn add_by<const N: usize>(way: &[i32], shift: u32, samples: &mut [i32]) {
    let mut last_first = [0; N];
    for (all, much) in last_first.iter_mut().rev().zip(way) {
        *all = i64::from(*much);
    }
    for at in way.len()..samples.len() {
        let foretold: i64 = match samples[..at].last_chunk::<N>() {
            Some(before) => (0..N)
                .map(|at| last_first[at] * i64::from(before[at]))
                .sum(),
            None => (last_first.iter().rev())
                .zip(samples[..at].iter().rev())
                .map(|(much, sample)| much * i64::from(*sample))
                .sum(),
        };
        samples[at] = samples[at].wrapping_add((foretold >> shift) as i32);
    }
}

#[cfg(test)]
mod tests;
