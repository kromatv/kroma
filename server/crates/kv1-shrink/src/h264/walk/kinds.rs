use super::Walk;
use crate::h264::block::{Block, Cut, Face, Moves, Quarter};
use crate::h264::code::DEEP;
use crate::h264::levels::LevelCoder;
use crate::sets::Kind;

/// Which states foresee how a square is drawn from its own picture.
struct Alone {
    /// The first of all, and those of what comes after it.
    first: usize,
    after: usize,
    /// How much further two of them are in a slice where there are no others.
    apart: usize,
}

const FIRST: usize = 3;
const AMONG_ONE: Alone = Alone {
    first: 17,
    after: 17,
    apart: 0,
};
const AMONG_BOTH: Alone = Alone {
    first: 32,
    after: 32,
    apart: 0,
};

/// The lists the two halves of a square cut in two are drawn from, by the number of their
/// kind less two.
const HALVES: [[u8; 2]; 9] = [
    [1, 1],
    [2, 2],
    [1, 2],
    [2, 1],
    [1, 3],
    [2, 3],
    [3, 1],
    [3, 2],
    [3, 3],
];

/// How a quarter of a square moves that may be drawn from both lists, by its number.
const QUARTERS: [(Cut, u8); 13] = [
    (Cut::Whole, 0),
    (Cut::Whole, 1),
    (Cut::Whole, 2),
    (Cut::Whole, 3),
    (Cut::Across, 1),
    (Cut::Down, 1),
    (Cut::Across, 2),
    (Cut::Down, 2),
    (Cut::Across, 3),
    (Cut::Down, 3),
    (Cut::Quarters, 1),
    (Cut::Quarters, 2),
    (Cut::Quarters, 3),
];

