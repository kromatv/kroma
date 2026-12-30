//! Pictures that others are drawn from: every tree of them is drawn, and their edges are
//! smoothed once they are whole.

use crate::draw::Draw;
use crate::edges::{Edges, Smoother};
use crate::offsets::{Adder, Told};
use crate::picture::Kept;
use crate::plane::Plane;
use crate::sets::{Head, OfFilm};
use crate::slice::{Change, Place};
use crate::tree::Tree;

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
    pub(crate) fn end(&mut self, film: &OfFilm, kept: &mut Kept, by: Option<Smoother>) {
        if let Some(by) = by {
            for (nth, plane) in kept.both.iter_mut().enumerate() {
                self.edges.smooth(nth, plane, by);
            }
        }
        let [was, _] = &mut kept.both;
        let form = (film.blocks[1], film.depth);
        self.adder.add(was, &self.told, form);
        kept.both.iter_mut().for_each(Plane::repeat_edges);
    }
}

/// Makes the trees of a slice smaller.
pub(crate) struct Leaning<'a> {
    draw: Draw<'a>,
    smooth: &'a mut Smooth,
    /// Whether the slice tells what is added to the luma.
    has_offsets: bool,
    /// Whether its edges with the slice above it are smoothed.
    goes_across: bool,
}

impl<'a> Leaning<'a> {
    pub(crate) fn new(draw: Draw<'a>, smooth: &'a mut Smooth, head: &Head) -> Self {
        Self {
            draw,
            smooth,
            has_offsets: head.offsets[0],
            goes_across: head.goes_across,
        }
    }
}

impl Change for Leaning<'_> {
    fn change(&mut self, tree: &mut Tree, place: Place) {
        if self.has_offsets {
            self.smooth.told.learn(place, &tree.offsets);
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
