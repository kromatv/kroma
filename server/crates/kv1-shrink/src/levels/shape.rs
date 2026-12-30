use super::PLACES;

const LAST_ACROSS: u8 = 53;
const LAST_DOWN: u8 = 71;
const HOLDS: [u8; 2] = [89, 91];
const IS_LEVEL: [u8; 2] = [93, 120];
const IS_DEEP: [u8; 2] = [137, 153];
const IS_DEEPER: [u8; 2] = [161, 165];

/// The order the places of a block are written in, the last of them first.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Order {
    /// From corner to corner.
    Aslant,
    /// Row after row.
    Across,
    /// Column after column.
    Down,
}

/// How the levels of blocks of one size, one order and one kind of plane are written:
/// what lies where, and by which states each flag is foreseen.
pub(crate) struct Shape {
    pub(super) is_down: bool,
    pub(super) is_luma: bool,
    /// The states that foresee how far across and down the last level is.
    pub(super) last: [u8; 2],
    pub(super) last_shift: u32,
    pub(super) last_longest: u32,
    pub(super) holds: u8,
    pub(super) is_deep: u8,
    pub(super) is_deeper: u8,
    /// The states that foresee which places hold a level: in the group of the lowest
    /// frequencies, then in the others, by which groups beside theirs hold one.
    pub(super) is_level: [[u8; PLACES]; 8],
    /// Each group, by its number.
    pub(super) groups: Vec<At>,
    /// The column and the row of each place of a group.
    pub(crate) places: [(u8, u8); PLACES],
    numbers: Vec<u8>,
    place_numbers: [u8; PLACES],
    /// The numbers of the four groups of the lowest frequencies, the last first.
    pub(crate) lowest: Vec<usize>,
}

/// Where a group is in its block.
#[derive(Clone, Copy, Debug)]
pub(super) struct At {
    pub(super) column: u8,
    pub(super) row: u8,
    /// Bits that stand for it, for the group at its right and for the one below.
    pub(super) bits: [u64; 3],
}

/// The shapes of every block there may be.
pub(crate) struct Shapes(Vec<Shape>);

impl Shapes {
    pub(crate) fn new() -> Self {
        let sizes = (2..=5).flat_map(|size| [true, false].map(|is_luma| (size, is_luma)));
        let orders = [Order::Aslant, Order::Across, Order::Down];
        Self(
            sizes
                .flat_map(|(size, is_luma)| orders.map(|order| Shape::new(size, is_luma, order)))
                .collect(),
        )
    }

    /// That of blocks of `1 << size` samples a side.
    #[inline(always)]
    pub(crate) fn of(&self, size: u32, is_luma: bool, order: Order) -> &Shape {
        &self.0[(size as usize - 2) * 6 + usize::from(!is_luma) * 3 + order as usize]
    }
}

impl Shape {
    fn new(size: u32, is_luma: bool, order: Order) -> Self {
        let kind = usize::from(!is_luma);
        let side = 1 << (size - 2);
        let groups = ordered(side, order);
        let places = ordered(4, order);
        let numbers = numbers(&groups, side);
        let (ahead, last_shift) = if is_luma {
            (3 * (size - 2) + ((size - 1) >> 2), (size + 1) >> 2)
        } else {
            (15, size - 2)
        };
        Self {
            is_down: order == Order::Down,
            is_luma,
            last: [LAST_ACROSS, LAST_DOWN].map(|at| at + ahead as u8),
            last_shift,
            last_longest: 2 * size - 1,
            holds: HOLDS[kind],
            is_deep: IS_DEEP[kind],
            is_deeper: IS_DEEPER[kind],
            is_level: is_level((size, is_luma, order), &places),
            lowest: lowest(&groups),
            groups: groups.into_iter().map(|at| At::new(at, side)).collect(),
            place_numbers: std::array::from_fn(|at| self::numbers(&places, 4)[at]),
            places: std::array::from_fn(|at| places[at]),
            numbers,
        }
    }

