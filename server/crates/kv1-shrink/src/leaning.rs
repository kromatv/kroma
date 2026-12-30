//! Pictures that others are drawn from: every tree of them is drawn, and their edges are
//! smoothed once they are whole.

use crate::draw::Draw;
use crate::edges::{Edges, OfChroma, Smoother};
use crate::offsets::{Adder, Told};
use crate::picture::Kept;
use crate::plane::Plane;
use crate::sets::{Head, OfFilm};
use crate::slice::{Change, Place};
use crate::tree::Tree;

/// How the edges of the planes of a picture are smoothed: those of the chroma in one way
/// where it is as the film has it, and in another where it becomes smaller, or not at all
/// where it does not.
pub(crate) struct Smoothing {
    pub(crate) is_off: bool,
    pub(crate) of_luma: Smoother,
    pub(crate) of_chroma: Option<[[OfChroma; 2]; 2]>,
}

/// What a picture is smoothed by once it is drawn.
#[derive(Default)]
pub(crate) struct Smooth {
    edges: Edges,
    told: Told,
    adder: Adder,
}

impl Smooth {
    /// Forgets another picture, for one of `film`.
    pub(crate) fn begin(&mut self, film: &OfFilm) {
        self.edges.begin(film.size);
        self.told.begin(film.trees());
    }

    /// Smooths a picture all of whose trees are there, for others to be drawn from it.
    pub(crate) fn end(&mut self, film: &OfFilm, kept: &mut Kept, by: Smoothing) {
        if !by.is_off {
            self.smooth(kept, &by);
        }
        let drawn = if by.of_chroma.is_some() { 3 } else { 1 };
        for (nth, both) in kept.planes[..drawn].iter_mut().enumerate() {
            let size = film.blocks[1] - u32::from(nth > 0);
            self.adder
                .add((nth, &mut both[0]), &self.told, (size, film.depth));
            both.iter_mut().for_each(Plane::repeat_edges);
        }
    }

    fn smooth(&self, kept: &mut Kept, by: &Smoothing) {
        let [luma, chromas @ ..] = &mut kept.planes;
        for (nth, plane) in luma.iter_mut().enumerate() {
            self.edges.smooth(nth, plane, by.of_luma);
        }
        for (both, of_chroma) in chromas.iter_mut().zip(by.of_chroma.iter().flatten()) {
            for (nth, (plane, by)) in both.iter_mut().zip(of_chroma).enumerate() {
                self.edges.smooth_chroma(nth, plane, *by);
            }
        }
    }
}

/// Makes the trees of a slice smaller.
pub(crate) struct Leaning<'a> {
    draw: Draw<'a>,
    smooth: &'a mut Smooth,
    /// Whether the slice tells what is added to the luma, and to the chroma.
    has_offsets: [bool; 2],
    /// Whether its edges with the slice above it are smoothed.
    goes_across: bool,
}

impl<'a> Leaning<'a> {
    pub(crate) fn new(draw: Draw<'a>, smooth: &'a mut Smooth, head: &Head) -> Self {
        Self {
            draw,
            smooth,
            has_offsets: head.offsets,
            goes_across: head.goes_across,
        }
    }
}

impl Change for Leaning<'_> {
    fn change(&mut self, tree: &mut Tree, place: Place) {
        if self.has_offsets.contains(&true) {
            let says = (&tree.offsets[..], self.has_offsets);
            self.smooth.told.learn(place, says);
        }
        self.draw.go_to(place);
        self.draw.tree(tree, &mut self.smooth.edges);
        let ([_, row], around) = place;
        if !self.goes_across && !around.above && row > 0 {
            self.smooth.told.cut(row);
            self.smooth.edges.cut(row << self.draw.ways.film.blocks[1]);
        }
    }

    fn written(&mut self, tree: &Tree) {
        for block in &tree.blocks {
            let both = [block.coarseness, block.aim];
            self.smooth.edges.coarse(block.square, both);
        }
    }
}
