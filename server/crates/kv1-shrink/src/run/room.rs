use super::drawing::{Drawing, Others};
use super::picture::{Read, Said};
use super::{Shelf, Tools};
use crate::coarser::{Coarser, coarser};
use crate::exact::Exact;
use crate::follow::{Follow, coarsen};
use crate::picture::Kept;
use crate::sets::Kind;
use crate::slice::{Desk, Slice, Written, rewrite};
use crate::units::{HEAD, stuff};

/// What a run is worked on with, which the next one takes over.
#[derive(Default)]
pub struct Room {
    desk: Desk,
    shelf: Shelf,
    exact: Option<Exact>,
}

impl Room {
    pub(super) fn begin(&mut self) {
        self.shelf.begin();
    }

    /// Makes a picture smaller.
    pub(super) fn shrink(&mut self, tools: &Tools, picture: &Read) -> Option<Vec<u8>> {
        self.shelf.keep_only(&picture.held());
        let mut kept = None;
        let mut smaller = Vec::new();
        for unit in &picture.units {
            let Some(said) = &unit.said else {
                push(&mut smaller, picture.width, unit.bytes);
                continue;
            };
            if said.head.is_first {
                kept = self.begun(picture, said);
            }
            let drawing = Drawing {
                tools,
                order: picture.order,
                head: &said.head,
                way: said.way,
            };
            let told = self.slice(&drawing, (unit.bytes, &said.plain), kept.as_mut())?;
            push(&mut smaller, picture.width, &told);
        }
        if let Some(kept) = kept {
            self.hold(picture, kept);
        }
        Some(smaller)
    }

    // What is kept of a picture that others are drawn from.
    fn begun(&mut self, picture: &Read, Said { way, .. }: &Said) -> Option<Kept> {
        let [across, down] = way.film.trees();
        self.desk.begin(across * down);
        picture.is_wanted.then(|| {
            let mut kept = self.shelf.take(&way.film);
            kept.motions.begin(picture.order, way.film.size);
            kept
        })
    }

    fn hold(&mut self, picture: &Read, mut kept: Kept) {
        if let Some(exact) = self.exact.as_ref().filter(|_| picture.is_alone()) {
            exact.measure(&mut kept);
        }
        kept.end();
        self.shelf.hold(picture.order, kept);
    }

    // The unit a slice becomes.
    fn slice(
        &mut self,
        drawing: &Drawing,
        (unit, plain): (&[u8], &[u8]),
        kept: Option<&mut Kept>,
    ) -> Option<Vec<u8>> {
        let slice = Slice {
            way: drawing.way,
            head: drawing.head,
            shapes: &drawing.tools.shapes,
            plain,
            aim: coarser(drawing.head.coarseness),
        };
        let is_alone = drawing.head.kind == Kind::Alone;
        let written = match kept {
            _ if is_alone => self.exactly(drawing, slice),
            Some(kept) => self.follow(drawing, slice, kept),
            None => self.coarsen(drawing, slice),
        };
        Some(told(unit, slice, &written?))
    }

    fn coarsen(&mut self, drawing: &Drawing, slice: Slice) -> Option<Written> {
        let coarser = Coarser::new(&drawing.way.film, drawing.head.shifts);
        let means = drawing.means(&coarser);
        rewrite(slice, &mut self.desk, |tree, _| coarsen(means, tree))
    }

    fn follow(&mut self, drawing: &Drawing, slice: Slice, kept: &mut Kept) -> Option<Written> {
        let coarser = Coarser::new(&drawing.way.film, drawing.head.shifts);
        let means = drawing.means(&coarser);
        let lists = drawing.lists();
        if drawing.head.is_first {
            kept.motions.lists.clone_from(&lists);
        } else if kept.motions.lists != lists {
            return None;
        }
        let of = |order: &i32| self.shelf.of(*order);
        let others = Others {
            kept: lists
                .each_ref()
                .map(|list| list.iter().filter_map(of).collect()),
            lists,
        };
        let film = &drawing.way.film;
        let exact = self.exact.get_or_insert_with(|| Exact::new(film));
        rewrite(slice, &mut self.desk, |tree, place| {
            Follow {
                exact,
                ways: drawing.ways(place.1),
                means,
                vectors: drawing.vectors(&others, place),
                others: &others.kept,
                kept,
            }
            .tree(tree);
        })
    }

    fn exactly(&mut self, drawing: &Drawing, slice: Slice) -> Option<Written> {
        let film = &drawing.way.film;
        let exact = self.exact.get_or_insert_with(|| Exact::new(film));
        rewrite(slice, &mut self.desk, |tree, (_, around)| {
            exact.tree(&drawing.ways(around), tree);
        })
    }
}

/// The unit a slice becomes.
fn told(unit: &[u8], slice: Slice, written: &Written) -> Vec<u8> {
    let mut body = Vec::with_capacity(written.body.len() + written.body.len() / 64);
    let ends = stuff(&written.body, &written.rows, &mut body);
    let begins = std::iter::once(0).chain(ends.iter().copied());
    let rows = ends.iter().zip(begins).map(|(end, begin)| end - begin);
    let rows: Vec<usize> = rows.collect();
    let aim = (slice.way, slice.aim);
    let head = slice.head.told_again(slice.plain, aim, &rows);
    let mut told = unit[..HEAD].to_vec();
    stuff(&head, &[], &mut told);
    told.extend_from_slice(&body);
    told
}

fn push(picture: &mut Vec<u8>, width: usize, unit: &[u8]) {
    let len = (unit.len() as u32).to_be_bytes();
    picture.extend_from_slice(&len[len.len() - width..]);
    picture.extend_from_slice(unit);
}