impl<C: LevelCoder> Walk<'_, C> {
    /// How a square that is not skipped is drawn.
    pub(super) fn kind(&mut self, block: &mut Block) -> Option<()> {
        let moves = block.moves;
        match self.rules.head.kind {
            Kind::Alone => {
                let first = FIRST + self.near.count(|of| of.is_there && of.face != Face::Small);
                let after = Alone {
                    first,
                    after: FIRST + 2,
                    apart: 1,
                };
                self.alone(block, &after)
            }
            Kind::One => self.drawn_from_one(block),
            Kind::Both => self.drawn_from_both(block),
        }?;
        if !C::READS {
            block.moves = moves;
        }
        if block.face == Face::Small {
            self.eights(block);
        }
        Some(())
    }

    fn alone(&mut self, block: &mut Block, states: &Alone) -> Option<()> {
        let is_whole = self
            .coder
            .flag(states.first, matches!(block.face, Face::Whole(_)));
        if !is_whole {
            block.face = Face::Small;
            return Some(());
        }
        let is_uncoded = self.coder.ends(false);
        if is_uncoded {
            return None;
        }
        let Alone { after, apart, .. } = *states;
        let way = match block.face {
            Face::Whole(way) => way,
            _ => 0,
        };
        let has_luma = self.coder.flag(after + 1, block.held & 15 != 0);
        let chroma = block.held >> 4;
        let has_chroma = self.coder.flag(after + 2, chroma > 0);
        let is_full = has_chroma && self.coder.flag(after + 2 + apart, chroma > 1);
        let high = self.coder.flag(after + 3 + apart, way & 2 != 0);
        let low = self.coder.flag(after + 3 + 2 * apart, way & 1 != 0);
        block.face = Face::Whole(u8::from(high) << 1 | u8::from(low));
        let chroma = u8::from(has_chroma) + u8::from(is_full);
        block.held = u8::from(has_luma) * 15 + (chroma << 4);
        Some(())
    }

    fn drawn_from_one(&mut self, block: &mut Block) -> Option<()> {
        if self.coder.flag(14usize, block.is_alone()) {
            return self.alone(block, &AMONG_ONE);
        }
        let is_halved = matches!(block.moves.cut, Cut::Across | Cut::Down);
        block.moves.cut = if self.coder.flag(15usize, is_halved) {
            let is_across = self.coder.flag(17usize, block.moves.cut == Cut::Across);
            if is_across { Cut::Across } else { Cut::Down }
        } else if self.coder.flag(16usize, block.moves.cut == Cut::Quarters) {
            Cut::Quarters
        } else {
            Cut::Whole
        };
        block.face = Face::Moved;
        for quarter in &mut block.moves.quarters {
            quarter.lists = 1;
            if block.moves.cut == Cut::Quarters {
                quarter.cut = self.quarter_of_one(quarter.cut);
            }
        }
        Some(())
    }

    fn quarter_of_one(&mut self, cut: Cut) -> Cut {
        if self.coder.flag(21usize, cut == Cut::Whole) {
            return Cut::Whole;
        }
        if !self.coder.flag(22usize, cut != Cut::Across) {
            return Cut::Across;
        }
        if self.coder.flag(23usize, cut == Cut::Down) {
            return Cut::Down;
        }
        Cut::Quarters
    }

    fn drawn_from_both(&mut self, block: &mut Block) -> Option<()> {
        const FROM: usize = 27;
        let more = self.near.count(|of| of.is_there && !of.is_foreseen);
        if !self.coder.flag(FROM + more, !block.is_foreseen()) {
            block.move_as((Cut::Whole, [0; 2]));
            return Some(());
        }
        let told = told(block);
        if !self.coder.flag(FROM + 3, told.is_some()) {
            let is_second = block.moves.quarters[0].lists == 2;
            let list = 1 + u8::from(self.coder.flag(FROM + 5, is_second));
            block.move_as((Cut::Whole, [list; 2]));
            return Some(());
        }
        self.halves(block, told.unwrap_or_default())
    }

    /// How a square moves that is not drawn from one picture alone as a whole.
    fn halves(&mut self, block: &mut Block, told: usize) -> Option<()> {
        let mut bits = self.bits(31, (1, told >> 4)) << 3;
        bits |= self.bits(32, (3, told >> 1));
        match bits {
            0 => block.move_as((Cut::Whole, [3; 2])),
            13 => return self.alone(block, &AMONG_BOTH),
            14 => block.move_as((Cut::Down, [2, 1])),
            15 => return self.quarters(block),
            1..8 => block.move_as(halved(bits - 1)?),
            _ => {
                let last = self.bits(32, (1, told));
                block.move_as(halved(2 * bits + last - 8)?);
            }
        }
        Some(())
    }

    /// The lowest `width` bits of a number, all foreseen by one state, the highest first.
    fn bits(&mut self, state: usize, (width, told): (usize, usize)) -> usize {
        let bits = (0..width).rev();
        bits.fold(0, |read, nth| {
            read << 1 | usize::from(self.coder.flag(state, told >> nth & 1 == 1))
        })
    }

    fn quarters(&mut self, block: &mut Block) -> Option<()> {
        block.face = Face::Moved;
        block.moves.cut = Cut::Quarters;
        for quarter in &mut block.moves.quarters {
            self.quarter_of_both(quarter);
        }
        Some(())
    }

    /// The first of the numbers that are told by as many bits as `told`, and by how many.
    fn first_of(&mut self, from: usize, told: usize) -> (usize, usize) {
        if !self.coder.flag(from, told > 0) {
            return (0, 0);
        }
        if !self.coder.flag(from + 1, told > 2) {
            return (1, 1);
        }
        if !self.coder.flag(from + 2, told > 6) {
            return (3, 2);
        }
        if self.coder.flag(from + 3, told > 10) {
            return (11, 1);
        }
        (7, 2)
    }

    fn quarter_of_both(&mut self, quarter: &mut Quarter) {
        const FROM: usize = 36;
        let is_so = |of: &(Cut, u8)| *of == (quarter.cut, quarter.lists);
        let told = QUARTERS.iter().position(is_so).unwrap_or_default();
        let (first, width) = self.first_of(FROM, told);
        let nth = first + self.bits(FROM + 3, (width, told.wrapping_sub(first)));
        let (cut, lists) = QUARTERS[nth];
        *quarter = Quarter {
            cut,
            lists,
            numbers: [0; 2],
        };
    }

    /// Whether the levels of a square are those of squares of eight.
    pub(super) fn eights(&mut self, block: &mut Block) {
        if !self.rules.pictures.has_eights {
            return;
        }
        let more = self.near.count(|of| of.is_in_eights);
        block.is_in_eights = self.coder.flag(DEEP + more, block.is_in_eights);
    }
}

/// The five bits that tell how `block` moves, the last of which may be left out. `None`
/// for one that moves as a whole, from one list.
fn told(block: &Block) -> Option<usize> {
    let lists = [block.moves.quarters[0].lists, block.moves.quarters[3].lists];
    match (block.moves.cut, lists) {
        _ if block.is_alone() => Some(13 << 1),
        (Cut::Whole, [3, _]) => Some(0),
        (Cut::Whole, _) => None,
        (Cut::Quarters, _) => Some(15 << 1),
        (Cut::Down, [2, 1]) => Some(14 << 1),
        (cut, _) => {
            let nth = HALVES.iter().position(|of| *of == lists)?;
            let number = 2 * nth + usize::from(cut == Cut::Down);
            Some(if number < 7 {
                (number + 1) << 1
            } else {
                number + 8
            })
        }
    }
}

/// How a square moves that is cut in two, by the number of its kind.
fn halved(number: usize) -> Option<(Cut, [u8; 2])> {
    let cut = [Cut::Across, Cut::Down][number % 2];
    Some((cut, *HALVES.get(number / 2)?))
}

impl Block {
    /// Is drawn from other pictures, cut in two at most, each half from the lists told.
    fn move_as(&mut self, (cut, lists): (Cut, [u8; 2])) {
        self.face = Face::Moved;
        self.moves = Moves::of(cut, lists);
    }
}
