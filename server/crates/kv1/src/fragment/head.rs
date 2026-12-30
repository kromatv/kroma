use super::Writer;
use super::init::{PICTURE, SOUND};

const BASE_IS_FRAGMENT: u32 = 0x02_0000;
const WHICH_WAY: u32 = 0x02;
const THE_OTHER_WAY: u32 = 2;
const USUAL_DURATION: u32 = 0x08;
const USUAL_FLAGS: u32 = 0x20;
const PLACE: u32 = 0x001;
const EVERY_DURATION: u32 = 0x100;
const EVERY_SIZE: u32 = 0x200;
const EVERY_FLAGS: u32 = 0x400;
const EVERY_SHIFT: u32 = 0x800;
const STANDS_ALONE: u32 = 0x0200_0000;
const LEANS_ON_OTHERS: u32 = 0x0101_0000;

/// A picture of a piece: when it is decoded and shown, on the clock of its
/// track, whether it stands alone, and how many bytes it is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Shot {
    pub(crate) decoded: i64,
    pub(crate) shown: i64,
    pub(crate) is_key: bool,
    pub(crate) len: u32,
}

/// The pictures of a piece, in the order they are decoded, and when the one
/// after them is.
pub(crate) struct Pictures {
    pub(crate) coded: Coded,
    pub(crate) each: Vec<Shot>,
    pub(crate) until: i64,
}

/// The sound of a piece: when it begins, how long each of its samples lasts,
/// and how many bytes each is.
#[derive(Default)]
pub(crate) struct Sounds {
    pub(crate) from: u64,
    pub(crate) step: u32,
    pub(crate) sizes: Vec<u32>,
}

/// The lines of text of a piece: when the first is shown, and for each how long
/// it is and how many bytes.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct Lines {
    pub(crate) from: u64,
    pub(crate) each: Vec<(u32, u32)>,
}

/// Which of the ways a film tells its pictures may be coded in those of a piece are.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Coded {
    #[default]
    AsTheFilm,
    Anew,
}

/// What a piece holds, in the order its data comes.
pub(crate) struct Runs<'a> {
    pub(crate) pictures: &'a Pictures,
    pub(crate) sounds: &'a [Sounds],
    pub(crate) texts: &'a [Lines],
}

/// What comes before the data of piece `sequence`.
pub(crate) fn head(sequence: u32, runs: &Runs<'_>) -> Vec<u8> {
    let mut boxes = Writer::default();
    let mut places = Vec::with_capacity(1 + runs.sounds.len() + runs.texts.len());
    boxes.within(b"moof", |boxes| {
        boxes.full((b"mfhd", 0, 0), |boxes| boxes.u32(sequence));
        let pictures = &runs.pictures.each;
        let seen = pictures.iter().map(|shot| shot.len).sum();
        places.push((picture_run(boxes, runs.pictures), seen));
        for (id, sounds) in (SOUND..).zip(runs.sounds) {
            let heard: u32 = sounds.sizes.iter().sum();
            places.extend(sound_run(boxes, (id, sounds)).map(|place| (place, heard)));
        }
        for (id, lines) in (SOUND + runs.sounds.len() as u32..).zip(runs.texts) {
            let read: u32 = lines.each.iter().map(|(_, len)| len).sum();
            places.extend(text_run(boxes, (id, lines)).map(|place| (place, read)));
        }
    });
    let mut data = boxes.len() as u32 + 8;
    let all: u32 = places.iter().map(|(_, len)| len).sum();
    for (place, len) in places {
        boxes.replace(place, data);
        data += len;
    }
    boxes.u32(all + 8);
    boxes.bytes(b"mdat");
    boxes.into_bytes()
}

