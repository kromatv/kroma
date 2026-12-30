//! What is added to a square once it is drawn: as the film has it, and as it becomes.

use super::piece::{Piece, Sort};
use super::{Draw, Table};
use crate::coarser::Step;
use crate::h264::block::{BLOCKS, Block, EVENS, PLACES};
use crate::h264::levels::{Levels, Which};
use crate::h264::scale::{FOUR, Scale};
use crate::h264::turns::{self, Rows};
use crate::lanes::Eight;

/// The even ones of a square that is drawn as a whole, in rows of four.
type Evens = [i32; 16];

/// The levels of a square, and which of them each of its blocks has.
type Told<'a> = (&'a Levels, &'a [Which; BLOCKS]);

/// Whether samples are so far off that a level may stand for it.
fn is_far(gap: &Rows, piece: Piece, scale: &Scale) -> bool {
    let farthest = gap
        .iter()
        .fold(Eight::all(0), |most, row| most.most(row.size()));
    let farthest = farthest.each().into_iter().max().unwrap_or_default();
    i32::from(farthest) > scale.near[usize::from(piece.sort == Sort::Eight)]
}

impl Table {
    /// The coefficients the levels of a piece stand for.
    pub(super) fn coefficients(
        &mut self,
        piece: Piece,
        (levels, which): Told,
        scale: &Scale,
    ) -> Rows {
        let (by, to) = (piece.scales(scale), piece.places());
        let (half, bits) = if piece.sort == Sort::Eight {
            (32, 6)
        } else {
            (8, 4)
        };
        let room = &mut self.coefficients;
        *room = [0; 64];
        for (nth, begins) in piece.blocks() {
            let (places, levels) = levels.of(which[nth]);
            for (place, level) in places.iter().zip(levels) {
                let place = usize::from(*place) % to.len();
                let coefficient = (i32::from(*level) * by[place] + half) >> bits;
                room[(begins + usize::from(to[place])) & 63] = coefficient as i16;
            }
        }
        std::array::from_fn(|row| Eight::at(room, 8 * row))
    }

    /// Tells `levels` those in `rows`, which are the ones of a piece.
    fn tell(&mut self, piece: Piece, rows: &Rows, (levels, which): (&mut Levels, &mut [Which])) {
        for (row, to) in rows.iter().zip(self.coefficients.as_chunks_mut().0) {
            *to = row.each();
        }
        let told = |two: usize| u64::from(rows[2 * two].told(rows[2 * two + 1])) << (16 * two);
        let told = (0..4).fold(0, |all, two| all | told(two));
        let to = piece.places();
        for (nth, begins) in piece.blocks() {
            which[nth] = levels.tell(piece.in_order(told >> begins), |place| {
                self.coefficients[(begins + usize::from(to[place & (to.len() - 1)])) & 63]
            });
        }
    }
}

