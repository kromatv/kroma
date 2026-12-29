use super::tables::BANDS;

// Where `COSTS` has the band, for half of the shortest frame, that frame and
// each of the longer ones.
static PLACES: [[u16; BANDS]; 5] = [
    [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 41, 41, 41, 82, 82, 123, 164, 200, 222,
    ],
    [
        0, 0, 0, 0, 0, 0, 0, 0, 41, 41, 41, 41, 123, 123, 123, 164, 164, 240, 266, 283, 295,
    ],
    [
        41, 41, 41, 41, 41, 41, 41, 41, 123, 123, 123, 123, 240, 240, 240, 266, 266, 305, 318, 328,
        336,
    ],
    [
        123, 123, 123, 123, 123, 123, 123, 123, 240, 240, 240, 240, 305, 305, 305, 318, 318, 343,
        351, 358, 364,
    ],
    [
        240, 240, 240, 240, 240, 240, 240, 240, 305, 305, 305, 305, 343, 343, 343, 351, 351, 370,
        376, 382, 387,
    ],
];

// How many numbers of pulses there are for a band, then the cost of each but
// none, in eighths of a bit less one.
static COSTS: [u8; 392] = [
    40, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
    7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 40, 15, 23, 28, 31, 34, 36, 38, 39, 41, 42, 43, 44, 45, 46, 47,
    47, 49, 50, 51, 52, 53, 54, 55, 55, 57, 58, 59, 60, 61, 62, 63, 63, 65, 66, 67, 68, 69, 70, 71,
    71, 40, 20, 33, 41, 48, 53, 57, 61, 64, 66, 69, 71, 73, 75, 76, 78, 80, 82, 85, 87, 89, 91, 92,
    94, 96, 98, 101, 103, 105, 107, 108, 110, 112, 114, 117, 119, 121, 123, 124, 126, 128, 40, 23,
    39, 51, 60, 67, 73, 79, 83, 87, 91, 94, 97, 100, 102, 105, 107, 111, 115, 118, 121, 124, 126,
    129, 131, 135, 139, 142, 145, 148, 150, 153, 155, 159, 163, 166, 169, 172, 174, 177, 179, 35,
    28, 49, 65, 78, 89, 99, 107, 114, 120, 126, 132, 136, 141, 145, 149, 153, 159, 165, 171, 176,
    180, 185, 189, 192, 199, 205, 211, 216, 220, 225, 229, 232, 239, 245, 251, 21, 33, 58, 79, 97,
    112, 125, 137, 148, 157, 166, 174, 182, 189, 195, 201, 207, 217, 227, 235, 243, 251, 17, 35,
    63, 86, 106, 123, 139, 152, 165, 177, 187, 197, 206, 214, 222, 230, 237, 250, 25, 31, 55, 75,
    91, 105, 117, 128, 138, 146, 154, 161, 168, 174, 180, 185, 190, 200, 208, 215, 222, 229, 235,
    240, 245, 255, 16, 36, 65, 89, 110, 128, 144, 159, 173, 185, 196, 207, 217, 226, 234, 242, 250,
    11, 41, 74, 103, 128, 151, 172, 191, 209, 225, 241, 255, 9, 43, 79, 110, 138, 163, 186, 207,
    227, 246, 12, 39, 71, 99, 123, 144, 164, 182, 198, 214, 228, 241, 253, 9, 44, 81, 113, 142,
    168, 192, 214, 235, 255, 7, 49, 90, 127, 160, 191, 220, 247, 6, 51, 95, 134, 170, 203, 234, 7,
    47, 87, 123, 155, 184, 212, 237, 6, 52, 97, 137, 174, 208, 240, 5, 57, 106, 151, 192, 231, 5,
    59, 111, 158, 202, 243, 5, 55, 103, 147, 187, 224, 5, 60, 113, 161, 206, 248, 4, 65, 122, 175,
    224, 4, 67, 127, 182, 234,
];

/// The numbers of pulses a band can be given, by what each costs.
#[derive(Clone, Copy)]
pub(super) struct Costs(&'static [u8]);

impl Costs {
    /// Of `band` in a frame 2 to the power of `size` times the shortest, which
    /// is less than none for half of it.
    #[inline]
    pub(super) fn of(band: usize, size: i32) -> Self {
        let from = usize::from(PLACES[(size + 1) as usize][band]);
        let count = usize::from(COSTS[from]);
        Self(&COSTS[from..=from + count])
    }

    /// What the most pulses cost.
    #[inline]
    pub(super) fn most(self) -> i32 {
        i32::from(self.0[self.0.len() - 1])
    }

    /// The cost of the number of pulses at `at`, in eighths of a bit.
    #[inline]
    pub(super) fn cost(self, at: usize) -> i32 {
        match at {
            0 => 0,
            at => i32::from(self.0[at]) + 1,
        }
    }

    /// The number of pulses that costs about `bits`.
    #[inline]
    pub(super) fn nearest(self, bits: i32) -> usize {
        let above = self.0[1..].partition_point(|cost| i32::from(*cost) < bits - 1) + 1;
        let above = above.min(self.0.len() - 1);
        let is_below_nearer = bits - self.cost(above - 1) <= self.cost(above) - bits;
        above - usize::from(is_below_nearer)
    }
}

/// How many pulses the number at `at` is.
#[inline]
pub(super) fn pulses(at: usize) -> usize {
    match at {
        0..8 => at,
        _ => (8 + (at & 7)) << ((at >> 3) - 1),
    }
}

#[cfg(test)]
mod tests;
