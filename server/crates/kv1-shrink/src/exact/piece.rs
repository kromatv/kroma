use super::Samples;
use crate::lanes::Eight;
use crate::levels::Shape;

/// What one plane of a node is.
pub(super) struct Piece<'a> {
    pub(super) plane: usize,
    /// Its size, as an exponent.
    pub(super) size: u32,
    pub(super) at: usize,
    pub(super) stride: usize,
    pub(super) shape: &'a Shape,
    /// How coarse its levels are and become.
    pub(super) coarseness: [i32; 2],
    /// From one level to the next as they become.
    pub(super) step: f32,
    pub(super) depth: i32,
    /// Whether its levels are the samples themselves, or turned by sines.
    pub(super) is_plain: bool,
    pub(super) is_in_sines: bool,
}

impl Piece<'_> {
    #[inline(always)]
    pub(super) fn side(&self) -> usize {
        1 << self.size
    }

    /// Calls `step` for each eight samples of each row, or four where it has no more,
    /// with where they are in the block and in the plane.
    #[inline(always)]
    pub(super) fn each(&self, mut step: impl FnMut(usize, usize)) {
        let side = self.side();
        for row in 0..side {
            for across in (0..side).step_by(8) {
                step(row * side + across, self.at + row * self.stride + across);
            }
        }
    }
}

/// Puts what is drawn of a piece, with `more` added, where it belongs.
pub(super) fn put((plane, piece): (&mut [i16], &Piece), drawn: &Samples, more: Option<&Samples>) {
    let side = piece.side();
    let least = Eight::all(0);
    let most = Eight::all((1 << piece.depth) - 1);
    piece.each(|at, place| {
        let drawn = Eight::of_side(side, drawn, at);
        let whole = more.map_or(drawn, |more| {
            let more = Eight::of_side(side, more, at);
            drawn.plus_held(more).least(most).most(least)
        });
        whole.put_side(side, plane, place);
    });
}
