use std::ops::{Range, RangeInclusive};

use super::orders::Orders;
use crate::coarser;
use crate::sets::{Head, Kind, Lean, Sets, Way};
use crate::shelf::Drawn;
use crate::slice::Written;
use crate::units::{HEAD, plain, push, stuff, units};

/// The kinds of units that are slices.
const SLICES: Range<u8> = 0..32;
/// The kinds that say how pictures are decoded.
const SETS: RangeInclusive<u8> = 32..=34;

/// A picture as a file holds it, with what its slices say before their trees.
pub(super) struct Read<'a> {
    /// How many bytes tell the length of a unit.
    pub(super) width: usize,
    pub(super) units: Vec<Unit<'a>>,
    /// Its place among those shown.
    pub(super) order: i32,
    /// Whether any after it is drawn from it.
    pub(super) is_wanted: bool,
}

pub(super) struct Unit<'a> {
    pub(super) bytes: &'a [u8],
    pub(super) said: Option<Said<'a>>,
}

/// What a slice says of itself.
pub(super) struct Said<'a> {
    pub(super) head: Head,
    pub(super) way: &'a Way,
    /// All it says, its head included.
    pub(super) plain: Vec<u8>,
}

impl Said<'_> {
    /// The `unit` of a slice once it is `written`.
    fn again(&self, unit: &[u8], written: &Written) -> Vec<u8> {
        let mut body = Vec::with_capacity(written.body.len() + written.body.len() / 64);
        let ends = stuff(&written.body, &written.rows, &mut body);
        let begins = std::iter::once(0).chain(ends.iter().copied());
        let rows = ends.iter().zip(begins).map(|(end, begin)| end - begin);
        let rows: Vec<usize> = rows.collect();
        let was = (&self.plain[..], self.way);
        let head = self
            .head
            .told_again(was, (written.smaller, written.aim), &rows);
        let mut again = unit[..HEAD].to_vec();
        stuff(&head, &[], &mut again);
        again.extend_from_slice(&body);
        again
    }
}

/// How much further than usual the levels of `pictures` go.
pub(super) fn further(pictures: &[Read]) -> i32 {
    let told = pictures.iter().flat_map(Read::heads);
    let told: Vec<i32> = told.map(|head| head.coarseness).collect();
    let Some(said) = pictures.iter().find_map(Read::said) else {
        return 0;
    };
    let mean = f64::from(told.iter().sum::<i32>()) / told.len() as f64;
    coarser::further(mean.round() as i32, said.way.film.size[0])
}

pub(super) fn kind(unit: &[u8]) -> Option<u8> {
    unit.first().map(|head| head >> 1 & 0x3F)
}

impl<'a> Unit<'a> {
    fn new(sets: &'a Sets, bytes: &'a [u8]) -> Option<Self> {
        let kind = kind(bytes)?;
        if SETS.contains(&kind) && !sets.holds(bytes) {
            return None;
        }
        if !SLICES.contains(&kind) {
            return Some(Self { bytes, said: None });
        }
        let plain = plain(bytes.get(HEAD..)?);
        let (head, way) = Head::read(kind, &plain, |number| sets.way(number))?;
        let said = Some(Said { head, way, plain });
        Some(Self { bytes, said })
    }
}

impl<'a> Read<'a> {
    /// The picture with each slice written again by `slice`.
    pub(super) fn rewritten(
        &self,
        mut slice: impl FnMut(&Said) -> Option<Written>,
    ) -> Option<Vec<u8>> {
        let mut again = Vec::new();
        for unit in &self.units {
            let Some(said) = &unit.said else {
                push(&mut again, self.width, unit.bytes);
                continue;
            };
            let written = slice(said)?;
            push(&mut again, self.width, &said.again(unit.bytes, &written));
        }
        Some(again)
    }

    fn heads(&self) -> impl Iterator<Item = &Head> {
        let said = self.units.iter().filter_map(|unit| unit.said.as_ref());
        said.map(|said| &said.head)
    }

    /// Whether it is drawn from nothing but itself.
    pub(super) fn is_alone(&self) -> bool {
        self.heads()
            .next()
            .is_some_and(|head| head.kind == Kind::Alone)
    }

    // Whether it has one first slice, and slices that are all drawn from it alone or
    // none that is.
    fn is_even(&self) -> bool {
        let is_alone = self.is_alone();
        let mut heads = self.heads().enumerate();
        heads.all(|(nth, head)| {
            head.is_first == (nth == 0) && (head.kind == Kind::Alone) == is_alone
        })
    }

    fn leans(&self) -> &[Lean] {
        self.heads().next().map_or(&[], |head| &head.leans)
    }

    /// The places of the pictures that are still there for it and those after it.
    pub(super) fn held(&self) -> Vec<i32> {
        self.places(|_| true)
    }

    /// What its first slice says.
    pub(super) fn said(&self) -> Option<&Said<'a>> {
        self.units.iter().find_map(|unit| unit.said.as_ref())
    }

    /// Whether every slice has its edges smoothed as the first.
    pub(super) fn is_smoothed_evenly(&self) -> bool {
        let mut heads = self.heads().map(|head| head.smoothing);
        let first = heads.next();
        heads.all(|smoothing| Some(smoothing) == first)
    }

    fn places(&self, is_one: impl Fn(&Lean) -> bool) -> Vec<i32> {
        let leans = self.leans().iter().filter(|lean| is_one(lean));
        leans.map(|lean| self.order + lean.after).collect()
    }
}

impl<'a> Drawn<'a> for Read<'a> {
    type Sets = Sets;
    type Orders = Orders;

    fn new(sets: &'a Sets, picture: &'a [u8], orders: &mut Orders) -> Option<Self> {
        let width = sets.width();
        let units = units(width, picture)?.into_iter();
        let units = units.map(|unit| Unit::new(sets, unit));
        let units: Vec<Unit> = units.collect::<Option<_>>()?;
        let mut slices = units.iter().filter(|unit| unit.said.is_some());
        let first = slices.next()?;
        let Said { head, way, .. } = first.said.as_ref()?;
        let order = orders.next(first.bytes, (head, way))?;
        units.iter().for_each(|unit| orders.pass(kind(unit.bytes)));
        let read = Self {
            width,
            units,
            order,
            is_wanted: false,
        };
        read.is_even().then_some(read)
    }

    fn order(&self) -> i32 {
        self.order
    }

    fn wants(&self) -> Vec<i32> {
        self.places(|lean| lean.is_drawn_from)
    }

    fn is_wanted(&mut self) {
        self.is_wanted = true;
    }
}
