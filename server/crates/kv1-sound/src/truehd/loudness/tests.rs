use super::super::testing::{begun, stereo};
use super::*;
use crate::bits::testing::written;

const ONE: (u32, u32) = (0b01, 2);
const HERE: [u32; 2] = [0b01111, 0b1111];

fn layer(restart: &Restart, params: &[(u32, u32)]) -> Layer {
    let bytes = written(&[&begun(restart)[..], params, &[(0, 32)]].concat());
    Layer::begin(&bytes).expect("a layer")
}

fn places(places: &[usize]) -> Restart {
    let mut all = [0; MOST];
    all[..places.len()].copy_from_slice(places);
    Restart {
        coded: 2..=places.len() - 1,
        mixed: places.len() - 1,
        has_noise_channels: false,
        places: all,
        ..stereo()
    }
}

// What each side of the mix is coded as is what is heard.
fn mix() -> Layer {
    layer(&stereo(), &[(0, 4)])
}

// Each front channel of three is its side of the mix twice, less the middle.
fn whole_of_three(middle: (u32, u32)) -> Layer {
    let side = |into: u32| {
        let own = match into {
            0 => [(1, 1), ONE, (0, 1)],
            _ => [(0, 1), (1, 1), ONE],
        };
        [
            &[(into, 4), (0, 4), (0, 1)][..],
            &own,
            &[(1, 1), middle, (0, 4)],
        ]
        .concat()
    };
    let up = [(1, 1), (1, 4), (1, 4), (0, 4)];
    layer(
        &places(&[0, 1, 2]),
        &[&[(0, 2), (1, 1), (2, 4)][..], &side(0), &side(1), &up].concat(),
    )
}

#[test]
fn a_mix_is_made_as_loud_as_what_it_is_made_of() {
    const LESS_ONE: (u32, u32) = (0b11, 2);

    let louder = louder(&mix(), &whole_of_three(LESS_ONE), [0b00011, 0]);

    assert_eq!(louder, Some(2.0));
}

#[test]
fn a_mix_that_leaves_a_channel_out_is_no_mix() {
    const NOTHING: (u32, u32) = (0b00, 2);

    assert_eq!(louder(&mix(), &whole_of_three(NOTHING), [0b00011, 0]), None);
    assert_eq!(
        louder(&mix(), &layer(&places(&[0, 1, 2]), &[]), [0b00011, 0]),
        None
    );
}

#[test]
fn the_bass_may_be_left_out_of_a_mix() {
    let whole = layer(&places(&[0, 1, 2]), &[]);

    assert_eq!(louder(&mix(), &whole, [0b00101, 0]), Some(1.0));
}

#[test]
fn sides_may_be_held_the_other_way_round() {
    let mut turned = places(&[1, 0]);
    turned.coded = 0..=1;
    let turned = layer(&turned, &[]);

    assert_eq!(louder(&mix(), &turned, [0; 2]), None);
    assert_eq!(louder(&turned, &turned, [0; 2]), Some(1.0));
}

#[test]
fn channels_that_cannot_be_told_apart_are_no_whole() {
    let twice_the_same = [
        (0, 2),
        (1, 1),
        (1, 4),
        (2, 4),
        (0, 4),
        (0, 1),
        (1, 1),
        ONE,
        (0, 2),
        (0, 4),
    ];
    let whole = layer(&places(&[0, 1, 2]), &twice_the_same);

    assert_eq!(louder(&mix(), &whole, [0b00011, 0]), None);
}

#[test]
fn channels_are_where_a_room_the_stream_tells_of_has_them() {
    let heard = |places_: &[usize]| room(&places(places_), HERE);

    assert_eq!(heard(&[0]), Some(vec![CENTER]));
    assert_eq!(heard(&[1, 0]), Some(vec![RIGHT, LEFT]));
    let six = vec![LEFT, RIGHT, CENTER, AROUND_RIGHT, AROUND_LEFT, BASS];
    assert_eq!(heard(&[0, 1, 2, 5, 4, 3]), Some(six));
    assert_eq!(heard(&[0, 1, 2]), None);
    assert_eq!(heard(&[0, 2]), None);
}

#[test]
fn a_room_may_have_channels_of_any_kind() {
    assert_eq!(all_of(0b1_1111_1111_1111).len(), 20);
    assert_eq!(all_of(0b0_0000_1000_0010), [CENTER, BEHIND]);
    assert_eq!(all_of(0b1_1000_0000_0001), [LEFT, RIGHT, CENTER, BASS]);
}
