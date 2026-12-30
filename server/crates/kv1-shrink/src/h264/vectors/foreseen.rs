use super::motion::{Motion, Motions};
use crate::h264::block::{Cut, Part, number_of};
use crate::tree::Around;

/// A square whose motions are being found.
pub(crate) struct Place<'a> {
    pub(super) motions: &'a mut Motions,
    /// Where its first is.
    pub(super) begins: usize,
    around: Around,
}

type Vector = [i16; 2];
/// The number of a picture in one list, and a vector.
type Beside = (i8, Vector);

/// Which squares round the one number `address` belong to a slice that begins at `first`.
pub(crate) fn around(across: usize, (address, first): (usize, usize)) -> Around {
    let column = address % across;
    let is_owned = |is_inside: bool, back: usize| is_inside && address >= first + back;
    Around {
        left: is_owned(column > 0, 1),
        above: is_owned(true, across),
        above_right: is_owned(column + 1 < across, across - 1),
        above_left: is_owned(column > 0, across + 1),
    }
}

fn middle(three: [i16; 3]) -> i16 {
    let [one, other, last] = three;
    one.min(other).max(one.max(other).min(last))
}

impl<'a> Place<'a> {
    pub(super) fn new(motions: &'a mut Motions, (address, first): (usize, usize)) -> Self {
        Self {
            begins: motions.begins(address),
            around: around(motions.across, (address, first)),
            motions,
        }
    }

    pub(super) fn fill(&mut self, part: Part, motion: Motion) {
        let stride = self.motions.stride();
        let begins = self.begins + part.at[1] * stride + part.at[0];
        for row in 0..part.size[1] {
            let from = begins + row * stride;
            self.motions.each[from..from + part.size[0]].fill(motion);
        }
    }

    fn near(&self, [across, down]: [isize; 2]) -> &Motion {
        let stride = self.motions.stride() as isize;
        let at = self.begins as isize + down * stride + across;
        &self.motions.each[at as usize]
    }

    /// Whether what lies there was read before a part that begins at `at`.
    fn is_there(&self, [across, down]: [isize; 2], at: [usize; 2]) -> bool {
        let Around {
            left,
            above,
            above_right,
            above_left,
        } = self.around;
        match (across, down) {
            (..0, ..0) => above_left,
            (4.., ..0) => above_right,
            (_, ..0) => above,
            (..0, _) => left,
            (4.., _) => false,
            _ => number_of([across as usize, down as usize]) < number_of(at),
        }
    }

    /// What is at the left of a part, above it, and further along above it, or at the
    /// corner where that is not there.
    fn beside(&self, list: usize, part: Part) -> [Option<Beside>; 3] {
        let [across, down] = part.at.map(|at| at as isize);
        let of = |at: [isize; 2]| {
            self.is_there(at, part.at).then(|| {
                let motion = self.near(at);
                (motion.numbers[list], motion.vectors[list])
            })
        };
        let further = of([across + part.size[0] as isize, down - 1]);
        [
            of([across - 1, down]),
            of([across, down - 1]),
            further.or_else(|| of([across - 1, down - 1])),
        ]
    }

    /// The vector a part most likely has that is drawn from the picture `number` of
    /// `list`.
    pub(super) fn foreseen(
        &self,
        (list, number): (usize, i8),
        part: Part,
        half: Option<(Cut, usize)>,
    ) -> Vector {
        let beside = self.beside(list, part);
        let likely = match half {
            Some((Cut::Across, 0)) => Some(1),
            Some((Cut::Across, _)) | Some((Cut::Down, 0)) => Some(0),
            Some((Cut::Down, _)) => Some(2),
            _ => None,
        };
        if let Some((of, vector)) = likely.and_then(|nth: usize| beside[nth])
            && of == number
        {
            return vector;
        }
        among(beside, number)
    }

    /// The vector of a square that is skipped.
    pub(super) fn skipped(&self) -> Vector {
        let beside = self.beside(0, Part::WHOLE);
        let stays = |beside: Option<Beside>| beside.is_none_or(|beside| beside == (0, [0; 2]));
        if stays(beside[0]) || stays(beside[1]) {
            return [0; 2];
        }
        among(beside, 0)
    }

    /// The nearest picture of `list` the square may be drawn from by those beside it, and
    /// its vector. A number below nothing where there is none.
    pub(super) fn nearest(&self, list: usize) -> Beside {
        let beside = self.beside(list, Part::WHOLE);
        let numbers = beside.iter().flatten().map(|(number, _)| *number);
        let number = numbers.filter(|number| *number >= 0).min();
        number.map_or((-1, [0; 2]), |number| (number, among(beside, number)))
    }
}

/// The vector of the one that comes from the picture `number`, or the middle one.
fn among(beside: [Option<Beside>; 3], number: i8) -> Vector {
    const NOTHING: Beside = (-1, [0; 2]);
    let [left, above, further] = beside;
    if above.is_none() && further.is_none() {
        return left.unwrap_or(NOTHING).1;
    }
    let three = beside.map(|beside| beside.unwrap_or(NOTHING));
    let mut same = three.iter().filter(|(of, _)| *of == number);
    if let (Some((_, vector)), None) = (same.next(), same.next()) {
        return *vector;
    }
    [0, 1].map(|side| middle(three.map(|(_, vector)| vector[side])))
}
