use crate::bits::Bits;

/// What the pictures of a film have in common.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct OfFilm {
    /// How many blocks it is wide and high.
    pub(crate) blocks: [usize; 2],
    /// How many bits tell the number of a picture.
    pub(crate) number_width: u32,
    pub(crate) order: Order,
    /// How many pictures others may still be drawn from are held at most.
    pub(crate) holds: usize,
    /// Whether pictures may be coded as two halves, though none here is.
    pub(crate) may_be_halves: bool,
    /// Whether the vectors taken from another picture are those of the corners of its
    /// quarters.
    pub(crate) takes_corners: bool,
}

/// How a slice tells when its picture is shown.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) enum Order {
    /// By the lowest bits of its place, so many of them.
    Told { width: u32 },
    #[default]
    AsDecoded,
}

/// The kinds of films that say more of their colors.
const WITH_COLORS: [u32; 4] = [100, 110, 122, 244];
/// The kinds without parts that no file for a player has.
const KNOWN: [u32; 3] = [66, 77, 88];

impl OfFilm {
    /// Reads what a unit says after its first byte: the number of the set, and the set.
    /// `None` for one of a kind that is not known here.
    pub(crate) fn read(says: &[u8]) -> Option<(u32, Self)> {
        const HEIGHT_IN_BLOCKS: u32 = 1 << 9;
        let mut bits = Bits::of(says);
        let kind = bits.number(8);
        bits.skip(16);
        let number = bits.small(32);
        bits.lose_if(!WITH_COLORS.contains(&kind) && !KNOWN.contains(&kind));
        if WITH_COLORS.contains(&kind) {
            read_colors(&mut bits);
        }
        let mut film = Self {
            number_width: 4 + bits.small(13),
            order: read_order(&mut bits),
            holds: bits.small(17) as usize,
            ..Self::default()
        };
        bits.skip(1);
        let [across, down] = [(); 2].map(|()| bits.small(HEIGHT_IN_BLOCKS) as usize + 1);
        film.may_be_halves = !bits.is_set();
        let mixes_halves = film.may_be_halves && bits.is_set();
        bits.lose_if(mixes_halves);
        film.blocks = [across, down << u32::from(film.may_be_halves)];
        film.takes_corners = bits.is_set();
        (!bits.is_lost()).then_some((number, film))
    }
}

// Only samples of eight bits, with a quarter as many of each color, are known.
fn read_colors(bits: &mut Bits) {
    const QUARTER: u32 = 1;
    let is_known = bits.small(4) == QUARTER;
    let is_deep = [bits.small(7), bits.small(7)] != [0; 2];
    let [is_plain, has_scales] = [bits.is_set(), bits.is_set()];
    bits.lose_if(!is_known || is_deep || is_plain || has_scales);
}

fn read_order(bits: &mut Bits) -> Order {
    match bits.small(3) {
        0 => Order::Told {
            width: 4 + bits.small(13),
        },
        way => {
            bits.lose_if(way == 1);
            Order::AsDecoded
        }
    }
}
