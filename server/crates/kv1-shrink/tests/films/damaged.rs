use kv1_shrink::{Effort, Room};

use crate::support::{Film, MOVING, film, film_of_h264};

const KINDS_OF_H264: [&str; 3] = [
    "partitions=all:bframes=3:b-adapt=0:direct=temporal:weightb=1:ref=3",
    "partitions=all:bframes=3:b-adapt=0:direct=spatial:weightp=2:ref=2",
    "8x8dct=0:bframes=2:b-adapt=0:aq-mode=3:aq-strength=2",
];
const KINDS_OF_H265: [&str; 2] = ["bframes=3:b-adapt=0:amp=1:rect=1", "ctu=16:aq-mode=3"];
const TRIES: u32 = 300;

/// Numbers that look like chance and are the same in every run.
struct Chance(u32);

impl Chance {
    fn below(&mut self, most: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0 as usize % most
    }
}

/// The first pictures of `made`, with a byte of the last ones changed.
fn damaged(made: &Film, chance: &mut Chance) -> Vec<Vec<u8>> {
    const PICTURES: usize = 6;
    let mut pictures = made.pictures[..PICTURES].to_vec();
    let nth = chance.below(PICTURES);
    let picture = &mut pictures[nth];
    let at = picture.len() / 8 + chance.below(picture.len() * 7 / 8);
    picture[at] ^= 1 << chance.below(8);
    pictures
}

fn stands_damage(made: &Film, told: &str) {
    let shrinker = made.shrinker().expect("a film known here");
    let mut chance = Chance(0x9E37_79B9);
    let mut room = Room::default();
    for nth in 0..TRIES {
        let effort = [Effort::Less, Effort::More][nth as usize % 2];
        let pictures = damaged(made, &mut chance);
        let pictures: Vec<&[u8]> = pictures.iter().map(Vec::as_slice).collect();

        let smaller = shrinker.shrink((&mut room, effort), &pictures);

        let count = smaller.map_or(pictures.len(), |smaller| smaller.len());
        assert_eq!(count, pictures.len(), "{told}, damage {nth}");
    }
}

#[test]
fn a_damaged_film_in_h264_is_left_as_it_is_or_keeps_all_its_pictures() {
    for told in KINDS_OF_H264 {
        stands_damage(&film_of_h264(MOVING, "yuv420p", told), told);
    }
}

#[test]
fn a_damaged_film_in_h265_is_left_as_it_is_or_keeps_all_its_pictures() {
    for told in KINDS_OF_H265 {
        stands_damage(&film(MOVING, "yuv420p10le", told), told);
    }
}
