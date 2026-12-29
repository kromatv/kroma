//! Presentation graphics, the subtitles of a Blu-ray: a composition places
//! objects on the screen, and lives on what came since its epoch began.

use std::collections::HashMap;

use super::bitmap::{Bitmap, Colour};
use super::{Drawn, Picture};

const PALETTE: u8 = 0x14;
const OBJECT: u8 = 0x15;
const COMPOSITION: u8 = 0x16;
const GOES_ON: u8 = 0;
const FIRST_PART: u8 = 0x80;
const CROPPED: u8 = 0x80;
const HIGH_DEFINITION: u16 = 576;
const LARGEST_OBJECT: usize = 16 << 20;
// The format has two. A damaged one may say thousands.
const MOST_PLACES: usize = 8;

#[derive(Default)]
pub(super) struct Pgs {
    palettes: HashMap<u8, [Option<Tone>; 256]>,
    objects: HashMap<u16, Object>,
}

/// Brightness, two differences of colour, and how much of it covers the film.
type Tone = [u8; 4];

#[derive(Default)]
struct Object {
    size: (u16, u16),
    coded: Vec<u8>,
}

struct Composition<'a> {
    screen: (u16, u16),
    state: u8,
    palette: u8,
    places: &'a [u8],
}

fn segments(bytes: &[u8]) -> impl Iterator<Item = (u8, &[u8])> {
    let mut left = bytes;
    std::iter::from_fn(move || {
        let ([kind, high, low], after) = left.split_first_chunk()?;
        let len = usize::from(u16::from_be_bytes([*high, *low])).min(after.len());
        let (segment, after) = after.split_at(len);
        left = after;
        Some((*kind, segment))
    })
}

fn composition(segment: &[u8]) -> Option<Composition<'_>> {
    let [w, wide, h, high, _, _, _, state, _, palette, _, places @ ..] = segment else {
        return None;
    };
    Some(Composition {
        screen: (
            u16::from_be_bytes([*w, *wide]),
            u16::from_be_bytes([*h, *high]),
        ),
        state: *state,
        palette: *palette,
        places,
    })
}

pub(super) fn stands_alone(bytes: &[u8]) -> bool {
    segments(bytes)
        .filter(|(kind, _)| *kind == COMPOSITION)
        .any(|(_, segment)| composition(segment).is_some_and(|it| it.state != GOES_ON))
}

impl Pgs {
    pub(super) fn read(&mut self, bytes: &[u8]) -> Option<Drawn> {
        if stands_alone(bytes) {
            *self = Self::default();
        }
        let mut shown = None;
        for (kind, segment) in segments(bytes) {
            match kind {
                PALETTE => self.palette(segment),
                OBJECT => self.object(segment),
                COMPOSITION => shown = composition(segment),
                _ => {}
            }
        }
        let shown = shown?;
        let colours = self.colours(&shown);
        let places = placed(shown.places).take(MOST_PLACES);
        let pictures = places.filter_map(|place| self.picture(&place, &colours));
        Some(Drawn {
            screen: shown.screen,
            pictures: pictures.collect(),
            ..Drawn::default()
        })
    }

    fn palette(&mut self, segment: &[u8]) {
        let [palette, _, tones @ ..] = segment else {
            return;
        };
        let held = self.palettes.entry(*palette).or_insert([None; 256]);
        for tone in tones.as_chunks::<5>().0 {
            held[usize::from(tone[0])] = tone[1..].first_chunk().copied();
        }
    }

    fn object(&mut self, segment: &[u8]) {
        let [high, low, _, part, coded @ ..] = segment else {
            return;
        };
        let object = self
            .objects
            .entry(u16::from_be_bytes([*high, *low]))
            .or_default();
        if part & FIRST_PART == 0 {
            let room = LARGEST_OBJECT.saturating_sub(object.coded.len());
            object
                .coded
                .extend_from_slice(coded.get(..room).unwrap_or(coded));
            return;
        }
        if let [_, _, _, w, wide, h, high, coded @ ..] = coded {
            object.size = (
                u16::from_be_bytes([*w, *wide]),
                u16::from_be_bytes([*h, *high]),
            );
            object.coded = coded.to_vec();
        }
    }

