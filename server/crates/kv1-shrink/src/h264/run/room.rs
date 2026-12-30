use super::drawing::others;
use super::picture::{Read, Said};
use crate::h264::draw::{Draw, Table};
use crate::h264::edges::{Mark, smooth};
use crate::h264::leaf::{Leaf, Lending};
use crate::h264::leaning::Leaning;
use crate::h264::picture::Kept;
use crate::h264::scale::Scales;
use crate::h264::sets::OfFilm;
use crate::h264::slice::{Desk, rewrite};
use crate::h264::vectors::Vectors;
use crate::plane::Plane;
use crate::shelf::Shelf;

/// What a run is worked on with, which the next one takes over.
#[derive(Default)]
pub(crate) struct Room {
    desk: Desk,
    shelf: Shelf<Kept>,
    table: Table,
    marks: Vec<Mark>,
    lending: Lending,
}

impl Room {
    pub(super) fn begin(&mut self) {
        self.shelf.begin();
    }

    /// Makes a picture smaller. `None` where it is not understood to its end.
    pub(super) fn shrink(&mut self, scales: &Scales, picture: &Read) -> Option<Vec<u8>> {
        self.shelf.keep_only(&picture.held);
        let Said { head, way, .. } = picture.said()?;
        let mut kept = self.take(&way.film);
        let smaller = picture.rewritten(|said| self.slice(scales, (picture, said), &mut kept))?;
        if !picture.is_wanted {
            self.shelf.free(kept);
            return Some(smaller);
        }
        if !head.smoothing.is_off {
            smooth(&mut kept.both, (&self.marks, &kept.motions), head.smoothing);
        }
        kept.both.iter_mut().for_each(Plane::repeat_edges);
        self.shelf.hold(picture.order, kept);
        Some(smaller)
    }

    /// Begins another picture of `film`.
    fn take(&mut self, film: &OfFilm) -> Kept {
        self.table.begin(film.blocks[0]);
        self.lending.begin(film);
        self.marks.clear();
        let count = film.blocks.into_iter().product();
        self.marks.resize(count, Mark::default());
        let mut kept = self.shelf.take(|| Kept::new(film));
        kept.motions.begin(film.blocks);
        kept
    }

    /// Makes a slice of a picture smaller. Answers how coarse its levels are and what is
    /// said of its squares.
    fn slice(
        &mut self,
        scales: &Scales,
        (picture, said): (&Read, &Said),
        kept: &mut Kept,
    ) -> Option<(i32, Vec<u8>)> {
        let draw = draw(
            (&mut self.table, scales),
            (picture, said),
            (&self.shelf, kept),
        )?;
        let slice = said.slice();
        let body = if picture.is_wanted {
            let mut leaning = Leaning {
                draw,
                marks: &mut self.marks,
                chroma: said.chroma(),
            };
            rewrite(&slice, &mut self.desk, &mut leaning)
        } else {
            let mut leaf = Leaf::new(draw, &mut self.lending, said.chroma());
            rewrite(&slice, &mut self.desk, &mut leaf)
        };
        Some((slice.aim, body?))
    }
}

/// What a slice of a picture is drawn with, into `kept`.
fn draw<'a>(
    (table, scales): (&'a mut Table, &'a Scales),
    (picture, said): (&'a Read, &'a Said),
    (shelf, kept): (&'a Shelf<Kept>, &'a mut Kept),
) -> Option<Draw<'a>> {
    let others = others(said, shelf)?;
    let lender = others[1].first().map(|kept| &kept.motions);
    let vectors = Vectors::new(
        (&said.way.film, &said.head),
        (picture.order, &said.lists),
        (&mut kept.motions, lender),
    );
    Some(Draw {
        table,
        scales,
        vectors,
        others,
        weights: said.weights(picture.order),
        kept,
        first: said.head.first,
        more: said.way.more,
        makes_up: said.makes_up(picture.order),
    })
}
