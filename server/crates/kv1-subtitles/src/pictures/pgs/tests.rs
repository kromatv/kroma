use super::super::testing::shown;
use super::*;

const STARTS: u8 = 0x80;
const SCREEN: [u8; 4] = [0x07, 0x80, 0x04, 0x38];
const WHITE: Colour = [255, 255, 255, 255];
const BLACK: Colour = [0, 0, 0, 128];

fn segment(kind: u8, content: &[u8]) -> Vec<u8> {
    [&[kind][..], &(content.len() as u16).to_be_bytes(), content].concat()
}

// Colour 1 is white and 2 a black the film is seen through.
fn palette() -> Vec<u8> {
    segment(
        PALETTE,
        &[0, 0, 1, 235, 128, 128, 255, 2, 16, 128, 128, 128],
    )
}

fn object(number: u8, (width, height): (u8, u8), coded: &[u8]) -> Vec<u8> {
    let head = [0, number, 0, 0xC0, 0, 0, 0, 0, width, 0, height];
    segment(OBJECT, &[&head[..], coded].concat())
}

fn composed(state: u8, places: &[&[u8]]) -> Vec<u8> {
    let head = [&SCREEN[..], &[0x10, 0, 0, state, 0, 0, places.len() as u8]].concat();
    segment(COMPOSITION, &[&head[..], &places.concat()].concat())
}

// Two rows: a white pixel, two black ones and a white one, then four white.
const ROWS: [u8; 11] = [1, 0, 0x82, 2, 1, 0, 0, 0, 0x84, 1, 0];

fn whole() -> Vec<u8> {
    let place: &[u8] = &[0, 5, 0, 0, 0, 100, 0, 200];
    [
        composed(STARTS, &[place]),
        palette(),
        object(5, (4, 2), &ROWS),
    ]
    .concat()
}

#[test]
fn a_composition_places_an_object_on_the_screen() {
    let drawn = Pgs::default().read(&whole()).expect("a composition");

    let [picture] = &drawn.pictures[..] else {
        panic!("{drawn:?}")
    };
    assert_eq!(
        (drawn.screen, picture.at()),
        ((1920, 1080), [100, 200, 4, 2])
    );
    assert_eq!((drawn.after, drawn.lasting), (0, None));
    let first = [WHITE, BLACK, BLACK, WHITE];
    assert_eq!(shown(&picture.png()).pixels, [first, [WHITE; 4]].concat());
}

#[test]
fn a_composition_may_show_a_part_of_an_object() {
    let place: &[u8] = &[0, 5, 0, CROPPED, 0, 100, 0, 200, 0, 1, 0, 0, 0, 2, 0, 1];
    let bytes = [
        composed(STARTS, &[place]),
        palette(),
        object(5, (4, 2), &ROWS),
    ]
    .concat();

    let drawn = Pgs::default().read(&bytes).expect("a composition");

    let [picture] = &drawn.pictures[..] else {
        panic!("{drawn:?}")
    };
    assert_eq!(picture.at(), [100, 200, 2, 1]);
    assert_eq!(shown(&picture.png()).pixels, [BLACK; 2]);
}

#[test]
fn what_came_since_the_epoch_began_can_be_shown_again() {
    let mut pgs = Pgs::default();
    pgs.read(&whole());
    let moved: &[u8] = &[0, 5, 0, 0, 0, 7, 0, 9];

    let again = pgs
        .read(&composed(GOES_ON, &[moved]))
        .expect("a composition");
    let cleared = pgs.read(&composed(GOES_ON, &[])).expect("a composition");
    let anew = pgs
        .read(&composed(STARTS, &[moved]))
        .expect("a composition");

    assert_eq!(again.pictures[0].at(), [7, 9, 4, 2]);
    assert!(cleared.pictures.is_empty());
    assert!(anew.pictures.is_empty());
}

#[test]
fn an_object_may_come_in_several_parts() {
    let place: &[u8] = &[0, 5, 0, 0, 0, 0, 0, 0];
    let rest = segment(OBJECT, &[&[0, 5, 0, 0x40][..], &ROWS[4..]].concat());
    let parts = [
        composed(STARTS, &[place]),
        palette(),
        object(5, (4, 2), &ROWS[..4]),
        rest,
    ];

    let drawn = Pgs::default().read(&parts.concat()).expect("a composition");

    let whole = Pgs::default().read(&whole()).expect("a composition");
    assert_eq!(drawn.pictures[0].png(), whole.pictures[0].png());
}

#[test]
fn only_a_composition_that_starts_an_epoch_stands_alone() {
    assert!(stands_alone(&whole()));
    assert!(!stands_alone(&composed(GOES_ON, &[])));
    assert!(!stands_alone(&palette()));
}

#[test]
fn a_run_is_of_one_colour_and_may_be_long() {
    let runs: [&[u8]; 6] = [
        &[7],
        &[0, 5],
        &[0, 0x41, 0x02],
        &[0, 0x83, 7],
        &[0, 0xC1, 0x02, 7],
        &[0, 0xC1, 0x02],
    ];

    let read = runs.map(|coded| run(coded).map(|(colour, count, _)| (colour, count)));

    let expected = [
        Some((7, 1)),
        Some((0, 5)),
        Some((0, 258)),
        Some((7, 3)),
        Some((7, 258)),
        None,
    ];
    assert_eq!(read, expected);
}

#[test]
fn the_colours_of_an_old_screen_are_not_those_of_a_new_one() {
    let red = [81, 240, 90, 255];

    let (old, new) = (colour(red, false), colour(red, true));

    assert_eq!(old, [254, 0, 0, 255]);
    assert_eq!(new, [255, 24, 0, 255]);
}

#[test]
fn a_damaged_subtitle_shows_nothing_or_what_is_left_of_it() {
    let whole = whole();

    for cut in 0..whole.len() {
        assert!(
            Pgs::default()
                .read(&whole[..cut])
                .is_none_or(|drawn| drawn.pictures.len() <= 1)
        );
    }
    for (at, bit) in (0..whole.len()).flat_map(|at| (0..8).map(move |bit| (at, bit))) {
        let mut damaged = whole.clone();
        damaged[at] ^= 1 << bit;
        assert!(
            Pgs::default()
                .read(&damaged)
                .is_none_or(|drawn| drawn.pictures.len() <= 1)
        );
    }
}
