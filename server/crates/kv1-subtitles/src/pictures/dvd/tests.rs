use super::super::testing::shown;
use super::*;

const TOLD: &str = "# VobSub index file\nsize: 64x48\n\
    palette: 000000, ff0000, 00ff00, 0000ff, 111111, 222222";
const END: u8 = 0xFF;
const RED: Colour = [255, 0, 0, 255];
const GREEN: Colour = [0, 255, 0, 119];

// Runs of so many pixels of a colour, each row from a whole byte. A run of none
// goes on to the end of its row.
fn coded(rows: &[&[(usize, u8)]]) -> Vec<u8> {
    let mut bytes = Vec::new();
    for row in rows {
        let mut halves = Vec::new();
        for (count, colour) in *row {
            let value = count << 2 | usize::from(*colour);
            let length = match value {
                4..16 => 1,
                16..64 => 2,
                64..256 => 3,
                _ => 4,
            };
            halves.extend(
                (0..length)
                    .rev()
                    .map(|half| (value >> (half * 4) & 15) as u8),
            );
        }
        bytes.extend(
            halves
                .chunks(2)
                .map(|two| two[0] << 4 | two.get(1).unwrap_or(&0)),
        );
    }
    bytes
}

// A picture of `size` at (2, 4), its even rows and then its odd ones.
fn subtitle((width, height): (u8, u8), fields: [&[&[(usize, u8)]]; 2]) -> Vec<u8> {
    let [even, odd] = fields.map(coded);
    let (from, until) = (4, 4 + even.len() as u8);
    let orders = until + odd.len() as u8;
    let last = orders + 24;
    let shown = [
        &[0, 90, 0, last, 1][..],
        &[3, 0x32, 0x10, 4, 0x07, 0xF0],
        &[5, 0, 0x20, width + 1, 0, 0x40, height + 3],
        &[6, 0, from, 0, until, END],
    ];
    let cleared = [1, 194, 0, last, 2, END];
    [
        &[0, 0, 0, orders][..],
        &even,
        &odd,
        &shown.concat(),
        &cleared,
    ]
    .concat()
}

#[test]
fn a_picture_is_drawn_from_its_two_fields() {
    let even: [&[(usize, u8)]; 2] = [&[(3, 1), (0, 2)], &[(20, 1)]];
    let odd: [&[(usize, u8)]; 1] = [&[(4, 2), (16, 1)]];

    let drawn = Dvd::read(TOLD)
        .read_one(&subtitle((20, 3), [&even, &odd]))
        .expect("a picture");

    let [picture] = &drawn.pictures[..] else {
        panic!("{drawn:?}")
    };
    let expected = [
        vec![RED; 3],
        vec![GREEN; 17],
        vec![GREEN; 4],
        vec![RED; 16],
        vec![RED; 20],
    ];
    assert_eq!((drawn.screen, picture.at()), ((64, 48), [2, 4, 20, 3]));
    assert_eq!(shown(&picture.png()).pixels, expected.concat());
}

#[test]
fn a_picture_comes_and_goes_when_its_orders_say() {
    let row: &[(usize, u8)] = &[(0, 1)];

    let drawn = Dvd::read(TOLD)
        .read_one(&subtitle((8, 2), [&[row], &[row]]))
        .expect("a picture");

    assert_eq!((drawn.after, drawn.lasting), (1024, Some(4096)));
}

#[test]
fn a_track_that_says_nothing_of_itself_has_a_usual_screen_and_greys() {
    let dvd = Dvd::read("palette: none");

    assert_eq!(dvd.screen, SCREEN);
    assert_eq!((dvd.colours[0], dvd.colours[15]), ([0; 3], [255; 3]));
}

#[test]
fn an_order_that_is_not_known_ends_the_list_and_a_long_one_is_passed_over() {
    let mut orders = Orders::default();

    orders.take(&[7, 0, 4, 9, 9, 3, 1, 2, 8, 4, 3, 4], 5);

    assert_eq!((orders.colours, orders.covers), ([1, 2], [0, 0]));
    assert_eq!((orders.starts, orders.stops), (None, None));
}

#[test]
fn a_damaged_subtitle_shows_nothing_or_what_is_left_of_it() {
    let row: &[(usize, u8)] = &[(3, 1), (5, 2)];
    let whole = subtitle((8, 4), [&[row, row], &[row, row]]);
    let dvd = Dvd::read(TOLD);

    for cut in 0..whole.len() {
        assert!(
            dvd.read_one(&whole[..cut])
                .is_none_or(|drawn| drawn.pictures.len() <= 1)
        );
    }
    for (at, bit) in (0..whole.len()).flat_map(|at| (0..8).map(move |bit| (at, bit))) {
        let mut damaged = whole.clone();
        damaged[at] ^= 1 << bit;
        assert!(
            dvd.read_one(&damaged)
                .is_none_or(|drawn| drawn.pictures.len() <= 1)
        );
    }
}
