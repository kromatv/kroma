use super::super::testing::{SIZE, fields, frame, with};
use super::*;
use crate::bits::testing::written;

#[test]
fn a_header_says_how_its_frame_is_coded() {
    let expected = Frame {
        size: SIZE,
        slots: 16,
        rate: 48_000,
        layout: 9,
        bass: 4,
        goes_on: true,
        body: 104,
        ..Frame::default()
    };

    assert_eq!(frame(), expected);
    assert_eq!(frame().lasting(), 512);
}

#[test]
fn every_flag_is_read_from_its_own_bit() {
    let read = |at, value| Frame::read(&with(at, value)).expect("a frame");

    assert!(read(8, 31).is_lossless);
    assert!(read(10, 1).has_range);
    assert!(read(13, 1).is_marked);
    assert!(!read(15, 0).goes_on);
    assert!(read(16, 1).is_exact);
    assert_eq!(read(20, 2).is_joined, [true, false]);
    assert_eq!(read(20, 1).is_joined, [false, true]);
    assert_eq!(read(7, 8).rate, 44_100);
    assert_eq!(read(14, 1).bass, 2);
}

#[test]
fn a_frame_that_can_be_checked_holds_a_number_more() {
    let mut fields = fields();
    fields[3].0 = 1;
    fields.insert(16, (0xABCD, 16));
    fields[17].0 = 1;

    let frame = Frame::read(&written(&fields)).expect("a frame");

    assert!(frame.is_checked && frame.is_exact);
    assert_eq!(frame.body, 120);
}

#[test]
fn what_no_stream_holds_is_no_frame() {
    const REFUSED: [(usize, u32); 9] = [
        (0, 0x7FFE_8000),
        (1, 0),
        (2, 30),
        (4, 14),
        (5, 94),
        (6, 10),
        (7, 0),
        (9, 1),
        (14, 3),
    ];

    for (at, value) in REFUSED {
        assert_eq!(Frame::read(&with(at, value)), None, "field {at}");
    }
    assert_eq!(Frame::read(&[]), None);
    assert!(Frame::read(&with(5, 95)).is_some());
}
