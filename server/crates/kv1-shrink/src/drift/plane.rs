use crate::lanes::Eight;

/// How far vectors may leave a picture and still find samples.
pub(super) const ROOM: usize = 48;

/// How far a plane is from that of the film, at half its size, with room round it.
/// The two planes of the chroma are one, sample by sample.
#[derive(Clone, Debug, Default)]
pub(crate) struct Plane {
    pub(crate) each: Vec<i16>,
    pub(crate) stride: usize,
    pub(super) begins: usize,
    pub(super) size: [usize; 2],
}

/// The samples of a whole plane, before and after.
pub(crate) struct Pair<'a> {
    pub(crate) was: &'a [i16],
    pub(crate) is: &'a [i16],
    pub(crate) stride: usize,
}

impl Plane {
    /// One no picture has drifted in yet, `across` numbers wide.
    pub(crate) fn new([across, down]: [usize; 2]) -> Self {
        let stride = (across + 2 * ROOM + 7) & !7;
        Self {
            each: vec![0; stride * (down + 2 * ROOM) + 16],
            stride,
            begins: ROOM * stride + ROOM,
            size: [across, down],
        }
    }

    /// Where the number `across` and `down` is.
    #[inline(always)]
    pub(crate) fn at(&self, [across, down]: [usize; 2]) -> usize {
        self.begins + down * self.stride + across
    }

    /// Repeats the outermost numbers all round the picture, `STEP` planes at once.
    pub(crate) fn repeat_edges<const STEP: usize>(&mut self) {
        let [across, down] = self.size;
        for row in self
            .each
            .chunks_exact_mut(self.stride)
            .skip(ROOM)
            .take(down)
        {
            for plane in 0..STEP {
                let ends = [row[ROOM + plane], row[ROOM + across - STEP + plane]];
                for (begins, end) in [0, ROOM + across].into_iter().zip(ends) {
                    let room = row[begins..begins + ROOM].iter_mut();
                    room.skip(plane)
                        .step_by(STEP)
                        .for_each(|number| *number = end);
                }
            }
        }
        let row = |row: usize| row * self.stride..(row + 1) * self.stride;
        for nth in 0..ROOM {
            self.each.copy_within(row(ROOM), nth * self.stride);
            self.each
                .copy_within(row(ROOM + down - 1), (ROOM + down + nth) * self.stride);
        }
    }

    /// Takes how far apart the two of `pair` are as one of the `STEP` planes held
    /// here.
    pub(crate) fn measure<'a, const STEP: usize>(&mut self, pair: &Pair<'a>, plane: usize) {
        let [across, down] = self.size;
        for y in 0..down {
            let twos = |all: &'a [i16], nth: usize| {
                let row = &all[(2 * y + nth) * pair.stride..][..2 * across / STEP];
                row.as_chunks().0.iter().map(|[one, other]| one + other)
            };
            let is = twos(pair.is, 0).zip(twos(pair.is, 1));
            let was = twos(pair.was, 0).zip(twos(pair.was, 1));
            let begins = self.at([plane, y]);
            let held = self.each[begins..begins + across - plane]
                .iter_mut()
                .step_by(STEP);
            for ((held, is), was) in held.zip(is).zip(was) {
                *held = 2 * (is.0 + is.1 - was.0 - was.1);
            }
        }
    }
}

/// The four numbers from `at` on, `STEP` apart, before four that mean nothing.
#[inline(always)]
pub(super) fn four<const STEP: usize>(plane: &[i16], at: usize) -> Eight {
    let eight = Eight::at(plane, at);
    if STEP == 1 { eight } else { eight.evens(eight) }
}

/// The eight numbers from `at` on, `STEP` apart.
#[inline(always)]
pub(super) fn eight<const STEP: usize>(plane: &[i16], at: usize) -> Eight {
    let eight = Eight::at(plane, at);
    if STEP == 1 {
        eight
    } else {
        eight.evens(Eight::at(plane, at + 8))
    }
}

/// Puts the first four of `numbers` from `at` on, `STEP` apart.
#[inline(always)]
pub(super) fn put_four<const STEP: usize>(plane: &mut [i16], at: usize, numbers: Eight) {
    let there = Eight::at(plane, at);
    let numbers = if STEP == 1 {
        numbers.woven_halves(there.woven_halves(there)[1])[0]
    } else {
        there.with_evens(numbers.woven(numbers)[0])
    };
    numbers.put(plane, at);
}

#[inline(always)]
pub(super) fn put_eight<const STEP: usize>(plane: &mut [i16], at: usize, numbers: Eight) {
    if STEP == 1 {
        return numbers.put(plane, at);
    }
    put_four::<STEP>(plane, at, numbers);
    put_four::<STEP>(plane, at + 8, numbers.woven_halves(numbers)[1]);
}
