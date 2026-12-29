use super::angle::{Angle, Cut, Kind, RIGHT};
use super::piece::{Half, Low, Piece, Reading, shares};

const BIT: i32 = 8;
const LEAST: f32 = 6e-4;

/// What a band may be filled with, and where it goes for the ones above it.
pub(super) struct Fill<'l> {
    pub(super) low: Low<'l>,
    pub(super) kept: &'l mut [f32],
}

impl Fill<'_> {
    fn keep(&mut self, lines: &[f32]) {
        let gain = (lines.len() as f32).sqrt();
        let both = self.kept.iter_mut().zip(lines);
        both.for_each(|(kept, line)| *kept = gain * line);
    }
}

impl Reading<'_, '_> {
    /// Reads a band of one channel.
    pub(super) fn channel(&mut self, lines: &mut [f32], fill: &mut Fill, piece: Piece) -> u32 {
        let found = self.whole(lines, fill.low.as_deref_mut(), piece);
        fill.keep(lines);
        found
    }

    /// Reads a band that two channels hold as a middle and a side.
    pub(super) fn channels(
        &mut self,
        [first, second]: [&mut [f32]; 2],
        fill: &mut Fill,
        (piece, kind): (Piece, Kind),
    ) -> u32 {
        if first.len() == 1 {
            first[0] = self.sign();
            second[0] = self.sign();
            fill.keep(first);
            return 1;
        }
        let cut = Cut {
            band: self.band,
            lines: first.len(),
            size: piece.size,
            bits: piece.bits,
            kind,
        };
        let angle = Angle::read(self.packed, &cut, self.left);
        self.left -= angle.spent;
        let found = match first.len() {
            2 => self.two_lines([first, second], fill, (piece, &angle)),
            _ => self.middle_and_side([first, second], fill, (piece, &angle, &cut)),
        };
        if angle.is_turned && self.keeps_turns {
            second.iter_mut().for_each(|line| *line = -*line);
        }
        found
    }

    // The louder of the middle and the side says the other, but for its sign.
    fn two_lines(
        &mut self,
        [first, second]: [&mut [f32]; 2],
        fill: &mut Fill,
        (piece, angle): (Piece, &Angle),
    ) -> u32 {
        let has_both = !matches!(angle.angle, 0 | RIGHT);
        let spent = if has_both { BIT } else { 0 };
        self.left -= spent;
        let sign = match has_both {
            true => 1.0 - 2.0 * self.packed.raw(1) as f32,
            false => 1.0,
        };
        let (loud, other) = match angle.angle > RIGHT / 2 {
            true => (&mut *second, &mut *first),
            false => (&mut *first, &mut *second),
        };
        let bits = piece.bits - angle.spent - spent;
        let found = self.channel(loud, fill, Piece { bits, ..piece });
        other[0] = -sign * loud[1];
        other[1] = sign * loud[0];
        let [middle, side] = angle.gains();
        for (first, second) in first.iter_mut().zip(second) {
            let (one, other) = (middle * *first, side * *second);
            (*first, *second) = (one - other, one + other);
        }
        found
    }

    fn middle_and_side(
        &mut self,
        [first, second]: [&mut [f32]; 2],
        fill: &mut Fill,
        (piece, angle, cut): (Piece, &Angle, &Cut),
    ) -> u32 {
        let [middle, side] = angle.gains();
        let mut pieces = [piece; 2];
        (pieces[1].gain, pieces[1].filled) = (side, 0);
        if middle <= 0.0 {
            pieces[0].filled = 0;
        }
        let [piece, other] = pieces;
        let halves = [Half(first, Some(fill), piece), Half(second, None, other)];
        let shares = (shares(angle, cut, piece.bits - angle.spent), angle.angle);
        let [one, other] = self.both(
            halves,
            shares,
            |reading, Half(lines, low, piece)| match low {
                Some(fill) => reading.channel(lines, fill, piece),
                None => reading.whole(lines, None, piece),
            },
        );
        set_apart(first, second, middle);
        one | other
    }
}

// The left and the right out of the middle and the side.
fn set_apart(first: &mut [f32], second: &mut [f32], middle: f32) {
    let both = || first.iter().zip(&*second);
    let shared: f32 = both().map(|(one, other)| one * other).sum();
    let side: f32 = second.iter().map(|line| line * line).sum();
    let [left, right] = [-2.0, 2.0].map(|sign| middle * middle + side + sign * middle * shared);
    if left.min(right) < LEAST {
        second.copy_from_slice(first);
        return;
    }
    let (left, right) = (1.0 / left.sqrt(), 1.0 / right.sqrt());
    for (first, second) in first.iter_mut().zip(second) {
        let (one, other) = (middle * *first, *second);
        (*first, *second) = (left * (one - other), right * (one + other));
    }
}

#[cfg(test)]
mod tests;
