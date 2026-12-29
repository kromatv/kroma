use super::super::testing::{frame, loudest, plan};
use super::*;

type Fields = Vec<(u32, u32)>;

const NO: (u32, u32) = (0, 1);
const YES: (u32, u32) = (1, 1);
// A block that says nothing new.
const AS_BEFORE: [(u32, u32); 3] = [NO; 3];

fn single() -> Frame {
    Frame {
        is_enhanced: true,
        is_convertible: true,
        layout: 1,
        blocks: 6,
        ..Frame::default()
    }
}

// Reads a frame of these blocks, each of which must take all that is told of it.
// `see` is given what was read, after each.
fn read(frame: &Frame, (plan, told): (Fields, &[Fields]), mut see: impl FnMut(&Blocks)) {
    let bytes = super::super::testing::frame(&[plan, told.concat()].concat(), 256);
    let mut bits = Bits::at(&bytes, 0);
    let mut blocks = Blocks::default();
    let plan = &blocks.begin(&mut bits, frame);
    for (at, told) in told.iter().enumerate() {
        let widths = told.iter().map(|(_, width)| *width as usize);
        let end = bits.passed() + widths.sum::<usize>();
        let read = blocks.read(&mut bits, Place { frame, plan, at });
        assert_eq!((read.is_some(), bits.passed()), (true, end), "block {at}");
        see(&blocks);
    }
}

fn is_heard(lines: &[f32]) -> bool {
    lines.iter().all(|line| *line != 0.0)
}

#[test]
fn a_block_may_say_how_loud_it_is_and_hold_bytes_to_leave_out() {
    const SKIPPED: u32 = 0b00_0001;
    let louder = [YES, (0b110, 3), (5, 5)];
    let left_out = [YES, (3, 9), (0xAB_CDEF, 24)];
    let first = [&louder[..], &[NO, (0, 6)], &loudest(73), &[NO], &left_out].concat();
    let next = [&AS_BEFORE[..], &[NO]].concat();
    let mut loudness = Vec::new();

    read(&single(), (plan(SKIPPED, 0), &[first, next]), |blocks| {
        loudness.push(blocks.loudness[0]);
    });

    assert_eq!(loudness, [37.0 / 128.0; 2]);
}

#[test]
fn a_channel_whose_blocks_are_coded_together_is_read_with_the_first() {
    let first = [&[NO, NO, (60, 6)][..], &loudest(253), &[NO, (0, 2)]].concat();
    let mut lines = Vec::new();

    read(
        &single(),
        (plan(0, 1), &[first, AS_BEFORE.to_vec()]),
        |blocks| lines.push(blocks.channels[1].lines),
    );

    assert!(lines.iter().all(|lines| is_heard(&lines[..253])));
    assert_ne!(lines[0], lines[1]);
}

#[test]
fn a_channel_ends_where_its_lines_begin_to_be_made() {
    let span = [YES, (0, 2), (0, 3), (0, 3), YES, NO, NO];
    let as_loud = [
        (31, 5),
        (0, 2),
        (4, 4),
        (0, 2),
        (4, 4),
        (0, 2),
        (4, 4),
        (0, 2),
    ];
    let told = [&[NO][..], &span, &as_loud, &loudest(49), &[NO]].concat();

    read(&single(), (plan(0, 0), &[told]), |blocks| {
        let Channel { span, lines, .. } = &blocks.channels[1];
        assert_eq!(*span, 0..49);
        assert!(is_heard(&lines[..49]));
        assert_eq!(lines[49..73], lines[25..49]);
        assert_eq!(lines[85..], [0.0; 171]);
    });
}

#[test]
fn two_channels_have_lines_of_their_own_until_they_share_them_again() {
    const NO_BITS: [(u32, u32); 5] = [YES, (0, 6), (0, 7), (0, 7), (0, 7)];
    let stereo = Frame {
        layout: STEREO,
        blocks: 6,
        ..Frame::default()
    };
    let shapes = [(0, 2), (3, 2), NO];
    let shared = [YES, YES, YES, YES, NO, (0, 4), (0, 4), NO, NO];
    let as_loud = [&[YES, (0, 2)][..], &[(0, 8); 3]].concat();
    let shared_lines = &loudest(36)[..13];
    let first = [
        &shapes[..],
        &shared,
        &as_loud,
        &as_loud,
        &[NO, (1, 2), (1, 2), (1, 2)],
        shared_lines,
        &loudest(37),
        &loudest(37),
        &[NO],
        &NO_BITS,
        &[NO; 3],
    ];
    let own = [&[NO, (1, 2), (1, 2), (0, 6), (0, 6)][..], &[]].concat();
    let next = [
        &shapes[..],
        &[YES, NO],
        &own,
        &loudest(73),
        &loudest(73),
        &[NO; 4],
    ];
    let mut are_alike = Vec::new();

    read(
        &stereo,
        (Vec::new(), &[first.concat(), next.concat(), first.concat()]),
        |blocks| {
            let [_, left, right, ..] = &blocks.channels;
            assert!(is_heard(&left.lines[..73]) && is_heard(&right.lines[..73]));
            are_alike.push(left.lines[37..73] == right.lines[37..73]);
        },
    );

    assert_eq!(are_alike, [true, false, true]);
}

#[test]
fn a_channel_wider_than_any_cannot_be_read() {
    let told = [plan(0, 0), vec![NO, NO, (61, 6)]].concat();
    let bytes = frame(&told, 64);
    let mut bits = Bits::at(&bytes, 0);
    let mut blocks = Blocks::default();
    let frame = &single();
    let plan = &blocks.begin(&mut bits, frame);

    let read = blocks.read(&mut bits, Place { frame, plan, at: 0 });

    assert_eq!(read, None);
}
