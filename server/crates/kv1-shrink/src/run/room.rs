use super::Tools;
use super::drawing::{Drawing, Others};
use super::picture::{Read, Said};
use crate::draw::{Draw, Table};
use crate::edges::Smoother;
use crate::leaf::{Leaf, Lending};
use crate::leaning::{Leaning, Smooth};
use crate::picture::Kept;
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
    pub(super) fn shrink(
        &mut self,
        tools: &Tools,
        (picture, was): (&Read, &[u8]),
    ) -> Option<Vec<u8>> {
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
            let smaller = self.leaned_on(tools, picture, &mut kept)?;
            self.shelf.hold(picture.order, kept);
            return Some(smaller);
        }
        self.lending.begin(film);
        let smaller = picture.rewritten(|slice| self.slice(tools, (picture, slice), &mut kept));
        self.shelf.free(kept);
        smaller
    }

    /// Makes a picture smaller that others are drawn from.
    fn leaned_on(&mut self, tools: &Tools, picture: &Read, kept: &mut Kept) -> Option<Vec<u8>> {
        if !picture.is_smoothed_evenly() {
            return None;
        }
        let Said { head, way, .. } = picture.said()?;
        self.smooth.begin(&way.film);
        let smaller = picture.rewritten(|slice| self.slice(tools, (picture, slice), kept))?;
        let smoother = Smoother {
            depth: way.film.depth,
            more: head.smoothing.more,
        };
        let by = (!head.smoothing.is_off).then_some(smoother);
        self.smooth.end(&way.film, kept, by);
        Some(smaller)
    }

    /// Makes a slice of a picture smaller. Answers what it says and where its rows end.
    fn slice(
        &mut self,
        tools: &Tools,
        (picture, said): (&Read, &Said),
        kept: &mut Kept,
    ) -> Option<(i32, Written)> {
        let Said { head, plain, .. } = said;
        let drawing = Drawing::new(tools, picture, said);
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
        let written = if picture.is_wanted {
            let mut leaning = Leaning::new(draw, &mut self.smooth, head);
            rewrite(slice, &mut self.desk, &mut leaning)
        } else {
            let mut leaf = Leaf::new(draw, &mut self.lending, head);
            rewrite(slice, &mut self.desk, &mut leaf)
        };
        Some((slice.aim, written?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::run::picture::Unit;
    use crate::sets::{Head, Way};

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

        let smaller = Room::default().shrink(&Tools::new(), (&picture, &[]));

        assert!(smaller.is_none());
    }
}
