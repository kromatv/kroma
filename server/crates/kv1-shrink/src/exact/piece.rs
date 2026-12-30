use super::border::{BORDER, Near, border, near};
use super::drawn::Edges;
use super::scale::Scale;
use super::{Samples, Ways};
use crate::coarser::{EVEN, UP, UP_ALONE, step};
use crate::lanes::Eight;
use crate::levels::{Group, Levels, Shape, Which};
use crate::picture::Both;
use crate::plane::{Plane, Rows, RowsMut};
use crate::tree::{Block, Node};

/// What a plane of a node is.
pub(crate) struct Piece<'a> {
    /// Which plane it is of.
    plane: usize,
    /// Its size, as an exponent.
    pub(crate) size: u32,
    pub(super) at: usize,
    pub(super) stride: usize,
    pub(super) shape: &'a Shape,
    /// How coarse its levels are and become.
    pub(super) coarseness: [i32; 2],
    /// From one level to the next as they become, and up to which part of it one is made
    /// the lower of two.
    pub(super) step: f32,
    pub(super) up: f32,
    pub(super) depth: i32,
    /// Whether its levels are the samples themselves, or turned by sines.
    pub(super) is_plain: bool,
    pub(super) is_in_sines: bool,
}

impl<'a> Piece<'a> {
    /// `None` where the node holds nothing of the plane.
    pub(super) fn of(
        (ways, plane): (&Ways<'a>, usize),
        (block, node): (&Block, &Node),
        samples: &Plane,
    ) -> Option<Self> {
        let size = node.size_of(plane)?;
        let is_luma = plane == 0;
        let coarseness = ways.coarseness(block, plane);
        let order = block.order(is_luma, (size, node.square.at));
        Some(Self {
            plane,
            size,
            at: samples.at(begins(node, plane).map(|at| at as usize)),
            stride: samples.stride,
            shape: ways.shapes.of(size, is_luma, order),
            coarseness,
            step: step(coarseness[1]),
            up: if block.is_alone { UP_ALONE } else { UP },
            depth: ways.film.depth,
            is_plain: node.is_plain[plane],
            is_in_sines: is_luma && size == 2 && block.is_alone,
        })
    }

    #[inline(always)]
    pub(super) fn side(&self) -> usize {
        1 << self.size
    }

    /// How far across and down there are coefficients where `groups` hold levels.
    #[inline(always)]
    pub(super) fn reach<'b>(&self, groups: impl Iterator<Item = &'b Group>) -> usize {
        let places = groups.map(|group| self.shape.group(group.number));
        let farthest = places.map(|(column, row)| column.max(row)).max();
        let reach = 4 * (farthest.unwrap_or_default() + 1);
        reach.next_multiple_of(8).min(self.side())
    }

    /// How far across and down any level may be left of those of `which`. What was lost
    /// before leaves none further out: it is spread too thin.
    #[inline(always)]
    pub(super) fn reach_left(&self, levels: &Levels, which: Which) -> usize {
        let [was, is] = self.coarseness;
        let least = ((1.0 - self.up) * step(is - was + EVEN)) as u16;
        let is_left = |group: &&Group| {
            let mut levels = levels.of(**group).iter();
            levels.any(|level| level.unsigned_abs() > least)
        };
        self.reach(levels.groups(which).iter().filter(is_left))
    }

    /// How levels become coefficients, as they are and as they become.
    pub(super) fn scales(&self) -> [Scale; 2] {
        self.coarseness
            .map(|coarseness| Scale::new(coarseness, self.depth, self.size))
    }

    /// The rows of the piece in `plane`.
    #[inline(always)]
    fn rows<'b, const SIDE: usize>(
        &self,
        plane: &'b [i16],
    ) -> impl Iterator<Item = &'b [i16; SIDE]> {
        Rows::<SIDE>::new(plane, (self.at, self.stride), SIDE)
    }

    #[inline(always)]
    fn rows_to_change<'b, const SIDE: usize>(
        &self,
        plane: &'b mut [i16],
    ) -> impl Iterator<Item = &'b mut [i16; SIDE]> {
        RowsMut::<SIDE>::new(plane, (self.at, self.stride), SIDE)
    }
}

/// Where a plane of a node begins in it. The smallest squares of the luma have one of the
/// chroma together, from where the first of them begins on.
fn begins(node: &Node, plane: usize) -> [i16; 2] {
    if plane == 0 {
        node.square.at
    } else {
        node.square.at.map(|at| at / 8 * 4)
    }
}

