use super::channel::{ALIKE, Channel, NOISE, TURNED};
use super::ruler::Ruler;
use super::shape::Shape;
use crate::bits::Bits;

/// What the two channels of a pair have in common.
pub(super) struct Common {
    pub(super) shape: Shape,
    is_middle: Middle,
}

/// The cells whose channels are the middle and the sides, and not the left and the
/// right.
enum Middle {
    None,
    Some(Vec<bool>),
    All,
}

impl Common {
    /// `None` where it is damaged.
    pub(super) fn read(bits: &mut Bits<'_>, ruler: &'static Ruler) -> Option<Self> {
        let shape = Shape::read(bits, ruler)?;
        let is_middle = match bits.take(2) {
            0 => Middle::None,
            1 => Middle::Some(shape.cells().map(|_| bits.flag()).collect()),
            2 => Middle::All,
            _ => return None,
        };
        Some(Self { shape, is_middle })
    }

    /// Makes `pair` the left and the right.
    pub(super) fn set_apart(&self, [left, right]: [&mut Channel; 2]) {
        for (at, cell) in self.shape.cells().enumerate() {
            let is_middle = self.is_middle.at(at);
            let is_noise = [left.told[at].0, right.told[at].0].contains(&NOISE);
            if let Some(gain) = self.gain(right.told[at], is_middle) {
                cell.places().for_each(|place| {
                    liken(&left.lines[place.clone()], (&mut right.lines[place], gain));
                });
            } else if is_middle && !is_noise {
                cell.places().for_each(|place| {
                    part(&mut left.lines[place.clone()], &mut right.lines[place]);
                });
            }
        }
    }

    // How a cell of the left is heard on the right, where that is what is told of it.
    fn gain(&self, (book, side): (u8, i32), is_middle: bool) -> Option<f32> {
        let is_turned = (book == TURNED) != (is_middle && self.is_middle.is_told());
        let loud = (-side as f32 / 4.0).exp2();
        matches!(book, TURNED | ALIKE).then_some(if is_turned { -loud } else { loud })
    }
}

fn liken(left: &[f32], (right, gain): (&mut [f32], f32)) {
    let sides = right.iter_mut().zip(left);
    sides.for_each(|(right, left)| *right = left * gain);
}

fn part(left: &mut [f32], right: &mut [f32]) {
    let sides = left.iter_mut().zip(right);
    sides.for_each(|(left, right)| (*left, *right) = (*left + *right, *left - *right));
}

impl Middle {
    fn at(&self, cell: usize) -> bool {
        match self {
            Self::None => false,
            Self::Some(cells) => cells[cell],
            Self::All => true,
        }
    }

    fn is_told(&self) -> bool {
        matches!(self, Self::Some(_))
    }
}

#[cfg(test)]
mod tests;