    fn colours(&self, shown: &Composition<'_>) -> Vec<Colour> {
        let is_high = shown.screen.1 > HIGH_DEFINITION;
        let palette = self.palettes.get(&shown.palette);
        let tones = palette.map_or(&[][..], |tones| tones);
        tones
            .iter()
            .map(|tone| tone.map_or([0; 4], |tone| colour(tone, is_high)))
            .collect()
    }

    fn picture(&self, place: &Place, colours: &[Colour]) -> Option<Picture> {
        let object = self.objects.get(&place.object)?;
        let mut bitmap = Bitmap::new(object.size, colours.to_vec())?;
        unrolled(&object.coded, &mut bitmap);
        let bitmap = match place.kept {
            Some(kept) => bitmap.cropped(kept)?,
            None => bitmap,
        };
        Picture::of(place.at, &bitmap)
    }
}

struct Place {
    object: u16,
    at: (u16, u16),
    // Where the part of the object that is shown begins, and its size.
    kept: Option<[u16; 4]>,
}

fn placed(bytes: &[u8]) -> impl Iterator<Item = Place> {
    let mut left = bytes;
    std::iter::from_fn(move || {
        let number = |of: &[u8]| of.first_chunk().map_or(0, |two| u16::from_be_bytes(*two));
        let (place, after) = left.split_first_chunk::<8>()?;
        left = after;
        let mut kept = None;
        if place[3] & CROPPED != 0 {
            let (crop, after) = left.split_first_chunk::<8>()?;
            left = after;
            kept = Some([
                number(crop),
                number(&crop[2..]),
                number(&crop[4..]),
                number(&crop[6..]),
            ]);
        }
        Some(Place {
            object: number(place),
            at: (number(&place[4..]), number(&place[6..])),
            kept,
        })
    })
}

// Runs of one colour, each row ended by a run of none.
fn unrolled(coded: &[u8], bitmap: &mut Bitmap) {
    let mut left = coded;
    let (mut x, mut y) = (0, 0);
    while let Some((colour, count, after)) = run(left) {
        left = after;
        if count == 0 {
            (x, y) = (0, y + 1);
            continue;
        }
        let row = bitmap.row(y);
        let until = (x + count).min(row.len());
        row.get_mut(x..until).unwrap_or_default().fill(colour);
        x += count;
    }
}

fn run(coded: &[u8]) -> Option<(u8, usize, &[u8])> {
    const IS_LONG: u8 = 0x40;
    const HAS_A_COLOUR: u8 = 0x80;
    let (first, after) = coded.split_first()?;
    if *first != 0 {
        return Some((*first, 1, after));
    }
    let (told, mut after) = after.split_first()?;
    let mut count = usize::from(told & 0x3F);
    if told & IS_LONG != 0 {
        let (more, rest) = after.split_first()?;
        count = count << 8 | usize::from(*more);
        after = rest;
    }
    if told & HAS_A_COLOUR == 0 {
        return Some((0, count, after));
    }
    let (colour, after) = after.split_first()?;
    Some((*colour, count, after))
}

fn colour([bright, red, blue, cover]: Tone, is_high: bool) -> Colour {
    let (of_red, red_in_green, blue_in_green, of_blue) = if is_high {
        (1.5748, 0.468_124, 0.187_324, 1.8556)
    } else {
        (1.402, 0.714_136, 0.344_136, 1.772)
    };
    let part = |value: u8, from: f32, range: f32| (f32::from(value) - from) / range * 255.0;
    let (bright, red, blue) = (
        part(bright, 16.0, 219.0),
        part(red, 128.0, 224.0),
        part(blue, 128.0, 224.0),
    );
    let shown = |value: f32| value.round().clamp(0.0, 255.0) as u8;
    let green = bright - red_in_green * red - blue_in_green * blue;
    [
        shown(bright + of_red * red),
        shown(green),
        shown(bright + of_blue * blue),
        cover,
    ]
}

#[cfg(test)]
mod tests;
