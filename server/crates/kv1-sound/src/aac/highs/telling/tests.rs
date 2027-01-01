use super::*;
use crate::aac::highs::testing::{By, HEAD, frame};
use crate::aac::testing::Fields;
use crate::bits::testing::written;

const RATE: u32 = 48_000;
const SAME: (u32, u32) = (0, 1);
const NEW: (u32, u32) = (1, 1);

fn headed(head: &[(u32, u32)], rest: &Fields) -> Fields {
    [&[NEW], head, rest].concat()
}

fn going_on(rest: &Fields) -> Fields {
    [&[SAME][..], rest].concat()
}

// How many channels are told by each of `frames`, and whether the bands change. None for
// one that is not read.
fn read(telling: &mut Telling, frames: &[Fields]) -> Vec<Option<(usize, bool)>> {
    let each = frames.iter().map(|fields| {
        let until = fields.iter().map(|(_, width)| *width as usize).sum();
        let heard = telling.read(&mut Bits::at(&written(fields), 0), (1, until))?;
        Some((heard.told.len(), heard.begins))
    });
    each.collect()
}

#[test]
fn nothing_is_told_before_the_track_says_how() {
    let [by_band, by_time] = [By::Band, By::Time].map(|by| frame(&by));
    let mut telling = Telling::of(RATE, None);

    let heard = read(
        &mut telling,
        &[
            going_on(&by_band),
            headed(&HEAD, &by_band),
            going_on(&by_time),
        ],
    );

    assert_eq!(heard, [Some((0, false)), Some((1, true)), Some((1, false))]);
}

#[test]
fn levels_told_by_how_they_change_wait_for_some_told_by_themselves() {
    let head = Head::read(&mut Bits::at(&written(&HEAD), 0));
    let [by_band, by_time] = [By::Band, By::Time].map(|by| going_on(&frame(&by)));
    let mut telling = Telling::of(RATE, Some(head));

    let heard = read(&mut telling, &[by_time.clone(), by_band, by_time]);

    let told: Vec<_> = heard.into_iter().flatten().collect();
    assert_eq!(told, [(0, false), (1, false), (1, false)]);
}

#[test]
fn only_other_bands_begin_anew() {
    let mut louder = HEAD;
    louder[9].0 ^= 0b01_00_00;
    let mut higher = HEAD;
    higher[1].0 += 1;
    let by_time = frame(&By::Time);
    let mut telling = Telling::of(RATE, None);

    let heard = read(
        &mut telling,
        &[
            headed(&HEAD, &frame(&By::Band)),
            headed(&HEAD, &by_time),
            headed(&louder, &by_time),
            headed(&higher, &by_time),
        ],
    );

    let told: Vec<_> = heard.into_iter().flatten().collect();
    assert_eq!(told, [(1, true), (1, false), (1, false), (0, true)]);
}

#[test]
fn bands_that_cannot_be_are_damage() {
    let mut reversed = HEAD;
    reversed[1].0 = 15;
    reversed[2].0 = 0;
    let mut telling = Telling::of(RATE, None);

    let heard = read(&mut telling, &[headed(&reversed, &frame(&By::Band))]);

    assert_eq!(heard, [None]);
}

#[test]
fn what_ends_too_soon_is_damage() {
    const SIXTEEN_BYTES: [(u32, u32); 7] =
        [(1, 1), (15, 4), (1, 8), (0, 32), (0, 32), (0, 32), (0, 32)];
    let short = headed(&HEAD, &frame(&By::Band));
    let long = [&short[..short.len() - 1], &SIXTEEN_BYTES].concat();

    let is_read = [short, long].map(|fields| {
        let until: u32 = fields.iter().map(|(_, width)| width).sum();
        [until, until - 1].map(|until| {
            let told = written(&fields);
            let mut telling = Telling::of(RATE, None);
            telling
                .read(&mut Bits::at(&told, 0), (1, until as usize))
                .is_some()
        })
    });

    assert_eq!(is_read, [[true, false]; 2]);
}

#[test]
fn one_channel_may_be_told_to_be_two_but_two_may_not() {
    /// Two channels in the wide bands of one part, told together.
    const PAIR: [(u32, u32); 9] = [
        (0b01, 2),
        (0, 2 + 2 + 1),
        (0, 2 * 2),
        (0, 2),
        (30, 7),
        (0, 4 * 2),
        (10, 5),
        (12, 6),
        (0, 4 + 5 + 2),
    ];
    const TWO: (u32, u32) = (2, 2);
    const OTHER: (u32, u32) = (0, 2);
    let mut alone = frame(&By::Band);
    alone.pop();
    let parts = |(count, told): (usize, &[(u32, u32)]), more: &[(u32, u32)]| {
        let fields = headed(&HEAD, &[told, &[(1, 1)], more].concat());
        let until = fields.iter().map(|(_, width)| *width as usize).sum();
        let heard = Telling::of(RATE, None)
            .read(&mut Bits::at(&written(&fields), 0), (count, until))
            .expect("levels");
        assert_eq!(heard.told.len(), count);
        heard.parts.len()
    };
    let long = |kind| {
        parts(
            (1, &alone),
            &[(15, 4), (1, 8), kind, (0, 32), (0, 32), (0, 32), (0, 30)],
        )
    };

    let other = [
        parts((1, &alone), &[(1, 4), OTHER, (0, 6)]),
        long(OTHER),
        parts((1, &alone), &[(0, 4), TWO]),
        parts((2, &PAIR), &[(1, 4), TWO, (0, 6)]),
    ];
    let two = [parts((1, &alone), &[(1, 4), TWO, (0, 6)]), long(TWO)];

    assert_eq!(other, [0; 4]);
    assert_eq!(two, [1; 2]);
}