/// How long [`head`] is for a piece of so many pictures, blocks of each sound
/// and lines of each text.
pub(crate) fn head_len(pictures: usize, sounds: &[usize], texts: &[usize]) -> usize {
    const AROUND: usize = 8 + 16 + 8;
    const PICTURE_RUN: usize = 8 + 16 + 20 + 20;
    const SOUND_RUN: usize = 8 + 24 + 20 + 20;
    const TEXT_RUN: usize = 8 + 20 + 20 + 20;
    let runs = |counts: &[usize], (run, each): (usize, usize)| -> usize {
        counts
            .iter()
            .filter(|count| **count > 0)
            .map(|count| run + each * count)
            .sum()
    };
    AROUND + PICTURE_RUN + 16 * pictures + runs(sounds, (SOUND_RUN, 4)) + runs(texts, (TEXT_RUN, 8))
}

fn picture_header(boxes: &mut Writer, coded: Coded) {
    let (told, way) = match coded {
        Coded::AsTheFilm => (0, None),
        Coded::Anew => (WHICH_WAY, Some(THE_OTHER_WAY)),
    };
    boxes.full((b"tfhd", 0, BASE_IS_FRAGMENT | told), |boxes| {
        boxes.u32(PICTURE);
        way.into_iter().for_each(|way| boxes.u32(way));
    });
}

fn picture_run(boxes: &mut Writer, pictures: &Pictures) -> usize {
    let each = &pictures.each;
    let mut place = 0;
    boxes.within(b"traf", |boxes| {
        picture_header(boxes, pictures.coded);
        begins(boxes, each.first().map_or(0, |shot| shot.decoded as u64));
        let told = PLACE | EVERY_DURATION | EVERY_SIZE | EVERY_FLAGS | EVERY_SHIFT;
        boxes.full((b"trun", 1, told), |boxes| {
            place = opens(boxes, each.len());
            let ends = each
                .iter()
                .skip(1)
                .map(|next| next.decoded)
                .chain([pictures.until]);
            for (shot, end) in each.iter().zip(ends) {
                boxes.u32((end - shot.decoded).max(0) as u32);
                boxes.u32(shot.len);
                boxes.u32(if shot.is_key {
                    STANDS_ALONE
                } else {
                    LEANS_ON_OTHERS
                });
                boxes.u32((shot.shown - shot.decoded) as u32);
            }
        });
    });
    place
}

fn sound_run(boxes: &mut Writer, (id, sounds): (u32, &Sounds)) -> Option<usize> {
    if sounds.sizes.is_empty() {
        return None;
    }
    let mut place = 0;
    boxes.within(b"traf", |boxes| {
        let told = BASE_IS_FRAGMENT | USUAL_DURATION | USUAL_FLAGS;
        boxes.full((b"tfhd", 0, told), |boxes| {
            boxes.u32(id);
            boxes.u32(sounds.step);
            boxes.u32(STANDS_ALONE);
        });
        begins(boxes, sounds.from);
        boxes.full((b"trun", 0, PLACE | EVERY_SIZE), |boxes| {
            place = opens(boxes, sounds.sizes.len());
            sounds.sizes.iter().for_each(|size| boxes.u32(*size));
        });
    });
    Some(place)
}

fn text_run(boxes: &mut Writer, (id, lines): (u32, &Lines)) -> Option<usize> {
    if lines.each.is_empty() {
        return None;
    }
    let mut place = 0;
    boxes.within(b"traf", |boxes| {
        boxes.full((b"tfhd", 0, BASE_IS_FRAGMENT | USUAL_FLAGS), |boxes| {
            boxes.u32(id);
            boxes.u32(STANDS_ALONE);
        });
        begins(boxes, lines.from);
        boxes.full((b"trun", 0, PLACE | EVERY_DURATION | EVERY_SIZE), |boxes| {
            place = opens(boxes, lines.each.len());
            for (lasting, len) in &lines.each {
                boxes.u32(*lasting);
                boxes.u32(*len);
            }
        });
    });
    Some(place)
}

// How many samples a run has, then where their data is, which is known later.
fn opens(boxes: &mut Writer, count: usize) -> usize {
    boxes.u32(count as u32);
    let place = boxes.len();
    boxes.u32(0);
    place
}

fn begins(boxes: &mut Writer, time: u64) {
    boxes.full((b"tfdt", 1, 0), |boxes| boxes.u64(time));
}

#[cfg(test)]
mod tests;
