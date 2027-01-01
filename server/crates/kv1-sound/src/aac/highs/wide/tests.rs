use super::*;
use crate::aac::highs::split::Split;
use crate::aac::testing::Sound;
use crate::aac::{Decoder, Stream};
use crate::reader::Reader;

/// Almost a second of one channel that is told to be two in another way every three samples,
/// from the third one on.
const BOTH: Sound = Sound {
    packets: include_bytes!("both.packets"),
    by_ffmpeg: include_bytes!("both.sound"),
    apart: 53,
};
const LEFT_OUT: usize = 2 * 2048;
const ONE: [u8; 2] = [0x13, 0x08];

fn heard<const SPEAKERS: usize>() -> Vec<[f32; SPEAKERS]> {
    let mut decoder = Decoder::<SPEAKERS>::new(&Stream::of(&ONE).expect("a stream"));
    let mut sound = Vec::new();
    for block in BOTH.blocks() {
        decoder.read(block, &mut sound);
    }
    sound.as_chunks().0.to_vec()
}

// A frame of a tone in the lowest bands, or of nothing.
fn side(loud: f32) -> Side {
    let mut side = Side::default();
    let samples: Vec<f32> = (0..1024)
        .map(|at| loud * (0.07 * at as f32).sin())
        .collect();
    side.hear(&samples, None, &mut Split::new());
    side
}

fn part(until: usize, turn: Turn) -> Part {
    Part {
        until,
        turns: [turn; WIDTHS],
    }
}

fn sides(wide: &Wide) -> [Vec<Slot>; 2] {
    [[1.0, 0.0], [0.0, 1.0]].map(|loud| {
        let mut slots = vec![Slot::SILENT; SLOTS];
        wide.add(loud, &mut slots);
        slots
    })
}

fn loud(slots: &[Slot]) -> f32 {
    let each = slots.iter().flat_map(|slot| slot.re.iter().chain(&slot.im));
    each.map(|point| point * point).sum()
}

#[test]
fn a_channel_that_is_told_to_be_two_is_heard_as_ffmpeg_plays_it() {
    let heard = heard::<2>();

    BOTH.assert_heard(&heard[LEFT_OUT..]);
}

#[test]
fn the_two_come_from_the_left_and_the_right_of_a_home_cinema() {
    let two = heard::<2>();

    let six = heard::<6>();

    let expected = two
        .iter()
        .map(|[left, right]| [*left, 0.0, *right, 0.0, 0.0, 0.0]);
    assert!(six.into_iter().eq(expected));
}

#[test]
fn both_are_the_one_channel_until_something_is_told() {
    let side = side(1000.0);
    let mut wide = Wide::default();

    wide.hear(&side);

    let mut one = vec![Slot::SILENT; SLOTS];
    side.add(1.0, &mut one);
    let whole = loud(&one);
    let [left, right] = sides(&wide);
    let apart: Vec<_> = one
        .iter()
        .zip(&left)
        .map(|(one, left)| one.with(left, &[-1.0; BANDS]))
        .collect();
    assert!(whole > 1.0);
    assert!(loud(&apart) < 1e-9 * whole, "{} {whole}", loud(&apart));
    assert!(
        left.iter()
            .zip(&right)
            .all(|(a, b)| a.re == b.re && a.im == b.im)
    );
}

#[test]
fn bands_turn_bit_by_bit_to_what_each_part_tells() {
    const FIRST: Turn = [2.0, 0.0, 0.0, 4.0];
    const SECOND: Turn = [0.0, 1.0, 8.0, 0.0];
    let mut wide = Wide::default();
    wide.follow(vec![part(4, FIRST), part(4, SECOND), part(6, FIRST)]);

    let turns = wide.turns();
    let next = wide.turns();

    let of_band: Vec<Turn> = turns.iter().map(|turns| turns[7]).collect();
    assert_eq!(
        of_band[..7],
        [
            [1.25, 0.75, 0.0, 1.0],
            [1.5, 0.5, 0.0, 2.0],
            [1.75, 0.25, 0.0, 3.0],
            FIRST,
            [1.0, 0.5, 4.0, 2.0],
            FIRST,
            FIRST
        ]
    );
    assert_eq!(turns.len(), SLOTS);
    assert!(
        turns[6..]
            .iter()
            .chain(&next)
            .flatten()
            .all(|turn| *turn == FIRST)
    );
}

#[test]
fn nothing_echoes_of_what_was_heard_before_some_is_missing() {
    const ECHO: Turn = [0.0, 0.0, 1.0, 1.0];
    let after = |begin: fn(&mut Wide)| {
        let mut wide = Wide::default();
        wide.follow(vec![part(0, ECHO)]);
        wide.hear(&side(1000.0));
        begin(&mut wide);
        wide.hear(&side(0.0));
        loud(&sides(&wide)[0])
    };

    let (going_on, anew) = (after(|_| {}), after(Wide::begin));

    assert!(going_on > 1.0);
    assert!(anew == 0.0, "{anew}");
}
