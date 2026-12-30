use super::Writer;
use super::picture::picture_entry;
use super::sound::{Heard, sound_entry};
use super::text::text_entry;
use crate::track::{NO_LANGUAGE, Track};

pub(crate) const PICTURE: u32 = 1;
pub(crate) const SOUND: u32 = 2;

const MILLISECONDS: u32 = 1000;
const UPRIGHT: [u32; 9] = [0x1_0000, 0, 0, 0, 0x1_0000, 0, 0, 0, 0x4000_0000];

/// Everything a player is given of a film.
pub(crate) struct Given<'a> {
    pub(crate) picture: &'a Track,
    /// What else some of its pictures are coded as.
    pub(crate) anew: Option<&'a Track>,
    pub(crate) sounds: Vec<Heard<'a>>,
    /// The language of each of its texts.
    pub(crate) texts: Vec<[u8; 3]>,
    /// How many milliseconds the film lasts, for one that is kept as a file.
    pub(crate) lasting: Option<u64>,
}

struct Trak<'a> {
    id: u32,
    scale: u32,
    size: (u16, u16),
    handler: &'a [u8; 4],
    language: [u8; 3],
    is_first: bool,
}

impl Trak<'_> {
    // A track that goes with the picture: `first` is the number of the first one
    // of its kind.
    fn beside(
        &self,
        handler: &'static [u8; 4],
        (id, first): (u32, u32),
        (scale, language): (u32, [u8; 3]),
    ) -> Trak<'static> {
        Trak {
            id,
            scale,
            size: self.size,
            handler,
            language,
            is_first: id == first,
        }
    }
}

/// What a player reads of a stream before any of its film.
pub(crate) fn init(given: &Given<'_>) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.within(b"ftyp", |boxes| {
        boxes.bytes(b"iso5");
        boxes.u32(512);
        boxes.bytes(b"iso5iso6mp41");
    });
    let count = 1 + (given.sounds.len() + given.texts.len()) as u32;
    boxes.within(b"moov", |boxes| {
        movie_header(boxes, count + 1);
        traks(boxes, given);
        boxes.within(b"mvex", |boxes| {
            if let Some(lasting) = given.lasting {
                boxes.full((b"mehd", 1, 0), |boxes| boxes.u64(lasting));
            }
            (PICTURE..=count).for_each(|id| extends(boxes, id));
        });
    });
    boxes.into_bytes()
}

fn traks(boxes: &mut Writer, given: &Given<'_>) {
    let pictures = Trak {
        id: PICTURE,
        scale: given.picture.scale,
        size: given.picture.size,
        handler: b"vide",
        language: NO_LANGUAGE,
        is_first: true,
    };
    let coded = std::iter::once(given.picture).chain(given.anew);
    trak(boxes, &pictures, |boxes| {
        boxes.u32(coded.clone().count() as u32);
        coded.for_each(|picture| picture_entry(boxes, picture));
    });
    for (id, sound) in (SOUND..).zip(&given.sounds) {
        let sounds = pictures.beside(b"soun", (id, SOUND), (sound.rate(), sound.language()));
        trak(boxes, &sounds, |boxes| {
            boxes.u32(1);
            sound_entry(boxes, sound);
        });
    }
    let first = SOUND + given.sounds.len() as u32;
    for (id, language) in (first..).zip(&given.texts) {
        let lines = pictures.beside(b"sbtl", (id, first), (MILLISECONDS, *language));
        trak(boxes, &lines, |boxes| {
            boxes.u32(1);
            text_entry(boxes);
        });
    }
}

fn movie_header(boxes: &mut Writer, next: u32) {
    boxes.full((b"mvhd", 0, 0), |boxes| {
        boxes.zeros(8);
        boxes.u32(MILLISECONDS);
        boxes.u32(0);
        boxes.u32(0x1_0000);
        boxes.u16(0x100);
        boxes.zeros(10);
        UPRIGHT.iter().for_each(|value| boxes.u32(*value));
        boxes.zeros(24);
        boxes.u32(next);
    });
}

fn extends(boxes: &mut Writer, id: u32) {
    boxes.full((b"trex", 0, 0), |boxes| {
        boxes.u32(id);
        boxes.u32(1);
        boxes.zeros(12);
    });
}

// `entries` writes how many ways its samples are coded in, and each of them.
fn trak(boxes: &mut Writer, trak: &Trak<'_>, entries: impl FnOnce(&mut Writer)) {
    boxes.within(b"trak", |boxes| {
        track_header(boxes, trak);
        boxes.within(b"mdia", |boxes| {
            boxes.full((b"mdhd", 0, 0), |boxes| {
                boxes.zeros(8);
                boxes.u32(trak.scale);
                boxes.u32(0);
                boxes.u16(packed(trak.language));
                boxes.u16(0);
            });
            boxes.full((b"hdlr", 0, 0), |boxes| {
                boxes.zeros(4);
                boxes.bytes(trak.handler);
                boxes.zeros(13);
            });
            boxes.within(b"minf", |boxes| media(boxes, trak, entries));
        });
    });
}

fn track_header(boxes: &mut Writer, trak: &Trak<'_>) {
    const IN_MOVIE: u32 = 2;
    let is_sound = trak.handler == b"soun";
    boxes.full((b"tkhd", 0, IN_MOVIE | u32::from(trak.is_first)), |boxes| {
        boxes.zeros(8);
        boxes.u32(trak.id);
        boxes.zeros(18);
        boxes.u16(group(trak.handler));
        boxes.u16(u16::from(is_sound) << 8);
        boxes.u16(0);
        UPRIGHT.iter().for_each(|value| boxes.u32(*value));
        let (width, height) = if trak.handler == b"vide" {
            trak.size
        } else {
            (0, 0)
        };
        boxes.u32(u32::from(width) << 16);
        boxes.u32(u32::from(height) << 16);
    });
}

// Tracks of a group are there for one of them to be chosen.
fn group(handler: &[u8; 4]) -> u16 {
    match handler {
        b"soun" => 1,
        b"sbtl" => 3,
        _ => 0,
    }
}

// Three letters of five bits, each told from the one before `a`.
fn packed(language: [u8; 3]) -> u16 {
    language
        .iter()
        .fold(0, |packed, letter| packed << 5 | u16::from(letter & 0x1F))
}

fn media(boxes: &mut Writer, trak: &Trak<'_>, entries: impl FnOnce(&mut Writer)) {
    match trak.handler {
        b"vide" => boxes.full((b"vmhd", 0, 1), |boxes| boxes.zeros(8)),
        b"soun" => boxes.full((b"smhd", 0, 0), |boxes| boxes.zeros(4)),
        _ => boxes.full((b"nmhd", 0, 0), |_| ()),
    }
    boxes.within(b"dinf", |boxes| {
        boxes.full((b"dref", 0, 0), |boxes| {
            boxes.u32(1);
            boxes.full((b"url ", 0, 1), |_| ());
        });
    });
    boxes.within(b"stbl", |boxes| {
        boxes.full((b"stsd", 0, 0), entries);
        for empty in [b"stts", b"stsc", b"stco"] {
            boxes.full((empty, 0, 0), |boxes| boxes.zeros(4));
        }
        boxes.full((b"stsz", 0, 0), |boxes| boxes.zeros(8));
    });
}

#[cfg(test)]
mod tests;
