use super::*;
use crate::bits::testing::written;

// How long, how fast, which channels and how deep, then its number and what else
// `more` says.
fn frame([lasting, rate, channels, depth]: [u32; 4], more: &[(u32, u32)]) -> Option<Frame> {
    let head = [
        (SYNC, 15),
        (0, 1),
        (lasting, 4),
        (rate, 4),
        (channels, 4),
        (depth, 3),
        (0, 1),
    ];
    Frame::read(&written(&[&head, more].concat()))
}

#[test]
fn a_header_says_what_its_frame_holds() {
    let read = frame([12, 10, 1, 4], &[(5, 8), (0xAB, 8)]);

    let told = Frame {
        lasting: 4096,
        channels: 2,
        pair: Pair::Apart,
        depth: Some(16),
        body: 48,
    };
    assert_eq!(read, Some(told));
}

#[test]
fn a_frame_lasts_as_long_as_one_of_the_usual_ones_or_as_it_says() {
    let lasting = |told, more: &[(u32, u32)]| {
        frame([told, 10, 0, 4], &[&[(0, 8)], more].concat())
            .map(|frame| (frame.lasting, frame.body))
    };

    assert_eq!(lasting(0, &[]), None);
    assert_eq!(lasting(1, &[]), Some((192, 48)));
    assert_eq!(lasting(2, &[]), Some((576, 48)));
    assert_eq!(lasting(5, &[]), Some((4608, 48)));
    assert_eq!(lasting(6, &[(99, 8)]), Some((100, 56)));
    assert_eq!(lasting(7, &[(999, 16)]), Some((1000, 64)));
    assert_eq!(lasting(8, &[]), Some((256, 48)));
    assert_eq!(lasting(15, &[]), Some((32_768, 48)));
}

#[test]
fn a_rate_or_a_number_that_takes_more_room_moves_the_body() {
    let body = |rate, number: &[(u32, u32)]| frame([8, rate, 0, 4], number).map(|frame| frame.body);

    assert_eq!(body(12, &[(0, 8)]), Some(56));
    assert_eq!(body(13, &[(0, 8)]), Some(64));
    assert_eq!(body(14, &[(0, 8)]), Some(64));
    assert_eq!(body(10, &[(0xC2, 8), (0x80, 8)]), Some(56));
    assert_eq!(body(10, &[(0xE1, 8), (0x80, 8), (0x80, 8)]), Some(64));
}

#[test]
fn two_channels_may_be_held_together() {
    let pair = |told| frame([8, 10, told, 4], &[(0, 8)]).map(|frame| (frame.channels, frame.pair));

    assert_eq!(pair(7), Some((8, Pair::Apart)));
    assert_eq!(pair(8), Some((2, Pair::LeftAndDifference)));
    assert_eq!(pair(9), Some((2, Pair::DifferenceAndRight)));
    assert_eq!(pair(10), Some((2, Pair::MiddleAndDifference)));
    assert_eq!(pair(11), None);
}

#[test]
fn a_sample_is_as_deep_as_the_frame_or_the_stream_says() {
    let depth = |told| frame([8, 10, 0, told], &[(0, 8)]).map(|frame| frame.depth);

    let told = [Some(None), Some(Some(8)), Some(Some(12)), None];
    assert_eq!([0, 1, 2, 3].map(depth), told);
    assert_eq!(
        [4, 5, 6, 7].map(depth),
        [16, 20, 24, 32].map(|deep| Some(Some(deep)))
    );
}

#[test]
fn what_does_not_begin_a_frame_is_refused() {
    assert_eq!(Frame::read(&[0xFF, 0xF1, 0xC0, 0, 0, 0]), None);
    assert_eq!(Frame::read(&[]), None);
}
