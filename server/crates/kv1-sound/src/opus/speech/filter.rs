use super::fixed::{inverse, part, rounded, rounded_long};
use super::outline::Outline;

// Half a turn cut in 128, as parts of 4096. The second half is the first one
// turned round.
const COSINES: [i32; 65] = [
    4096, 4095, 4091, 4085, 4076, 4065, 4052, 4036, 4017, 3997, 3973, 3948, 3920, 3889, 3857, 3822,
    3784, 3745, 3703, 3659, 3613, 3564, 3513, 3461, 3406, 3349, 3290, 3229, 3166, 3102, 3035, 2967,
    2896, 2824, 2751, 2676, 2599, 2520, 2440, 2359, 2276, 2191, 2106, 2019, 1931, 1842, 1751, 1660,
    1568, 1474, 1380, 1285, 1189, 1093, 995, 897, 799, 700, 601, 501, 401, 301, 201, 101, 0,
];

// In which order the lines of an outline are multiplied, for the least error.
const ORDER_OF_16: [usize; 16] = [0, 15, 8, 7, 4, 11, 12, 3, 2, 13, 10, 5, 6, 9, 14, 1];
const ORDER_OF_10: [usize; 10] = [0, 9, 6, 3, 4, 5, 8, 1, 2, 7];

/// How much of each of the last samples a sample has, in 4096ths.
pub(super) type Filter = [i32; 16];

/// The filter that gives a spectrum the outline whose first `count` lines are
/// `outline`.
pub(super) fn filter(outline: &Outline, count: usize) -> Filter {
    let mut long = long(outline, count);
    let long = &mut long[..count];
    let mut filter = shorten(long);
    for turn in 0..16 {
        if is_steady(&filter[..count]) {
            break;
        }
        weaken(long, 65_536 - (2 << turn));
        filter = [0; 16];
        let both = filter.iter_mut().zip(&*long);
        both.for_each(|(short, long)| *short = i32::from(rounded(*long, 5) as i16));
    }
    filter
}

// The filter before it is rounded to as few bits as it is told in.
fn long(outline: &Outline, count: usize) -> [i32; 16] {
    let order: &[usize] = if count == 16 {
        &ORDER_OF_16
    } else {
        &ORDER_OF_10
    };
    let mut cosines = [0; 16];
    for (line, at) in outline.iter().zip(order) {
        cosines[*at] = cosine(*line);
    }
    let half = count / 2;
    let [even, odd] = [0, 1].map(|first| product(&cosines, first, half));
    let mut long = [0; 16];
    for at in 0..half {
        let sum = even[at + 1] + even[at];
        let apart = odd[at + 1] - odd[at];
        long[at] = -apart - sum;
        long[count - 1 - at] = apart - sum;
    }
    long
}

fn cosine(line: i32) -> i32 {
    let at = |step: usize| match step {
        0..=64 => 2 * COSINES[step],
        _ => -2 * COSINES[128 - step],
    };
    let (step, rest) = ((line >> 8) as usize, line & 255);
    rounded((at(step) << 8) + (at(step + 1) - at(step)) * rest, 4)
}

// The product of the terms of every other line from `first` on.
fn product(cosines: &[i32; 16], first: usize, count: usize) -> [i32; 9] {
    let mut product = [0; 9];
    product[0] = 1 << 16;
    product[1] = -cosines[first];
    for turn in 1..count {
        let cosine = cosines[first + 2 * turn];
        let times = |whole: i32| rounded_long(i64::from(cosine) * i64::from(whole), 16) as i32;
        product[turn + 1] = (product[turn - 1] << 1) - times(product[turn]);
        for at in (2..=turn).rev() {
            product[at] += product[at - 2] - times(product[at - 1]);
        }
        product[1] -= cosine;
    }
    product
}

// Makes a filter weak enough for its numbers to fit in 16 bits.
fn shorten(long: &mut [i32]) -> Filter {
    const MOST: i32 = i16::MAX as i32;
    let mut fits = false;
    for _ in 0..10 {
        let (at, greatest) = greatest(long);
        let greatest = rounded(greatest, 5);
        fits = greatest <= MOST;
        if fits {
            break;
        }
        let greatest = greatest.min(163_838);
        let less = ((greatest - MOST) << 14) / ((greatest * (at as i32 + 1)) >> 2);
        weaken(long, 65_470 - less);
    }
    let mut filter = [0; 16];
    for (short, long) in filter.iter_mut().zip(long) {
        *short = rounded(*long, 5);
        if !fits {
            *short = (*short).clamp(-MOST - 1, MOST);
            *long = *short << 5;
        }
    }
    filter
}

fn greatest(long: &[i32]) -> (usize, i32) {
    let mut greatest = (0, 0);
    for (at, whole) in long.iter().enumerate() {
        if whole.abs() > greatest.1 {
            greatest = (at, whole.abs());
        }
    }
    greatest
}

// Makes each number weaker by one more time `by`, a part of 65536.
fn weaken(long: &mut [i32], by: i32) {
    let mut now = by;
    for whole in long {
        *whole = part(now, *whole);
        now += rounded(now.wrapping_mul(by - 65_536), 16);
    }
}

// Whether a sound that goes through a filter fades, and not too slowly.
fn is_steady(filter: &[i32]) -> bool {
    const MOST: i32 = 16_773_022;
    const LEAST: i32 = 107_374;
    if filter.iter().sum::<i32>() >= 4096 {
        return false;
    }
    let mut now = [0; 16];
    let both = now.iter_mut().zip(filter);
    both.for_each(|(now, whole)| *now = whole << 12);
    let mut gain = 1 << 30;
    for last in (0..filter.len()).rev() {
        if now[last].abs() > MOST {
            return false;
        }
        let back = -(now[last] << 7);
        let left = (1 << 30) - top(back, back);
        gain = top(gain, left) << 2;
        if last > 0 && !step_down(&mut now[..last], back, left) {
            return false;
        }
    }
    gain >= LEAST
}

// The filter without its last number, unless one is too great.
fn step_down(now: &mut [i32], back: i32, left: i32) -> bool {
    let bits = 32 - left.leading_zeros();
    let more = i64::from(inverse(left, bits as i32 + 30));
    let mirrored: Vec<i32> = now.iter().rev().copied().collect();
    now.iter_mut().zip(mirrored).all(|(now, mirrored)| {
        let taken = rounded_long(i64::from(mirrored) * i64::from(back), 31) as i32;
        let whole = rounded_long(i64::from(now.saturating_sub(taken)) * more, bits);
        *now = whole as i32;
        i32::try_from(whole).is_ok()
    })
}

fn top(one: i32, other: i32) -> i32 {
    ((i64::from(one) * i64::from(other)) >> 32) as i32
}

#[cfg(test)]
mod tests;
