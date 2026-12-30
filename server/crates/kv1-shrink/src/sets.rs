//! What the pictures of a film are decoded by, as a file keeps it beside them.

mod drawn;
mod film;
mod leans;
mod pictures;
mod slice;

use std::sync::Arc;

use crate::known::{Known, Listed, free, units_of, write_unit};
use crate::units::{HEAD, plain, stuff};

pub(crate) use drawn::{Drawn, Weight};
pub(crate) use film::OfFilm;
pub(crate) use leans::Lean;
pub(crate) use pictures::OfPictures;
pub(crate) use slice::{Head, Kind};

const OF_FILM: u8 = 33;
const OF_PICTURES: u8 = 34;

/// One way the pictures of a film are decoded, and those in which the smaller ones are.
#[derive(Clone, Debug, Default)]
pub(crate) struct Way {
    pub(crate) film: Arc<OfFilm>,
    pub(crate) pictures: Arc<OfPictures>,
    /// With the chroma as the film has it, and with a coarser one.
    pub(crate) smaller: [Smaller; 2],
}

/// A way smaller pictures are decoded.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Smaller {
    pub(crate) number: u32,
    /// How much coarser the levels of the luma are, and those of the chroma.
    pub(crate) more: [i32; 2],
}

impl Smaller {
    /// Whether the chroma stays as the film has it.
    pub(crate) fn keeps_chroma(self) -> bool {
        self.more[1] == 0
    }

    /// The same with levels that are `further` coarser, the chroma as much as the luma.
    pub(crate) fn and(self, further: i32) -> Self {
        Self {
            more: self.more.map(|more| more + further),
            ..self
        }
    }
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

/// Every way the pictures of a film are decoded.
pub(crate) type Sets = Known<Way>;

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
                write_unit(&mut written, unit);
            }
        }
        written
    }
}

fn listed(list: &[u8]) -> Option<Listed<'_>> {
    let (count, rest) = list.split_first_chunk()?;
    units_of(u16::from_be_bytes(*count).into(), rest)
}

impl Sets {
    /// Reads what `record` says of a track of H.265. Answers with it the same record
    /// with the ways the smaller pictures are decoded, or `None` where some pictures
    /// may be decoded in a way that is not known here.
    pub(crate) fn read(record: &[u8]) -> Option<(Self, Vec<u8>)> {
        let mut read = Record::read(record)?;
        let units = read.lists.iter().flat_map(|(_, units)| units);
        let units: Vec<&[u8]> = units.copied().collect();
        let mut sets = Self::new(read.width, units.iter().copied());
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
        let free = free(&told, (0..pictures::MOST).rev())?;
        let told = told.iter().zip(free);
        let units = told.map(|(unit, free)| self.learn_one(unit, &films, free));
        Some(units.collect::<Option<Vec<_>>>()?.concat())
    }

    // Answers the units that say how the smaller pictures are decoded.
    fn learn_one(&mut self, plain: &[u8], films: &[Film], free: [u32; 2]) -> Option<[Vec<u8>; 2]> {
        let (number, pictures) = OfPictures::read(plain)?;
        let (_, film) = films.iter().find(|(number, _)| *number == pictures.film)?;
        let [first, second] = pictures.smaller(free);
        let smaller = [first?, second?];
        let [first, second] = smaller.map(|smaller| {
            let mut unit = vec![OF_PICTURES << 1, 1];
            stuff(&OfPictures::told_again(plain, smaller)?, &[], &mut unit);
            Some(unit)
        });
        let way = Way {
            film: film.clone(),
            pictures: Arc::new(pictures),
            smaller,
        };
        self.learn(number, way);
        Some([first?, second?])
    }
}

// What the units of a kind say after their heads.
fn of_kind(units: &[&[u8]], kind: u8) -> impl Iterator<Item = Vec<u8>> {
    let of_kind = units
        .iter()
        .filter(move |unit| unit.first().is_some_and(|head| head >> 1 & 0x3F == kind));
    of_kind.map(|unit| plain(unit.get(HEAD..).unwrap_or_default()))
}