/// What a piece is drawn from, and how.
pub(super) struct Round {
    near: Near,
    pub(super) edges: Edges,
}

impl Round {
    pub(super) fn of(ways: &Ways, piece: &Piece, (block, node): (&Block, &Node)) -> Self {
        let is_luma = piece.plane == 0;
        let of_luma = u32::from(!is_luma);
        let begins = begins(node, piece.plane).map(|at| i32::from(at) << of_luma);
        let near = near(
            ways.film,
            ways.around,
            (begins, 1 << (piece.size + of_luma)),
        );
        Self {
            near: Near {
                right: near.right >> of_luma,
                below: near.below >> of_luma,
                ..near
            },
            edges: Edges {
                mode: block.mode(is_luma, node.square.at),
                softens: is_luma,
                size: piece.size,
                depth: piece.depth,
                straightens: ways.film.straightens,
            },
        }
    }

    /// What is round a piece of `plane`, or the middle where none of it is there.
    pub(super) fn border(&self, plane: &[i16], piece: &Piece) -> [i16; BORDER] {
        let place = (plane, piece.stride, piece.at);
        border(self.near, place, (piece.side(), 1 << (piece.depth - 1)))
    }
}

/// Calls what works on blocks of so many samples a side.
macro_rules! of_side {
    ($side:expr, $way:ident, ($($with:expr),*)) => {
        match $side {
            4 => $way::<4>($($with),*),
            8 => $way::<8>($($with),*),
            16 => $way::<16>($($with),*),
            _ => $way::<32>($($with),*),
        }
    };
}

/// Puts into `row` what `step` makes of its numbers and those of `other`.
#[inline(always)]
fn change<const SIDE: usize>(
    row: &mut [i16; SIDE],
    other: &[i16; SIDE],
    mut step: impl FnMut(Eight, Eight) -> Eight,
) {
    if SIDE == 4 {
        step(Eight::four_at(row, 0), Eight::four_at(other, 0)).put_four(row, 0);
        return;
    }
    let eights = row.as_chunks_mut().0.iter_mut();
    for (eight, other) in eights.zip(other.as_chunks().0) {
        *eight = step(Eight::of(eight), Eight::of(other)).each();
    }
}

/// Puts what is `drawn` of a piece where it belongs.
pub(super) fn put(to: (&mut [i16], &Piece), drawn: &Samples) {
    of_side!(to.1.side(), put_rows, (to, drawn));
}

fn put_rows<const SIDE: usize>((plane, piece): (&mut [i16], &Piece), drawn: &Samples) {
    let rows = piece.rows_to_change::<SIDE>(plane);
    rows.zip(drawn.as_chunks().0)
        .for_each(|(row, drawn)| *row = *drawn);
}

/// Adds `more` to a piece.
pub(super) fn add(to: (&mut [i16], &Piece), more: &Samples) {
    of_side!(to.1.side(), add_rows, (to, more));
}

fn add_rows<const SIDE: usize>((plane, piece): (&mut [i16], &Piece), more: &Samples) {
    let least = Eight::all(0);
    let most = Eight::all((1 << piece.depth) - 1);
    let rows = piece.rows_to_change::<SIDE>(plane);
    for (row, more) in rows.zip(more.as_chunks().0) {
        change(row, more, |was, more| {
            was.plus_held(more).least(most).most(least)
        });
    }
}

/// Finds how far a piece of the second of `both` is from that of the first, and answers
/// how far the farthest sample is.
pub(super) fn gap(both: &Both, piece: &Piece, more: &mut Samples) -> i16 {
    of_side!(piece.side(), gap_of_rows, (both, piece, more))
}

fn gap_of_rows<const SIDE: usize>(both: &Both, piece: &Piece, more: &mut Samples) -> i16 {
    let [was, is] = both.each_ref().map(|plane| piece.rows::<SIDE>(&plane.each));
    let mut farthest = Eight::all(0);
    for ((was, is), more) in was.zip(is).zip(more.as_chunks_mut().0) {
        *more = *was;
        change(more, is, |was, is| {
            let gap = was.minus(is);
            farthest = farthest.most(gap.size());
            gap
        });
    }
    farthest.each().into_iter().max().unwrap_or_default()
}
