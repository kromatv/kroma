/// The product of a number and a part of 65536.
#[inline(always)]
pub(super) fn part(whole: i32, part: i32) -> i32 {
    ((i64::from(whole) * i64::from(part)) >> 16) as i32
}

/// `whole` over two to the power of `by`, to the nearest.
#[inline(always)]
pub(super) fn rounded(whole: i32, by: u32) -> i32 {
    ((whole >> (by - 1)) + 1) >> 1
}

#[inline(always)]
pub(super) fn rounded_long(whole: i64, by: u32) -> i64 {
    ((whole >> (by - 1)) + 1) >> 1
}

#[inline(always)]
pub(super) fn sample(whole: i32) -> i32 {
    whole.clamp(-32_768, 32_767)
}

// A number made to fill its bits, by how many it was moved, and about how many
// times it goes into the greatest.
fn filled(whole: i32) -> (i32, i32, i32) {
    let room = whole.unsigned_abs().leading_zeros() as i32 - 1;
    let filled = whole << room;
    (filled, room, (i32::MAX >> 2) / (filled >> 16))
}

/// Two to the power of `power` over `by`.
pub(super) fn inverse(by: i32, power: i32) -> i32 {
    let (filled, room, about) = filled(by);
    let error = ((1 << 29) - part(filled, about)) << 3;
    let inverse = (about << 16).wrapping_add(part(error, about));
    moved(inverse, 61 - room - power)
}

/// `whole` over `by`, times two to the power of `power`.
pub(super) fn quotient(whole: i32, by: i32, power: i32) -> i32 {
    let (filled_by, by_room, about) = filled(by);
    let room = whole.unsigned_abs().leading_zeros() as i32 - 1;
    let whole = whole << room;
    let first = part(whole, about);
    let taken = ((i64::from(filled_by) * i64::from(first)) >> 32) as i32;
    let rest = whole.wrapping_sub(taken.wrapping_shl(3));
    moved(
        first.wrapping_add(part(rest, about)),
        29 + room - by_room - power,
    )
}

fn moved(whole: i32, down: i32) -> i32 {
    match down {
        ..0 => (i64::from(whole) << -down.max(-31)).clamp(i32::MIN.into(), i32::MAX.into()) as i32,
        0..32 => whole >> down,
        _ => 0,
    }
}

/// Two to the power of `log` 128ths.
pub(super) fn power(log: i32) -> i32 {
    let whole = 1 << (log >> 7);
    let rest = log & 127;
    let bent = rest + part(rest * (128 - rest), -174);
    match log {
        ..2048 => whole + ((whole * bent) >> 7),
        _ => whole + (whole >> 7) * bent,
    }
}

pub(super) fn root(square: i32) -> i32 {
    let zeros = square.leading_zeros();
    let rest = square.rotate_right(24u32.wrapping_sub(zeros) & 31) & 127;
    let whole = if zeros % 2 == 1 { 32_768 } else { 46_214 } >> (zeros / 2);
    whole + part(whole, 213 * rest)
}

#[cfg(test)]
mod tests;
