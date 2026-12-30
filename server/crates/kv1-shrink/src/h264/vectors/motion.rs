/// Where four samples a side come from.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(C, align(4))]
pub(crate) struct Motion {
    pub(crate) vectors: [[i16; 2]; 2],
    /// Which picture of each list they come from, or less than nothing.
    pub(crate) numbers: [i8; 2],
    /// Its number among all the picture is drawn from.
    pub(crate) from: [i8; 2],
}

/// Where each four samples a side of a picture come from.
#[derive(Clone, Debug, Default)]
pub(crate) struct Motions {
    pub(super) each: Vec<Motion>,
    /// How many squares of sixteen it is across.
    pub(super) across: usize,
    /// The places of the pictures it is drawn from.
    pictures: Vec<i32>,
}

impl Motion {
    pub(crate) const NONE: Self = Self {
        vectors: [[0; 2]; 2],
        numbers: [-1; 2],
        from: [-1; 2],
    };

    pub(crate) fn is_from(&self, list: usize) -> bool {
        self.numbers[list] >= 0
    }
}

impl Motions {
    /// Forgets the pictures it was drawn from, for another picture of the given size, in
    /// squares of sixteen.
    pub(crate) fn begin(&mut self, [across, down]: [usize; 2]) {
        self.across = across;
        self.each.resize(16 * across * down, Motion::NONE);
        self.pictures.clear();
    }

    /// The number of the picture at the place `order`.
    pub(super) fn number_of(&mut self, order: i32) -> i8 {
        let at = self.pictures.iter().position(|of| *of == order);
        at.unwrap_or_else(|| {
            self.pictures.push(order);
            self.pictures.len() - 1
        }) as i8
    }

    /// The place of the picture number `number`.
    pub(super) fn order_of(&self, number: i8) -> i32 {
        self.pictures[number as usize]
    }

    /// Where the motions of the square number `address` begin.
    #[inline(always)]
    pub(crate) fn begins(&self, address: usize) -> usize {
        4 * (address % self.across) + 16 * self.across * (address / self.across)
    }

    /// How far a row of motions is from the next.
    pub(crate) fn stride(&self) -> usize {
        4 * self.across
    }

    #[inline(always)]
    pub(crate) fn at(&self, at: usize) -> &Motion {
        &self.each[at]
    }
}
