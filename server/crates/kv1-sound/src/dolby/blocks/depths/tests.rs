use super::super::super::frame::Frame;
use super::super::super::plan::Plan;
use super::super::super::testing::frame;
use super::*;

const TWO_CHANNELS: u32 = 2;

fn stereo(is_enhanced: bool) -> Frame {
    Frame {
        is_enhanced,
        layout: TWO_CHANNELS,
        ..Frame::default()
    }
}

// How many bits `read` takes of `fields` in block `at` of `frame`.
fn taken(
    fields: &[(u32, u32)],
    (frame, at): (&Frame, usize),
    read: impl FnOnce(&mut Blocks, &mut Bits<'_>, Place<'_>),
) -> usize {
    let bytes = super::super::super::testing::frame(fields, 32);
    let mut bits = Bits::at(&bytes, 0);
    let mut blocks = Blocks::default();
    let place = Place {
        frame,
        plan: &Plan::PLAIN,
        at,
    };
    read(&mut blocks, &mut bits, place);
    bits.passed()
}

#[test]
fn each_channel_says_whether_it_changes_and_then_how() {
    const NEW: (u32, u32) = (1, 2);
    const NONE: (u32, u32) = (2, 2);
    const AS_BEFORE: (u32, u32) = (0, 2);
    const ONE_CHANGE: [(u32, u32); 2] = [(0, 3), (0xABC, 12)];
    let taken = |fields: &[(u32, u32)]| taken(fields, (&stereo(false), 0), Blocks::read_changes);

    assert_eq!(taken(&[(0, 1)]), 1);
    assert_eq!(taken(&[(1, 1), AS_BEFORE, NONE]), 5);
    let told = [&[(1, 1), NEW, NEW][..], &ONE_CHANGE, &ONE_CHANGE].concat();
    assert_eq!(taken(&told), 5 + 2 * 15);
}

#[test]
fn an_enhanced_frame_may_leave_its_gains_to_the_usual_one() {
    let (plain, enhanced) = (stereo(false), stereo(true));
    let own = Frame {
        is_convertible: true,
        ..stereo(true)
    };
    let taken =
        |frame: &Frame, fields: &[(u32, u32)]| taken(fields, (frame, 0), Blocks::read_gains);

    assert_eq!(taken(&plain, &[(1, 1)]), 0);
    assert_eq!(taken(&enhanced, &[(0, 1)]), 1);
    assert_eq!(taken(&enhanced, &[(1, 1), (5, 3), (6, 3)]), 7);
    assert_eq!(taken(&own, &[(0, 1), (1, 1), (9, 10)]), 12);
}

#[test]
fn channels_may_have_one_offset_or_each_its_own() {
    let bytes = frame(&[(1, 1), (20, 6), (3, 4), (2, 3), (4, 4), (5, 3)], 32);
    let mut bits = Bits::at(&bytes, 0);
    let frame = stereo(false);
    let place = Place {
        frame: &frame,
        plan: &Plan::PLAIN,
        at: 0,
    };

    Blocks::default().read_offsets(&mut bits, place);

    assert_eq!(bits.passed(), 21);
}

#[test]
fn an_enhanced_frame_tells_its_offsets_at_once_and_no_gain_with_them() {
    let taken = |fields: &[(u32, u32)], at| {
        let frame = stereo(true);
        taken(fields, (&frame, at), Blocks::read_offsets)
    };

    assert_eq!(taken(&[(20, 6), (3, 4), (4, 4)], 0), 14);
    assert_eq!(taken(&[(1, 1), (20, 6), (3, 4), (4, 4)], 1), 15);
    assert_eq!(taken(&[(0, 1), (63, 6)], 1), 1);
}
