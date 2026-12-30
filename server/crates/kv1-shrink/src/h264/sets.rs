//! What the pictures of an H.264 film are decoded by, as a file keeps it beside them.

mod film;
mod head;
mod pictures;

use std::sync::Arc;

use crate::known::{Known, Listed, free, units_of, write_unit};
use crate::units::{plain, stuff};

pub(crate) use film::{OfFilm, Order};
pub(crate) use head::{Head, Smoothing};
pub(crate) use pictures::{Both, OfPictures};

/// How many bytes a unit begins with that say what it is.
pub(crate) const HEAD: usize = 1;
const OF_FILM: u8 = 7;
const OF_PICTURES: u8 = 8;

/// One way the pictures of a film are decoded, and the number of the one in which the
/// smaller ones are.
#[derive(Clone, Debug)]
pub(crate) struct Way {
    pub(crate) film: Arc<OfFilm>,
    pub(crate) pictures: OfPictures,
    pub(crate) smaller: u32,
    /// How much coarser the levels of the luma are in them. Those of the chroma stay as
    /// they are.
    pub(crate) more: i32,
}

/// Every way the pictures of a film are decoded.
pub(crate) type Sets = Known<Way>;

/// What kind a unit is of.
pub(crate) fn kind(unit: &[u8]) -> Option<u8> {
    unit.first().map(|head| head & 0x1F)
}

/// Whether a unit says how pictures are decoded.
pub(crate) fn is_set(kind: u8) -> bool {
    [OF_FILM, OF_PICTURES].contains(&kind)
}

/// What a file says of a track of H.264.
struct Record<'a> {
    /// How many bytes tell the length of a unit.
    width: usize,
    lists: [Vec<&'a [u8]>; 2],
    after: &'a [u8],
}

const LISTS: usize = 5;

impl<'a> Record<'a> {
    fn read(record: &'a [u8]) -> Option<Self> {
        const FEW: u8 = 0x1F;
        let width = usize::from(record.get(LISTS - 1)? & 3) + 1;
        let (films, rest) = listed(record.get(LISTS..)?, FEW)?;
        let (pictures, after) = listed(rest, u8::MAX)?;
        Some(Self {
            width,
            lists: [films, pictures],
            after,
        })
    }

    fn written(&self, before: &[u8]) -> Vec<u8> {
        const FILLING: [u8; 2] = [0xE0, 0];
        let mut written = before.get(..LISTS).unwrap_or_default().to_vec();
        for (units, filling) in self.lists.iter().zip(FILLING) {
            written.push(units.len() as u8 | filling);
            for unit in units {
                write_unit(&mut written, unit);
            }
        }
        written.extend_from_slice(self.after);
        written
    }
}

fn listed(list: &[u8], most: u8) -> Option<Listed<'_>> {
    let (count, rest) = list.split_first()?;
    units_of((count & most).into(), rest)
}

impl Sets {
    /// Reads what `record` says of a track of H.264. Answers with it the same record
    /// with the ways the smaller pictures are decoded, or `None` where some pictures
    /// may be decoded in a way that is not known here.
    pub(crate) fn read(record: &[u8]) -> Option<(Self, Vec<u8>)> {
        let mut read = Record::read(record)?;
        let [films, pictures] = read.lists.each_ref().map(|units| says(units));
        let units = read.lists.iter().flatten();
        let mut sets = Self::new(read.width, units.copied());
        let smaller = sets.learn_all((&films, &pictures))?;
        read.lists[1].extend(smaller.iter().map(Vec::as_slice));
        let written = read.written(record);
        (read.lists[1].len() <= usize::from(u8::MAX)).then_some((sets, written))
    }

    // Answers the units that say how the smaller pictures are decoded.
    fn learn_all(&mut self, (films, told): (&[Vec<u8>], &[Vec<u8>])) -> Option<Vec<Vec<u8>>> {
        let films = films.iter().map(|says| {
            let (number, film) = OfFilm::read(says)?;
            Some((number, Arc::new(film)))
        });
        let films: Vec<(u32, Arc<OfFilm>)> = films.collect::<Option<_>>()?;
        let mut both = films.windows(2);
        let is_even = both.all(|two| two[0].1.blocks == two[1].1.blocks);
        is_even.then_some(())?;
        let free = free(told, 0..pictures::MOST)?;
        let told = told.iter().zip(free);
        told.map(|(says, [free])| self.learn_one(says, &films, free))
            .collect()
    }

    // Answers the unit that says how the smaller pictures are decoded.
    fn learn_one(
        &mut self,
        says: &[u8],
        films: &[(u32, Arc<OfFilm>)],
        smaller: u32,
    ) -> Option<Vec<u8>> {
        const IMPORTANT: u8 = 3 << 5;
        let (number, pictures, _) = pictures::read(says)?;
        let (_, film) = films.iter().find(|(number, _)| *number == pictures.film)?;
        let more = pictures.more()?;
        let mut unit = vec![IMPORTANT | OF_PICTURES];
        stuff(&OfPictures::smaller(says, smaller, more)?, &[], &mut unit);
        let way = Way {
            film: film.clone(),
            pictures,
            smaller,
            more,
        };
        self.learn(number, way);
        Some(unit)
    }
}

fn says(units: &[&[u8]]) -> Vec<Vec<u8>> {
    let says = units
        .iter()
        .map(|unit| plain(unit.get(HEAD..).unwrap_or_default()));
    says.collect()
}

#[cfg(test)]
mod tests;
