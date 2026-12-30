use super::KIND;
use super::bits::{Bits, plain};
use crate::bytes::read_u16;

const OF_FILM: u8 = 7;
const OF_PICTURES: u8 = 8;

/// What the pictures of a film are decoded by.
#[derive(Default)]
pub(super) struct Sets {
    films: Vec<(u32, OfFilm)>,
    pictures: Vec<(u32, OfPictures)>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct OfFilm {
    pub(super) has_planes_apart: bool,
    pub(super) number_width: usize,
    pub(super) order: Order,
    pub(super) is_whole: bool,
}

/// How a slice tells when its picture is shown.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Order {
    Told { width: usize },
    Counted { is_steady: bool },
    AsDecoded,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct OfPictures {
    film: u32,
    pub(super) is_in_whole_bytes: bool,
    pub(super) tells_second_half: bool,
    pub(super) tells_smoothing: bool,
    pub(super) may_repeat: bool,
}

impl Sets {
    /// Those `config` holds, as a file gives what its track is decoded by.
    pub(super) fn of(config: &[u8]) -> Self {
        const FIRST: usize = 5;
        let mut sets = Self::default();
        let mut at = FIRST;
        for count in [0x1F, 0xFF] {
            let there = config.get(at).copied().unwrap_or_default() & count;
            at += 1;
            for _ in 0..there {
                let len = usize::from(read_u16(config, at).unwrap_or_default());
                sets.learn(config.get(at + 2..at + 2 + len).unwrap_or_default());
                at += 2 + len;
            }
        }
        sets
    }

    /// Holds on to what `unit` says where it is a set.
    pub(super) fn learn(&mut self, unit: &[u8]) {
        let kind = unit.first().copied().unwrap_or_default() & KIND;
        if kind == OF_FILM {
            self.films.extend(of_film(&plain(unit)));
        } else if kind == OF_PICTURES {
            self.pictures.extend(of_pictures(&plain(unit)));
        }
    }

    pub(super) fn named(&self, name: u32) -> Option<(OfFilm, OfPictures)> {
        let pictures = last(&self.pictures, name)?;
        Some((last(&self.films, pictures.film)?, pictures))
    }
}

fn last<T: Copy>(sets: &[(u32, T)], name: u32) -> Option<T> {
    let named = sets.iter().rev().find(|(of, _)| *of == name);
    named.map(|(_, set)| *set)
}

fn of_film(set: &[u8]) -> Option<(u32, OfFilm)> {
    const WITH_COLOURS: [u8; 13] = [44, 83, 86, 100, 110, 118, 122, 128, 134, 135, 138, 139, 244];
    let kind = *set.get(1)?;
    let mut bits = Bits::of(set.get(4..)?);
    let name = bits.small();
    let has_planes_apart = WITH_COLOURS.contains(&kind) && colours(&mut bits);
    let number_width = width(&mut bits);
    let order = order(&mut bits);
    bits.pass(1);
    bits.yes();
    bits.pass(2);
    let set = OfFilm {
        has_planes_apart,
        number_width,
        order,
        is_whole: bits.yes(),
    };
    (!bits.is_lost).then_some((name, set))
}

fn width(bits: &mut Bits) -> usize {
    const LEAST: usize = 4;
    const MOST: usize = 16;
    let width = bits.small() as usize + LEAST;
    if width > MOST {
        bits.lose();
    }
    width.min(MOST)
}

fn order(bits: &mut Bits) -> Order {
    const LONGEST_ROUND: u32 = 255;
    match bits.small() {
        0 => Order::Told { width: width(bits) },
        1 => {
            let is_steady = bits.yes();
            bits.pass(2);
            let round = bits.small().min(LONGEST_ROUND);
            bits.pass(round as usize);
            Order::Counted { is_steady }
        }
        _ => Order::AsDecoded,
    }
}

// Whether each colour is drawn by slices of its own.
fn colours(bits: &mut Bits) -> bool {
    const AS_FINE_AS_LIGHT: u32 = 3;
    const SMALL: [usize; 6] = [16; 6];
    const LARGE: [usize; 6] = [64; 6];
    let is_fine = bits.small() == AS_FINE_AS_LIGHT;
    let has_planes_apart = is_fine && bits.yes();
    bits.pass(2);
    bits.yes();
    if bits.yes() {
        let large = if is_fine { &LARGE[..] } else { &LARGE[..2] };
        for count in SMALL.iter().chain(large) {
            pass_weights(bits, *count);
        }
    }
    has_planes_apart
}

fn pass_weights(bits: &mut Bits, count: usize) {
    const FIRST: i32 = 8;
    if !bits.yes() {
        return;
    }
    let mut last = FIRST;
    for _ in 0..count {
        last = last.wrapping_add(bits.signed()).rem_euclid(256);
        if last == 0 {
            return;
        }
    }
}

// None for one whose slices are not each a run of the picture.
fn of_pictures(set: &[u8]) -> Option<(u32, OfPictures)> {
    let mut bits = Bits::of(set.get(1..)?);
    let name = bits.small();
    let film = bits.small();
    let is_in_whole_bytes = bits.yes();
    let tells_second_half = bits.yes();
    if bits.small() > 0 {
        bits.lose();
    }
    bits.pass(2);
    bits.number(3);
    bits.pass(3);
    let tells_smoothing = bits.yes();
    bits.yes();
    let set = OfPictures {
        film,
        is_in_whole_bytes,
        tells_second_half,
        tells_smoothing,
        may_repeat: bits.yes(),
    };
    (!bits.is_lost).then_some((name, set))
}
