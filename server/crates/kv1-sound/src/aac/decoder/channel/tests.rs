use super::*;
use crate::aac::tables::{BOOK1, BOOK11, STEPS};
use crate::bits::testing::written;

type Fields = Vec<(u32, u32)>;

const STEP: (u32, u32) = (100, 8);
const NOTHING_MORE: (u32, u32) = (0, 3);

fn long(bands: u32) -> Fields {
    vec![(0, 1), (0, 2), (0, 1), (bands, 6), (0, 1)]
}

fn code(book: &[(u8, u32)], place: usize) -> (u32, u32) {
    let (width, code) = book[place];
    (code, width.into())
}

fn change(by: i32) -> (u32, u32) {
    code(&STEPS, (by + 60) as usize)
}

fn read(parts: &[&[(u32, u32)]]) -> Option<Channel> {
    let ruler = Ruler::of(48_000, false);
    Channel::read(&mut Bits::at(&written(&parts.concat()), 0), None, ruler)
}

#[test]
fn lines_are_as_loud_as_their_band_says() {
    let sections = [(1, 4), (2, 5)];
    let steps = [change(0), change(4)];
    let ones = code(&BOOK1, 80);
    let nothing = code(&BOOK1, 40);

    let channel = read(&[
        &[STEP],
        &long(2),
        &sections,
        &steps,
        &[NOTHING_MORE, ones, nothing],
    ]);
    let turned = read(&[
        &[STEP],
        &long(2),
        &sections,
        &steps,
        &[NOTHING_MORE, nothing, ones],
    ]);

    assert_eq!(
        channel.expect("a channel").lines[..5],
        [1.0, 1.0, 1.0, 1.0, 0.0]
    );
    assert_eq!(
        turned.expect("a channel").lines[3..9],
        [0.0, 2.0, 2.0, 2.0, 2.0, 0.0]
    );
}

#[test]
fn a_line_past_the_last_book_is_told_in_full() {
    let sections = [(11, 4), (1, 5)];
    let both_open = [code(&BOOK11, 288), (1, 1), (0, 1)];
    let twenty = [(0, 1), (4, 4)];
    let largest = [(0x1FE, 9), (0xFFF, 12)];
    let nothing = code(&BOOK11, 0);
    let lines = [&both_open[..], &twenty, &largest, &[nothing]].concat();

    let channel = read(&[
        &[STEP],
        &long(1),
        &sections,
        &[change(0), NOTHING_MORE],
        &lines,
    ]);

    let lines = channel.expect("a channel").lines;
    let power = |line: f32| line.powf(4.0 / 3.0);
    assert_eq!(lines[..4], [-power(20.0), power(8191.0), 0.0, 0.0]);
}

#[test]
fn a_pulse_makes_a_line_larger_whichever_its_sign() {
    let sections = [(1, 4), (3, 5)];
    let steps = [change(0); 3];
    let pulses = [
        (1, 1),
        (2, 2),
        (1, 6),
        (0, 5),
        (7, 4),
        (1, 5),
        (7, 4),
        (1, 5),
        (7, 4),
        (0, 2),
    ];
    let nothing = code(&BOOK1, 40);
    let less_more = code(&BOOK1, 2 * 27 + 3 + 1);
    let lines = [nothing, less_more, nothing];

    let channel = read(&[&[STEP], &long(3), &sections, &steps, &pulses, &lines]);

    let power = |line: f32| line.powf(4.0 / 3.0);
    let lines = channel.expect("a channel").lines;
    assert_eq!(
        lines[3..8],
        [0.0, power(8.0), -power(8.0), -power(7.0), 0.0]
    );
}

#[test]
fn noise_and_the_side_a_band_is_on_go_by_steps_of_their_own() {
    let sections = [
        (13, 4),
        (2, 5),
        (1, 4),
        (1, 5),
        (14, 4),
        (1, 5),
        (15, 4),
        (1, 5),
        (0, 4),
        (1, 5),
    ];
    let steps = [(256 + 5, 9), change(3), change(-1), change(2), change(-7)];
    let nothing = code(&BOOK1, 40);

    let channel = read(&[
        &[STEP],
        &long(6),
        &sections,
        &steps,
        &[NOTHING_MORE, nothing],
    ]);

    let told = channel.expect("a channel").told;
    let expected = [
        (NOISE, 15),
        (NOISE, 18),
        (1, 99),
        (TURNED, 2),
        (ALIKE, -5),
        (SILENT, 0),
    ];
    assert_eq!(told, expected);
}

#[test]
fn a_run_of_bands_goes_on_past_what_one_number_holds() {
    let sections = [(0, 4), (31, 5), (2, 5)];

    let channel = read(&[&[STEP], &long(33), &sections, &[NOTHING_MORE]]).expect("a channel");

    assert_eq!(channel.told, [(SILENT, 0); 33]);
}

#[test]
fn what_no_encoder_writes_is_damage() {
    let of = |sections: &[(u32, u32)], rest: &[(u32, u32)]| {
        read(&[&[STEP], &long(2), sections, rest, &[(0, 32)]]).is_some()
    };
    let steps = [change(0), change(0)];

    assert!(of(&[(1, 4), (2, 5)], &steps));
    assert!(!of(&[(12, 4), (2, 5)], &steps));
    assert!(!of(&[(1, 4), (3, 5)], &steps));
    assert!(!of(&[(1, 4), (0, 5)], &steps));
    assert!(!of(
        &[(1, 4), (2, 5)],
        &[change(60), change(60), change(60)]
    ));
    assert!(!of(&[(0, 4), (2, 5)], &[(0b001, 3)]));
}

#[test]
fn a_pulse_past_the_last_line_or_in_a_short_block_is_damage() {
    let short = [(0, 1), (2, 2), (0, 1), (0, 4), (0, 7)];
    let pulse = |band| {
        [
            (1, 1),
            (3, 2),
            (band, 6),
            (31, 5),
            (1, 4),
            (31, 5),
            (1, 4),
            (31, 5),
            (1, 4),
            (31, 5),
            (1, 4),
            (0, 2),
        ]
    };

    let read = |shape: &[(u32, u32)], band| read(&[&[STEP], shape, &pulse(band)]).is_some();

    assert!(read(&long(0), 46));
    assert!(!read(&long(0), 49));
    assert!(!read(&short, 0));
}