impl Draw<'_> {
    /// Adds what the levels of a piece say to what is drawn of it, and finds those that
    /// bring what it becomes to what it is in the film.
    pub(super) fn piece(&mut self, piece: Piece, block: &mut Block, levels: &mut Levels) {
        if piece.blocks().all(|(nth, _)| block.levels[nth].is_none()) {
            return;
        }
        let aim = self.aim(block);
        let [was, is] = [block.coarseness, aim].map(|coarseness| self.scales.of(coarseness));
        let rows = self.table.coefficients(piece, (levels, &block.levels), was);
        piece.add(&mut self.kept.both[0], &piece.back(&rows));
        let has_any = if piece.is_alone || self.makes_up {
            self.made_up(piece, is, (levels, &mut block.levels))
        } else {
            let by = Step::new([was, is].map(|scale| scale.fours[0] as f32));
            let blocks = piece.blocks().map(|(nth, _)| nth);
            blocks.fold(false, |has_any, nth| {
                let which = &mut block.levels[nth];
                *which = levels.coarsen(*which, |level| by.of(level));
                has_any | !which.is_none()
            })
        };
        if has_any {
            let rows = self.table.coefficients(piece, (levels, &block.levels), is);
            piece.add(&mut self.kept.both[1], &piece.back(&rows));
        }
    }

    /// Finds the levels of a piece by how far both pictures are apart, and says whether
    /// there are any.
    fn made_up(
        &mut self,
        piece: Piece,
        scale: &Scale,
        (levels, which): (&mut Levels, &mut [Which]),
    ) -> bool {
        let gap = piece.gap(&self.kept.both);
        if is_far(&gap, piece, scale) {
            let mut rows = piece.there(&gap);
            if piece.share(scale).of(&mut rows, piece.is_alone) {
                self.table.tell(piece, &rows, (levels, which));
                return true;
            }
        }
        piece
            .blocks()
            .for_each(|(nth, _)| which[nth] = Which::default());
        false
    }

    /// Adds what the levels of a square that is drawn as a whole say, and finds those it
    /// comes to have.
    pub(super) fn whole_levels(&mut self, begins: usize, block: &mut Block, levels: &mut Levels) {
        if block.levels[EVENS].is_none() && block.held & 15 == 0 {
            return;
        }
        let pieces = [0, 4, 8, 12].map(|first| Piece {
            sort: Sort::Fours,
            at: begins + self.offset(first),
            first,
            is_alone: true,
        });
        let aim = self.aim(block);
        let [was, is] = [block.coarseness, aim].map(|coarseness| self.scales.of(coarseness));
        self.add_whole((0, was), &pieces, (levels, &block.levels));
        let mut evens = [0; 16];
        for piece in pieces {
            self.uneven((piece, is), &mut evens, (block, levels));
        }
        turns::evens(&mut evens);
        let evens = evens.map(|even| is.even(even));
        block.levels[EVENS] = levels.tell(told(&evens), |place| evens[place_of_even(place)]);
        self.add_whole((1, is), &pieces, (levels, &block.levels));
    }

    /// Finds the levels of one of the four pieces of a square that are not even, and hands
    /// on what the even ones are found by.
    fn uneven(
        &mut self,
        (piece, scale): (Piece, &Scale),
        evens: &mut Evens,
        (block, levels): (&mut Block, &mut Levels),
    ) {
        let mut rows = piece.there(&piece.gap(&self.kept.both)).map(Eight::each);
        for (nth, begins) in piece.blocks() {
            let [across, down] = PLACES[nth];
            let even = &mut rows[begins / 8][begins % 8];
            evens[across + 4 * down] = i32::from(std::mem::take(even));
        }
        let mut rows = rows.map(|row| Eight::of(&row));
        let which = &mut block.levels[..];
        if block.held & 15 != 0 && piece.share(scale).of(&mut rows, true) {
            self.table.tell(piece, &rows, (levels, which));
        } else {
            piece
                .blocks()
                .for_each(|(nth, _)| which[nth] = Which::default());
        }
    }

    /// Adds what the levels of all four `pieces` of a square say to the picture number
    /// `nth` of both.
    fn add_whole(&mut self, (nth, scale): (usize, &Scale), pieces: &[Piece; 4], told: Told) {
        let evens = evens(told, scale.fours[0]);
        for piece in pieces {
            let rows = self.table.coefficients(*piece, told, scale);
            let mut rows = rows.map(Eight::each);
            for (nth, begins) in piece.blocks() {
                let [across, down] = PLACES[nth];
                rows[begins / 8][begins % 8] = evens[across + 4 * down] as i16;
            }
            let rows = piece.back(&rows.map(|row| Eight::of(&row)));
            piece.add(&mut self.kept.both[nth], &rows);
        }
    }
}

/// Where in rows of four the one that is told as number `place` lies.
fn place_of_even(place: usize) -> usize {
    let at = usize::from(FOUR[place & 15]);
    at & 3 | at >> 3 << 2
}

/// Which of the even ones are not nothing, a bit for each in the order they are told.
fn told(evens: &[i16; 16]) -> u64 {
    let each = (0..16).filter(|place| evens[place_of_even(*place)] != 0);
    each.fold(0, |told, place| told | 1 << place)
}

/// The even coefficients of the blocks of a square.
fn evens((levels, which): Told, scale: i32) -> Evens {
    let mut evens = [0; 16];
    let (places, each) = levels.of(which[EVENS]);
    for (place, level) in places.iter().zip(each) {
        evens[place_of_even(usize::from(*place))] = i32::from(*level);
    }
    turns::evens(&mut evens);
    evens.map(|even| (even * scale + 32) >> 6)
}
