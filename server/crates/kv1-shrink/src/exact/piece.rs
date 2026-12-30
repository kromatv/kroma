use super::Samples;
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
    pub(super) depth: i32,
    /// Whether its levels are the samples themselves, or turned by sines.
    pub(super) is_plain: bool,
    pub(super) is_in_sines: bool,
}

impl Piece<'_> {
    pub(super) fn side(&self) -> usize {
        1 << self.size
    }
}

/// Puts what is drawn of a piece, with `more` added, where it belongs.
pub(super) fn put((plane, piece): (&mut [i16], &Piece), drawn: &Samples, more: Option<&Samples>) {
    let side = piece.side();
    let most = (1 << piece.depth) - 1;
    for row in 0..side {
        let places = &mut plane[piece.at + row * piece.stride..][..side];
        let drawn = &drawn[row * side..][..side];
        let Some(more) = more else {
            places.copy_from_slice(drawn);
            continue;
        };
        for ((place, drawn), more) in places.iter_mut().zip(drawn).zip(&more[row * side..]) {
            *place = drawn.saturating_add(*more).clamp(0, most);
        }
    }
}
