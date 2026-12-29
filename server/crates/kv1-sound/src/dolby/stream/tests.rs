use super::super::testing::{dependent, enhanced, plain};
use super::*;

const PACKED: [(u32, u32); 7] = [(0, 1), (0, 1), (1, 1), (1, 6), (0, 7), (1, 1), (16, 8)];

fn stream(sample: &[u8]) -> Stream {
    Stream::of(sample).expect("a stream")
}

#[test]
fn a_plain_track_is_told_in_three_bytes() {
    let stream = stream(&plain());

    assert_eq!((stream.lasting(), stream.rate()), (1536, 48_000));
    assert_eq!(stream.dac3(), [0x10, 0x3D, 0xE0]);
}

#[test]
fn an_enhanced_track_says_its_bitrate() {
    let stream = stream(&enhanced(768, &[]));

    assert_eq!(stream.dec3(), [0x06, 0x00, 0x20, 0x0F, 0x00]);
}

#[test]
fn channels_in_a_frame_of_their_own_belong_to_the_track() {
    const BACK_PAIR: u32 = 1 << 9;
    let sample = [enhanced(768, &[]), dependent(256, BACK_PAIR)].concat();

    let stream = stream(&sample);

    assert_eq!(stream.lasting(), 1536);
    assert_eq!(stream.dec3(), [0x08, 0x00, 0x20, 0x0F, 0x02, 0x02]);
}

#[test]
fn a_track_with_objects_says_how_many() {
    let stream = stream(&enhanced(768, &PACKED));

    assert_eq!(stream.dec3()[5..], [1, 16]);
}

#[test]
fn a_track_cannot_begin_with_channels_that_go_with_others() {
    assert_eq!(Stream::of(&dependent(256, 1)), None);
    assert_eq!(Stream::of(&[]), None);
}
