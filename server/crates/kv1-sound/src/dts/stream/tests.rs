use super::super::testing::with;
use super::*;

#[test]
fn a_track_is_as_its_first_frame_says() {
    let stream = Stream::of(&with(7, 8)).expect("a stream");

    assert_eq!((stream.lasting(), stream.rate()), (512, 44_100));
}

#[test]
fn what_begins_with_no_frame_is_no_track() {
    assert_eq!(Stream::of(&[0x64, 0x58, 0x20, 0x25, 0, 0, 0, 0]), None);
}
