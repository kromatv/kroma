/// Where a part comes from. What is said of a list it is not drawn from is nothing.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
#[repr(C, align(4))]
pub(crate) struct Motion {
    pub(crate) vectors: [[i16; 2]; 2],
    /// Which picture of each list it comes from.
    pub(crate) numbers: [i8; 2],
    /// Which lists it is drawn from, a bit for each.
    pub(crate) lists: u8,
    // Which picture kept here it is of.
    pub(super) stamp: u8,
}

/// The motion of each four samples of a picture, and what it goes to.
#[derive(Clone, Debug, Default)]
pub(crate) struct Motions {
    each: Vec<Motion>,
    across: usize,
    stamp: u8,
    /// The place of the picture among those shown, and of those in each of its lists.
    pub(crate) order: i32,
    pub(crate) lists: [Vec<i32>; 2],
}

impl Motion {
    #[inline(always)]
    pub(crate) fn is_from(&self, list: usize) -> bool {
        self.lists >> list & 1 == 1
    }
}

impl Motions {
    /// Forgets what is kept, for another picture of the given size.
    pub(crate) fn begin(&mut self, order: i32, size: [i32; 2]) {
        let [across, down] = size.map(|size| size as usize / 4);
        self.across = across + 1;
        self.order = order;
        self.lists.iter_mut().for_each(Vec::clear);
        self.stamp = self.stamp.wrapping_add(1);
        let len = self.across * (down + 2) + 1;
        if self.stamp == 0 || self.each.len() != len {
            self.each.clear();
            self.each.resize(len, Motion::default());
            self.stamp = 1;
        }
    }

    /// Has the picture drawn from `lists`. `None` where a slice before said others.
    pub(crate) fn follow(&mut self, lists: &[Vec<i32>; 2]) -> Option<()> {
        if self.lists.iter().all(Vec::is_empty) {
            self.lists.clone_from(lists);
        }
        (self.lists == *lists).then_some(())
    }

    // Nothing is ever kept round the picture.
    #[inline(always)]
    fn place(&self, [across, down]: [i32; 2]) -> usize {
        ((down >> 2) + 1) as usize * self.across + ((across >> 2) + 1) as usize
    }

    #[inline(always)]
    pub(crate) fn at(&self, at: [i32; 2]) -> Option<Motion> {
        let motion = *self.each.get(self.place(at))?;
        (motion.stamp == self.stamp).then_some(motion)
    }

    /// Whether two motions of this picture do not go to the same places, a sample or
    /// more apart.
    pub(crate) fn are_apart(&self, one: Motion, other: Motion) -> bool {
        let to = |motion: Motion| {
            let lists = (0..2).filter(move |list| motion.is_from(*list));
            lists.map(move |list| {
                let picture = self.lists[list][motion.numbers[list] as usize];
                (picture, motion.vectors[list])
            })
        };
        let mut ones = to(one);
        let mut others = to(other);
        let [a, b] = [ones.next(), ones.next()];
        let [c, d] = [others.next(), others.next()];
        (are_far(a, c) || are_far(b, d)) && (are_far(a, d) || are_far(b, c))
    }

    /// Keeps `motion` for the part that begins at `at`: along its last row and column,
    /// where those after it look, and at each sixteenth sample, where other pictures do.
    #[inline(always)]
    pub(crate) fn keep(&mut self, at: [i16; 2], size: [u8; 2], motion: Motion) {
        let motion = Motion {
            stamp: self.stamp,
            ..motion
        };
        let [across, down] = size.map(|size| usize::from(size) / 4);
        let [aside, above] = at.map(|at| (-at >> 2) as usize & 3);
        let begins = self.place(at.map(i32::from));
        let rows = self.each[begins..].chunks_mut(self.across);
        for (nth, row) in rows.take(down).enumerate() {
            let row = &mut row[..across];
            if nth + 1 == down {
                row.fill(motion);
                continue;
            }
            row[across - 1] = motion;
            if nth & 3 == above {
                let lent = row.iter_mut().skip(aside).step_by(4);
                lent.for_each(|kept| *kept = motion);
            }
        }
    }
}

type To = Option<(i32, [i16; 2])>;

/// Whether two pictures one is drawn from are not the same, or a sample or more is
/// between where they are drawn from.
fn are_far(one: To, other: To) -> bool {
    const SAMPLE: u16 = 4;
    match (one, other) {
        (Some((picture, vector)), Some((of, to))) => {
            picture != of || (0..2).any(|side| vector[side].abs_diff(to[side]) >= SAMPLE)
        }
        (None, None) => false,
        _ => true,
    }
}
