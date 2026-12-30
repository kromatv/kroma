use super::By;
use super::drawing::{Drawing, Others};
use super::picture::{Read, Said};
use crate::coarser::shift_for;
use crate::draw::{Draw, Table};
use crate::edges::{OfChroma, Smoother};
use crate::leaf::{Leaf, Lending};
use crate::leaning::{Leaning, Smooth, Smoothing};
use crate::picture::Kept;
use crate::sets::{Head, Smaller, Way};
use crate::shelf::{Drawn, Shelf};
use crate::slice::{Desk, Written, rewrite};

/// What a run is worked on with, which the next one takes over.
#[derive(Default)]
pub(crate) struct Room {
    desk: Desk,
    shelf: Shelf<Kept>,
    table: Table,
    smooth: Smooth,
    lending: Lending,
}

impl Room {
    pub(super) fn begin(&mut self) {
        self.shelf.begin();
    }

    /// Makes a picture, which is `was`, smaller. It stays as it is where one it is drawn
    /// from is not there.
    pub(super) fn shrink(&mut self, by: By, (picture, was): (&Read, &[u8])) -> Option<Vec<u8>> {
        self.shelf.keep_only(&picture.held());
        let mut wants = picture.wants().into_iter();
        if wants.any(|order| self.shelf.of(order).is_none()) {
            return Some(was.to_vec());
        }
        let film = &picture.said()?.way.film;
        self.desk.begin(film.trees().into_iter().product());
        let mut kept = self.shelf.take(|| Kept::new(film));
        kept.motions.begin(picture.order, film.size);
        if picture.is_wanted {
            let smaller = self.leaned_on(by, picture, &mut kept)?;
            self.shelf.hold(picture.order, kept);
            return Some(smaller);
        }
        self.lending.begin(film);
        let smaller = picture.rewritten(|slice| self.slice(by, (picture, slice), &mut kept));
        self.shelf.free(kept);
        smaller
    }

    /// Makes a picture smaller that others are drawn from.
    fn leaned_on(&mut self, by: By, picture: &Read, kept: &mut Kept) -> Option<Vec<u8>> {
        if !picture.is_smoothed_evenly() {
            return None;
        }
        let Said { head, way, .. } = picture.said()?;
        self.smooth.begin(&way.film);
        let again = picture.rewritten(|slice| self.slice(by, (picture, slice), kept))?;
        let smoothing = smoothing(head, (way, by.smaller(way)));
        self.smooth.end(&way.film, kept, smoothing);
        Some(again)
    }

    /// Makes a slice of a picture smaller.
    fn slice(
        &mut self,
        by: By,
        (picture, said): (&Read, &Said),
        kept: &mut Kept,
    ) -> Option<Written> {
        let Said { head, plain, .. } = said;
        let drawing = Drawing::new(by, picture, said);
        let others = Others::new(&drawing, &self.shelf)?;
        kept.motions.follow(&others.lists)?;
        let draw = Draw {
            table: &mut self.table,
            ways: drawing.ways(),
            vectors: drawing.vectors(&others),
            others: &others.kept,
            kept,
        };
        let slice = drawing.slice(plain);
        if picture.is_wanted {
            let mut leaning = Leaning::new(draw, &mut self.smooth, head);
            rewrite(slice, &mut self.desk, &mut leaning)
        } else {
            let mut leaf = Leaf::new(draw, &mut self.lending);
            rewrite(slice, &mut self.desk, &mut leaf)
        }
    }
}

/// How the edges of a picture are smoothed that is decoded in `way`, and once it is
/// `smaller`.
fn smoothing(head: &Head, (way, smaller): (&Way, Smaller)) -> Smoothing {
    let (depth, more) = (way.film.depth, head.smoothing.more);
    let of_chroma = way.pictures.shifts.map(|shift| {
        [shift, shift_for(shift, smaller.more)].map(|shift| OfChroma {
            depth,
            shift,
            more: more[1],
        })
    });
    Smoothing {
        is_off: head.smoothing.is_off,
        of_luma: Smoother { depth, more },
        of_chroma: (!smaller.keeps_chroma()).then_some(of_chroma),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Effort;
    use crate::run::Tools;
    use crate::run::picture::Unit;

    #[test]
    fn a_picture_whose_slices_are_smoothed_in_different_ways_is_not_understood() {
        let way = Way::default();
        let unit = |is_off: bool| {
            let mut head = Head::default();
            head.smoothing.is_off = is_off;
            let said = Some(Said {
                head,
                way: &way,
                plain: Vec::new(),
            });
            Unit { bytes: &[], said }
        };
        let picture = Read {
            width: 4,
            units: vec![unit(false), unit(true)],
            order: 0,
            is_wanted: true,
        };

        let by = By {
            tools: &Tools::new(),
            effort: Effort::More,
        };
        let smaller = Room::default().shrink(by, (&picture, &[]));

        assert!(smaller.is_none());
    }
}
