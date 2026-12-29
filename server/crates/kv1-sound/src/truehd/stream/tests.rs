use super::super::restart::Restart;
use super::super::testing::{Fields, begun, stereo, unit};
use super::*;

fn mix(params: Fields) -> Fields {
    [begun(&stereo()), params, vec![(0, 32)]].concat()
}

// The two channels of the mix again, and one more.
fn more() -> Fields {
    let mut restart = Restart {
        coded: 2..=2,
        mixed: 2,
        ..stereo()
    };
    restart.places[2] = 2;
    begun(&restart)
}

#[test]
fn a_stream_says_how_it_was_made() {
    let stream = Stream::of(&unit(true, &[mix(vec![])])).expect("a stream");

    assert_eq!(
        (stream.lasting(), stream.rate(), stream.mix()),
        (40, 48_000, Some(1.0))
    );
}

#[test]
fn a_stream_is_read_from_a_unit_that_says_what_it_is_part_of() {
    assert_eq!(Stream::of(&unit(false, &[mix(vec![])])), None);
    assert_eq!(Stream::of(&unit(true, &[vec![(0, 32)]])), None);
    assert_eq!(Stream::of(&[]), None);
}

#[test]
fn a_first_layer_that_leaves_channels_out_is_refused() {
    let layers = [mix(vec![]), [more(), vec![(0, 32)]].concat()];

    assert_eq!(Stream::of(&unit(true, &layers)), None);
}

#[test]
fn a_first_layer_that_needs_another_is_refused() {
    let first =
        |restart: Restart| Stream::of(&unit(true, &[[begun(&restart), vec![(0, 32)]].concat()]));

    assert_eq!(
        first(Restart {
            coded: 1..=1,
            ..stereo()
        }),
        None
    );
    assert_eq!(
        first(Restart {
            has_noise_channels: false,
            ..stereo()
        }),
        None
    );
}

// Six channels, those from `first` on in the second of two layers.
fn six(first: usize) -> [Fields; 2] {
    let restart = Restart {
        coded: first..=5,
        mixed: 5,
        places: std::array::from_fn(|place| place.min(5)),
        ..stereo()
    };
    [mix(vec![]), [begun(&restart), vec![(0, 32)]].concat()]
}

#[test]
fn a_stream_whose_first_layer_is_no_mix_is_read_with_the_second() {
    let stream = Stream::of(&unit(true, &six(2))).expect("a stream");

    assert_eq!(stream.mix(), None);
}

#[test]
fn a_stream_with_a_channel_in_neither_layer_is_refused() {
    assert_eq!(Stream::of(&unit(true, &six(3))), None);
}