    /// The group and the place in it that lie `across` and `down` in a block.
    #[inline(always)]
    pub(super) fn place(&self, [across, down]: [u32; 2]) -> (usize, usize) {
        let side = self.last_longest.div_ceil(2) - 2;
        let group = self.numbers[((down >> 2 << side) + (across >> 2)) as usize];
        let place = self.place_numbers[((down & 3) << 2 | across & 3) as usize];
        (usize::from(group), usize::from(place))
    }

    /// The number of the place that is `raster` by rows.
    #[inline(always)]
    pub(super) fn number_of_place(&self, raster: usize) -> u8 {
        self.place_numbers[raster & (PLACES - 1)]
    }

    /// The column and the row of the group number `number`.
    #[inline(always)]
    pub(crate) fn group(&self, number: u8) -> (usize, usize) {
        let at = self.groups[usize::from(number)];
        (usize::from(at.column), usize::from(at.row))
    }

    /// How many groups a block has.
    pub(crate) fn count(&self) -> usize {
        self.groups.len()
    }
}

impl At {
    fn new((column, row): (u8, u8), side: usize) -> Self {
        let bit = |column: u8, row: u8| {
            let is_there = usize::from(column) < side && usize::from(row) < side;
            u64::from(is_there) << (8 * (row % 8) + column % 8)
        };
        Self {
            column,
            row,
            bits: [bit(column, row), bit(column + 1, row), bit(column, row + 1)],
        }
    }
}

// The columns and rows of a square of `side` things a side.
fn ordered(side: usize, order: Order) -> Vec<(u8, u8)> {
    let all = (0..side * side).map(|at| ((at % side) as u8, (at / side) as u8));
    let mut all: Vec<(u8, u8)> = all.collect();
    all.sort_by_key(|(column, row)| match order {
        Order::Aslant => (column + row, *column),
        Order::Across => (*row, *column),
        Order::Down => (*column, *row),
    });
    all
}

fn numbers(ordered: &[(u8, u8)], side: usize) -> Vec<u8> {
    let mut numbers = vec![0; ordered.len()];
    for (number, (column, row)) in ordered.iter().enumerate() {
        numbers[usize::from(*row) * side + usize::from(*column)] = number as u8;
    }
    numbers
}

/// The numbers of the groups of the first eight rows and columns, the last first.
fn lowest(groups: &[(u8, u8)]) -> Vec<usize> {
    let numbers = (0..groups.len()).rev();
    numbers
        .filter(|at| groups[*at].0 < 2 && groups[*at].1 < 2)
        .collect()
}

/// The state that foresees the first places of the groups of a block, among those of
/// its plane.
fn first_state(size: u32, is_luma: bool, order: Order) -> u8 {
    match (size, is_luma) {
        (2, _) => 0,
        (3, true) if order != Order::Aslant => 15,
        (3, _) => 9,
        (_, true) => 21,
        (_, false) => 12,
    }
}

fn is_level((size, is_luma, order): (u32, bool, Order), places: &[(u8, u8)]) -> [[u8; PLACES]; 8] {
    const OF_SMALLEST: [u8; PLACES] = [0, 1, 4, 5, 2, 3, 4, 5, 6, 6, 8, 8, 7, 7, 8, 8];
    const BESIDE: [[u8; PLACES]; 4] = [
        [2, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [2, 2, 2, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
        [2, 1, 0, 0, 2, 1, 0, 0, 2, 1, 0, 0, 2, 1, 0, 0],
        [2; PLACES],
    ];
    let first = first_state(size, is_luma, order);
    let base = IS_LEVEL[usize::from(!is_luma)];
    std::array::from_fn(|which| {
        let is_first = which < 4;
        let map = if size == 2 {
            &OF_SMALLEST
        } else {
            &BESIDE[which % 4]
        };
        let ahead = first + 3 * u8::from(is_luma && !is_first);
        std::array::from_fn(|place| {
            let (column, row) = places[place];
            match place {
                0 if is_first => base,
                _ => base + ahead + map[usize::from(row * 4 + column)],
            }
        })
    })
}
