//! What the pictures of a film are decoded by, as a file keeps it beside them.

mod drawn;
mod film;
mod leans;
mod pictures;
mod slice;

use std::sync::Arc;

use crate::bits::Bits;
use crate::units::{HEAD, plain, stuff};

pub(crate) use drawn::{Drawn, Weight};
pub(crate) use film::OfFilm;
pub(crate) use leans::Lean;
pub(crate) use pictures::OfPictures;
pub(crate) use slice::{Head, Kind};

const OF_FILM: u8 = 33;
const OF_PICTURES: u8 = 34;

/// One way the pictures of a film are decoded, and the number of the one in which the
/// smaller ones are.
#[derive(Clone, Debug, Default)]
pub(crate) struct Way {
    pub(crate) film: Arc<OfFilm>,
    pub(crate) pictures: Arc<OfPictures>,
    pub(crate) smaller: u32,
    /// How much coarser the levels of the luma are in them. Those of the chroma stay as
    /// they are.
    pub(crate) more: i32,
}

impl Way {
    /// The size, as an exponent, of the squares whose blocks tell together how coarse
    /// their levels are.
    pub(crate) fn together(&self) -> u32 {
        self.film.blocks[1] - self.pictures.varies.unwrap_or_default()
    }
}

/// How films are decoded, by its number.
type Film = (u32, Arc<OfFilm>);

/// Every way the pictures of a film are decoded, by its number.
#[derive(Debug, Default)]
pub(crate) struct Sets {
    width: usize,
    ways: Vec<(u32, Way)>,
    units: Vec<Vec<u8>>,
}

/// What a file says of a track of H.265: how many bytes tell the length of a unit,
/// and the units its pictures are decoded by.
struct Record<'a> {
    width: usize,
    lists: Vec<(u8, Vec<&'a [u8]>)>,
}

const LISTS: usize = 22;
const WIDTH: usize = 21;

impl<'a> Record<'a> {
    fn read(record: &'a [u8]) -> Option<Self> {
        let width = usize::from(record.get(WIDTH)? & 3) + 1;
        let (count, mut rest) = record.get(LISTS..)?.split_first()?;
        let mut lists = Vec::new();
        for _ in 0..*count {
            let (kind, after) = rest.split_first()?;
            let (units, after) = listed(after)?;
            lists.push((*kind, units));
            rest = after;
        }
        Some(Self { width, lists })
    }

    fn written(&self, before: &[u8]) -> Vec<u8> {
        let mut written = before.get(..LISTS).unwrap_or_default().to_vec();
        written.push(self.lists.len() as u8);
        for (kind, units) in &self.lists {
            written.push(*kind);
            written.extend((units.len() as u16).to_be_bytes());
            for unit in units {
                written.extend((unit.len() as u16).to_be_bytes());
                written.extend_from_slice(unit);
            }
        }
        written
    }
}

fn listed(list: &[u8]) -> Option<(Vec<&[u8]>, &[u8])> {
    let (count, mut rest) = list.split_first_chunk()?;
    let mut units = Vec::new();
    for _ in 0..u16::from_be_bytes(*count) {
        let (len, after) = rest.split_first_chunk()?;
        let (unit, after) = after.split_at_checked(u16::from_be_bytes(*len).into())?;
        units.push(unit);
        rest = after;
    }
    Some((units, rest))
}

impl Sets {
    /// Reads what `record` says of a track of H.265. Answers with it the same record
    /// with the ways the smaller pictures are decoded, or `None` where some pictures
    /// may be decoded in a way that is not known here.
    pub(crate) fn read(record: &[u8]) -> Option<(Self, Vec<u8>)> {
        let mut read = Record::read(record)?;
        let units = read.lists.iter().flat_map(|(_, units)| units);
        let units: Vec<&[u8]> = units.copied().collect();
        let mut sets = Self {
            width: read.width,
            units: units.iter().map(|unit| unit.to_vec()).collect(),
            ways: Vec::new(),
        };
        let smaller = sets.learn_all(&units)?;
        let mut lists = read.lists.iter_mut();
        let pictures = lists.find(|(kind, _)| kind & 0x3F == OF_PICTURES)?;
        pictures.1.extend(smaller.iter().map(Vec::as_slice));
        let written = read.written(record);
        Some((sets, written))
    }

    // Answers the units that say how the smaller pictures are decoded.
    fn learn_all(&mut self, units: &[&[u8]]) -> Option<Vec<Vec<u8>>> {
        let films = of_kind(units, OF_FILM).map(|unit| {
            let (number, film) = OfFilm::read(&unit)?;
            Some((number, Arc::new(film)))
        });
        let films: Vec<Film> = films.collect::<Option<_>>()?;
        let told: Vec<Vec<u8>> = of_kind(units, OF_PICTURES).collect();
        let numbers = told.iter();
        let numbers = numbers.map(|unit| Bits::of(unit).small(pictures::MOST));
        let used: Vec<u32> = numbers.collect();
        if (1..used.len()).any(|at| used[..at].contains(&used[at])) {
            return None;
        }
        let free = (0..pictures::MOST).rev();
        let mut free = free.filter(|number| !used.contains(number));
        told.iter()
            .map(|unit| self.learn(unit, &films, free.next()?))
            .collect()
    }

    // Answers the unit that says how the smaller pictures are decoded.
    fn learn(&mut self, plain: &[u8], films: &[Film], smaller: u32) -> Option<Vec<u8>> {
        let (number, pictures) = OfPictures::read(plain)?;
        let (_, film) = films.iter().find(|(number, _)| *number == pictures.film)?;
        let more = pictures.more()?;
        let mut unit = vec![OF_PICTURES << 1, 1];
        stuff(&OfPictures::smaller(plain, smaller, more)?, &[], &mut unit);
        let way = Way {
            film: film.clone(),
            pictures: Arc::new(pictures),
            smaller,
            more,
        };
        self.ways.push((number, way));
        Some(unit)
    }

    /// How many bytes tell the length of a unit.
    pub(crate) fn width(&self) -> usize {
        self.width
    }

    /// The way number `number`.
    pub(crate) fn way(&self, number: u32) -> Option<&Way> {
        let mut ways = self.ways.iter();
        ways.find(|(of, _)| *of == number).map(|(_, way)| way)
    }

    /// Whether `unit`, which came along with a picture, says nothing new.
    pub(crate) fn holds(&self, unit: &[u8]) -> bool {
        self.units.iter().any(|held| held == unit)
    }
}

// What the units of a kind say after their heads.
fn of_kind(units: &[&[u8]], kind: u8) -> impl Iterator<Item = Vec<u8>> {
    let of_kind = units
        .iter()
        .filter(move |unit| unit.first().is_some_and(|head| head >> 1 & 0x3F == kind));
    of_kind.map(|unit| plain(unit.get(HEAD..).unwrap_or_default()))
}
