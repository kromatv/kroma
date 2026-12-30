use std::collections::VecDeque;

use super::sides::{Read, Writing};
use super::{Change, Held, Row, Slice, Written};
use crate::tree::{Around, Tree};

/// The slices of a picture so far, and the trees that are being changed.
#[derive(Default)]
pub(crate) struct Desk {
    held: VecDeque<Held>,
    free: Vec<Tree>,
    // The first tree of the slice each tree is in.
    owners: Vec<Option<usize>>,
}

impl Desk {
    /// Begins a picture of `count` trees.
    pub(crate) fn begin(&mut self, count: usize) {
        self.owners.clear();
        self.owners.resize(count, None);
    }

    fn around(&self, [across, down]: [usize; 2], width: usize) -> Around {
        let at = down * width + across;
        let is_owned =
            |is_inside: bool, back: usize| is_inside && self.owners[at - back] == self.owners[at];
        Around {
            left: is_owned(across > 0, 1),
            above: is_owned(down > 0, width),
            above_right: is_owned(down > 0 && across + 1 < width, width.saturating_sub(1)),
            above_left: is_owned(down > 0 && across > 0, width + 1),
        }
    }

    /// Reads the tree number `address` of `slice`.
    fn read(&mut self, slice: &mut Read, address: usize) -> Option<&Held> {
        let Slice { way, head, .. } = slice.slice;
        let across = way.film.trees()[0];
        self.owners.get_mut(address)?.replace(head.address);
        let at = [address % across, address / across];
        let place = (at, self.around(at, across));
        let begins = at[0] == 0 && address > head.address && way.pictures.has_rows_apart;
        let row = match (begins, place.1.above_right) {
            (false, _) => Row::GoesOn,
            (true, false) => Row::Begins,
            (true, true) => Row::Follows,
        };
        let mut tree = self.free.pop().unwrap_or_else(Tree::new);
        tree.levels.hides_signs = way.pictures.hides_signs;
        let is_last = slice.next(&mut tree, place, row)?;
        self.held.push_back(Held {
            tree,
            place,
            row,
            is_last,
        });
        self.held.back()
    }

    /// Reads on until `count` trees are held or the slice ends. `address` is the next
    /// tree, or `None` once there is none.
    fn read_on(
        &mut self,
        (slice, address): (&mut Read, &mut Option<usize>),
        count: usize,
        change: &mut impl Change,
    ) -> Option<()> {
        while self.held.len() < count {
            let Some(next) = *address else {
                break;
            };
            let held = self.read(slice, next)?;
            change.see(&held.tree, held.place);
            *address = (!held.is_last).then_some(next + 1);
        }
        Some(())
    }
}

/// Reads `slice`, has `change` make each of its trees smaller, and writes it. `None`
/// where it does not end where it should.
pub(crate) fn rewrite(slice: Slice, desk: &mut Desk, change: &mut impl Change) -> Option<Written> {
    let left = desk.held.drain(..).map(|held| held.tree);
    desk.free.extend(left);
    let mut read = Read::new(slice)?;
    let mut writing = Writing::new(slice);
    let mut address = Some(slice.head.address);
    let count = 1 + change.ahead();
    loop {
        desk.read_on((&mut read, &mut address), count, change)?;
        let Some(mut held) = desk.held.pop_front() else {
            break;
        };
        change.change(&mut held.tree, held.place);
        writing.next(&mut held);
        change.written(&held.tree);
        desk.free.push(held.tree);
    }
    read.is_whole().then(|| writing.end())
}
