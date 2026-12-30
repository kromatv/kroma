use super::leans::{Lean, leans};
use crate::bits::Bits;

/// The profiles whose pictures hold nothing this cannot read.
const PROFILES: std::ops::RangeInclusive<u32> = 1..=2;
const MOST_LEANS: u32 = 65;
const MOST_LONG: u32 = 33;
const WIDEST: u32 = 1 << 13;

/// What all the pictures of a film are decoded by. Sizes that are powers of two are
/// told by their exponents.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct OfFilm {
    /// How many samples of the luma a picture has across and down.
    pub(crate) size: [i32; 2],
    /// How many bits a sample has.
    pub(crate) depth: i32,
    /// How many bits of a picture's place among the others its slices tell.
    pub(crate) order_width: u32,
    /// The sizes of the smallest block and of a whole tree of them.
    pub(crate) blocks: [u32; 2],
    /// The sizes of the smallest transform and of the largest.
    pub(crate) transforms: [u32; 2],
    /// How often transforms are split at most, in blocks drawn from other pictures
    /// and in those drawn from their own.
    pub(crate) splits: [u32; 2],
    /// Whether a block may be cut a quarter of the way.
    pub(crate) cuts_unevenly: bool,
    /// Whether pictures are smoothed by offsets.
    pub(crate) has_offsets: bool,
    /// The sets of pictures one leans on that slices name by their number.
    pub(crate) leans: Vec<Vec<Lean>>,
    /// How many pictures kept for long there are to choose from, where there may be
    /// any.
    pub(crate) long: Option<u32>,
    /// Whether vectors may be taken from another picture.
    pub(crate) lends_vectors: bool,
    /// Whether the border of a large even block is drawn as straight lines.
    pub(crate) straightens: bool,
}

impl OfFilm {
    /// Reads the plain bytes of a unit after its two first: the number of the set, and
    /// the set. `None` for one of a kind that is not known here.
    pub(crate) fn read(plain: &[u8]) -> Option<(u32, Self)> {
        let mut bits = Bits::of(plain);
        bits.skip(4);
        let layers = bits.number(3);
        bits.skip(1);
        profile(&mut bits, layers);
        let number = bits.small(16);
        let mut film = Self::default();
        film.read_shape(&mut bits, layers);
        film.read_blocks(&mut bits);
        film.read_leans(&mut bits);
        (!bits.is_lost()).then_some((number, film))
    }

    /// How many trees of blocks a picture has across and down.
    pub(crate) fn trees(&self) -> [usize; 2] {
        self.size
            .map(|size| (size as usize).div_ceil(1 << self.blocks[1]))
    }

    fn read_shape(&mut self, bits: &mut Bits, layers: u32) {
        const IN_HALVES: u32 = 1;
        const TEN_BITS: u32 = 2;
        let chroma = bits.small(4);
        bits.lose_if(chroma != IN_HALVES);
        self.size = [(); 2].map(|()| bits.small(WIDEST) as i32);
        bits.lose_if(self.size.contains(&0));
        if bits.is_set() {
            bits.skip_small(4);
        }
        let more = [(); 2].map(|()| bits.small(TEN_BITS + 1));
        bits.lose_if(more[0] != more[1]);
        self.depth = 8 + more[0] as i32;
        self.order_width = 4 + bits.small(13);
        let told = if bits.is_set() { layers + 1 } else { 1 };
        bits.skip_small(3 * told);
    }

    fn read_blocks(&mut self, bits: &mut Bits) {
        let block = 3 + bits.small(4);
        self.blocks = [block, block + bits.small(4)];
        bits.lose_if(self.size.iter().any(|size| size % (1 << block) != 0));
        let transform = 2 + bits.small(4);
        self.transforms = [transform, transform + bits.small(4)];
        self.splits = [(); 2].map(|()| bits.small(5));
        bits.lose_if(!(4..=6).contains(&self.blocks[1]) || self.transforms[1] > 5);
        let has_scales = bits.is_set();
        self.cuts_unevenly = bits.is_set();
        self.has_offsets = bits.is_set();
        let has_raw_blocks = bits.is_set();
        bits.lose_if(has_scales || has_raw_blocks);
    }

    fn read_leans(&mut self, bits: &mut Bits) {
        for _ in 0..bits.small(MOST_LEANS) {
            let next = leans(bits, &self.leans, false);
            self.leans.push(next);
        }
        self.long = bits.is_set().then(|| bits.small(MOST_LONG));
        let told = self.long.unwrap_or_default() * (self.order_width + 1);
        bits.skip(told as usize);
        self.lends_vectors = bits.is_set();
        self.straightens = bits.is_set();
    }
}

// What a player has to be able to do, for the whole film and for each of its layers.
fn profile(bits: &mut Bits, layers: u32) {
    const PROFILE: usize = 88;
    const LEVEL: usize = 8;
    const LAYERS: u32 = 8;
    bits.skip(3);
    let profile = bits.number(5);
    bits.lose_if(!PROFILES.contains(&profile));
    bits.skip(PROFILE + LEVEL - 8);
    if layers == 0 {
        return;
    }
    let told: Vec<[bool; 2]> = (0..layers)
        .map(|_| [bits.is_set(), bits.is_set()])
        .collect();
    bits.skip(2 * (LAYERS - layers) as usize);
    for [has_profile, has_level] in told {
        bits.skip(PROFILE * usize::from(has_profile) + LEVEL * usize::from(has_level));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bits::Written;

    const NUMBER: u32 = 3;

    /// A film of ten bits, whose record says of each of two layers under the whole
    /// whether it has a profile and a level of its own.
    fn told(layers: [[bool; 2]; 2]) -> Vec<u8> {
        let mut says = Written::default();
        says.number(0, 4);
        says.number(2, 3);
        says.bit(true);
        says.number(2, 8);
        says.number(0, 32);
        says.number(0, 32);
        says.number(0, 24);
        layers.into_iter().flatten().for_each(|has| says.bit(has));
        says.number(0, 12);
        for [has_profile, has_level] in layers {
            says.number(u32::MAX, if has_profile { 32 } else { 0 });
            says.number(u32::MAX, if has_profile { 32 } else { 0 });
            says.number(u32::MAX, if has_profile { 24 } else { 0 });
            says.number(u32::MAX, if has_level { 8 } else { 0 });
        }
        for number in [NUMBER, 1, 1920, 1080] {
            says.small(number);
        }
        says.bit(false);
        for number in [2, 2, 4] {
            says.small(number);
        }
        says.bit(true);
        for number in [4, 2, 1, 4, 2, 1, 4, 2, 1, 0, 3, 0, 3, 1, 1] {
            says.small(number);
        }
        says.number(0b0110, 4);
        says.small(0);
        says.number(0b011, 3);
        says.end()
    }

    #[test]
    fn a_film_is_read_after_what_is_said_of_each_of_its_layers() {
        for layers in [
            [[false; 2]; 2],
            [[true, false], [false, true]],
            [[true; 2]; 2],
        ] {
            let (number, film) = OfFilm::read(&told(layers)).expect("a film known here");

            assert_eq!(number, NUMBER);
            assert_eq!((film.size, film.depth), ([1920, 1080], 10));
            assert_eq!((film.order_width, film.blocks), (8, [3, 6]));
            assert_eq!((film.transforms, film.splits), ([2, 5], [1, 1]));
            assert!(film.cuts_unevenly && film.has_offsets);
            assert!(film.lends_vectors && film.straightens);
        }
    }
}
