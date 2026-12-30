use crate::h264::orders::{Lists, Orders};
use crate::h264::sets::{HEAD, Head, Sets, Way, is_set, kind};
use crate::shelf::Drawn;
use crate::units::{plain, push, stuff, units};

/// The kinds of units that are slices: those of any picture, and of one that needs none
/// before it.
const SLICES: [u8; 2] = [1, 5];
/// The kinds that say something of a picture that is not known here.
const UNKNOWN: [u8; 8] = [2, 3, 4, 14, 15, 19, 20, 21];

/// A picture as a file holds it, with what its slices say before their squares.
pub(super) struct Read<'a> {
    /// How many bytes tell the length of a unit.
    width: usize,
    units: Vec<Unit<'a>>,
    /// Its place among those shown.
    pub(super) order: i32,
    /// The places of the pictures that are still there for it.
    pub(super) held: Vec<i32>,
    /// Whether any after it is drawn from it.
    pub(super) is_wanted: bool,
}

struct Unit<'a> {
    bytes: &'a [u8],
    said: Option<Said<'a>>,
}

/// What a slice says of itself.
pub(super) struct Said<'a> {
    pub(super) head: Head,
    pub(super) way: &'a Way,
    /// All it says, its head included.
    pub(super) plain: Vec<u8>,
    /// The places of the pictures of both lists it is drawn from.
    pub(super) lists: [Vec<i32>; 2],
}

/// The places in each list, those of the first picture where one is not there: a slice may
/// have longer lists than there are pictures, as long as it is not drawn from those.
fn filled(lists: Lists) -> Option<[Vec<i32>; 2]> {
    let filled = |list: Vec<Option<i32>>| {
        let first = list.iter().flatten().next().copied();
        let list = list.into_iter();
        list.map(|place| place.or(first)).collect::<Option<_>>()
    };
    let [first, second] = lists.map(filled);
    Some([first?, second?])
}

impl Said<'_> {
    /// The unit of a slice that began with the byte `first`, once its squares are written
    /// as `body` with levels `aim` coarse.
    fn again(&self, first: u8, (aim, body): (i32, &[u8])) -> Vec<u8> {
        let head = self.head.told_again(&self.plain, (self.way, aim));
        let mut again = Vec::with_capacity(HEAD + head.len() + body.len() + body.len() / 64);
        again.push(first);
        stuff(&[&head, body].concat(), &[], &mut again);
        again
    }
}

impl<'a> Unit<'a> {
    fn new(sets: &'a Sets, bytes: &'a [u8]) -> Option<Self> {
        let kind = kind(bytes)?;
        if UNKNOWN.contains(&kind) || is_set(kind) && !sets.holds(bytes) {
            return None;
        }
        if !SLICES.contains(&kind) {
            return Some(Self { bytes, said: None });
        }
        let plain = plain(bytes.get(HEAD..)?);
        let (head, way) = Head::read(bytes[0], &plain, |number| sets.way(number))?;
        let said = Some(Said {
            head,
            way,
            plain,
            lists: Default::default(),
        });
        Some(Self { bytes, said })
    }
}

impl<'a> Read<'a> {
    fn slices(&self) -> impl Iterator<Item = &Said<'a>> {
        self.units.iter().filter_map(|unit| unit.said.as_ref())
    }

    /// What its first slice says.
    pub(super) fn said(&self) -> Option<&Said<'a>> {
        self.slices().next()
    }

    // Whether its slices follow each other from the first square on, and all of them are
    // smoothed as the first.
    fn is_even(&self) -> bool {
        let mut heads = self.slices().map(|said| &said.head);
        let is_first = heads.next().is_some_and(|head| head.first == 0);
        let is_alone = self.slices().nth(1).is_none();
        let smoothing = self.slices().next().map(|said| said.head.smoothing);
        let is_so = |head: &Head| {
            head.first > 0 && Some(head.smoothing) == smoothing && !head.smoothing.stays_inside
        };
        is_first && (is_alone || heads.all(is_so))
    }

    /// The picture with the squares of each slice written again by `slice`, which answers
    /// how coarse its levels are too.
    pub(super) fn rewritten(
        &self,
        mut slice: impl FnMut(&Said) -> Option<(i32, Vec<u8>)>,
    ) -> Option<Vec<u8>> {
        let mut again = Vec::new();
        for Unit { bytes, said } in &self.units {
            let Some(said) = said else {
                push(&mut again, self.width, bytes);
                continue;
            };
            let (aim, body) = slice(said)?;
            push(&mut again, self.width, &said.again(bytes[0], (aim, &body)));
        }
        Some(again)
    }
}

impl<'a> Drawn<'a> for Read<'a> {
    type Sets = Sets;
    type Orders = Orders;

    fn new(sets: &'a Sets, picture: &'a [u8], orders: &mut Orders) -> Option<Self> {
        let units = units(sets.width(), picture)?.into_iter();
        let units = units.map(|unit| Unit::new(sets, unit));
        let mut read = Self {
            width: sets.width(),
            units: units.collect::<Option<_>>()?,
            order: 0,
            held: Vec::new(),
            is_wanted: false,
        };
        let Said { head, way, .. } = read.said()?;
        let order = orders.next(head, &way.film)?;
        let held = orders.held();
        for said in read.units.iter_mut().filter_map(|unit| unit.said.as_mut()) {
            said.lists = filled(orders.lists((&said.head, &said.way.film), order))?;
        }
        let Said { head, way, .. } = read.said()?;
        orders.pass((head, &way.film), order)?;
        (read.order, read.held) = (order, held);
        read.is_even().then_some(read)
    }

    fn order(&self) -> i32 {
        self.order
    }

    fn wants(&self) -> Vec<i32> {
        let lists = self.slices().flat_map(|said| &said.lists);
        lists.flatten().copied().collect()
    }

    fn is_wanted(&mut self) {
        self.is_wanted = true;
    }
}
