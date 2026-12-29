use super::super::testing::{dependent, enhanced, frame, plain};
use super::*;

const NO_MIXING: (u32, u32) = (0, 1);
const NO_SERVICE: (u32, u32) = (0, 1);

fn read(bytes: &[u8]) -> Frame {
    Frame::read(bytes).expect("a frame")
}

#[test]
fn a_plain_frame_says_its_size_and_its_channels() {
    let frame = read(&plain());

    assert_eq!((frame.size, frame.blocks), (1792, 6));
    assert_eq!((frame.layout, frame.has_bass), (7, true));
    assert!(!frame.is_enhanced);
}

#[test]
fn the_size_of_a_plain_frame_follows_its_rate() {
    assert_eq!(plain::size(0, 30), Some(1792));
    assert_eq!(plain::size(1, 30), Some(1950));
    assert_eq!(plain::size(1, 31), Some(1952));
    assert_eq!(plain::size(2, 30), Some(2688));
    assert_eq!(plain::size(3, 30), None);
    assert_eq!(plain::size(0, 63), None);
}

#[test]
fn an_enhanced_frame_says_its_size_itself() {
    let frame = read(&enhanced(768, &[]));

    assert_eq!((frame.size, frame.blocks), (768, 6));
    assert_eq!((frame.layout, frame.has_bass, frame.version), (7, true, 16));
    assert!(frame.is_enhanced && !frame.is_dependent);
}

#[test]
fn a_frame_that_goes_with_the_one_before_says_where_its_channels_are() {
    let frame = read(&dependent(256, 0b10));

    assert!(frame.is_dependent);
    assert_eq!(frame.places, 0b10);
}

#[test]
fn objects_packed_in_the_sound_are_counted() {
    let packed = [
        NO_MIXING,
        NO_SERVICE,
        (1, 1),
        (1, 6),
        (0, 7),
        (1, 1),
        (16, 8),
    ];

    assert_eq!(read(&enhanced(768, &packed)).objects, Some(16));
    assert_eq!(read(&enhanced(768, &[])).objects, None);
}

#[test]
fn what_is_said_of_mixing_and_of_services_is_passed_over() {
    let levels = [(0, 2), (0, 6), (0, 6), (1, 1), (9, 5)];
    let mixing = [(1, 1), (1, 6), (1, 1), (5, 6), (2, 2), (0, 12), (0, 1)];
    let services = [(1, 1), (5, 3), (0, 2), (0, 2), (1, 1), (0, 8), (0, 1)];
    let packed = [(1, 1), (1, 6), (0, 7), (1, 1), (12, 8)];
    let told = [&[(1, 1)][..], &levels, &mixing, &services, &packed].concat();

    let frame = read(&enhanced(768, &told));

    assert_eq!((frame.service, frame.objects), (5, Some(12)));
}

// A frame of one channel and as many blocks as `blocks` stands for, with `mixed`
// said of how it is mixed with another stream.
fn mono(blocks: u32, mixed: &[(u32, u32)]) -> Frame {
    let head = [
        (0x0B77, 16),
        (0, 5),
        (383, 11),
        (0, 2),
        (blocks, 2),
        (1, 3),
        (0, 1),
        (16, 5),
        (0, 6),
    ];
    let louder = [(1, 1), (0, 2)];
    let service = [(1, 1), (6, 3), (0, 2), (0, 1), (0, 1)];
    read(&frame(&[&head[..], &louder, mixed, &service].concat(), 768))
}

#[test]
fn whatever_is_said_of_another_stream_is_passed_over() {
    type Fields = &'static [(u32, u32)];
    const NO_PLACE: (u32, u32) = (0, 1);
    const HOW: [Fields; 4] = [
        &[(0, 2)],
        &[(1, 2), (31, 5)],
        &[(2, 2), (4095, 12)],
        &[(3, 2), (1, 5), (0xFF_FFFF, 24)],
    ];
    const IN_EACH_BLOCK: [(u32, Fields); 4] = [
        (0, &[(1, 1), (31, 5)]),
        (0, &[(0, 1)]),
        (1, &[(1, 1), (1, 1), (31, 5), (0, 1)]),
        (3, &[(0, 1)]),
    ];

    for how in HOW {
        for (blocks, in_each) in IN_EACH_BLOCK {
            let frame = mono(blocks, &[how, &[NO_PLACE], in_each].concat());

            assert_eq!(frame.service, 6, "{how:?} {blocks} {in_each:?}");
        }
    }
}

#[test]
fn bytes_that_are_no_frame_are_told_so() {
    const FROM_ANOTHER_TIME: u32 = 17;
    let unknown = frame(&[(0x0B77, 16), (0, 24), (FROM_ANOTHER_TIME, 5)], 64);

    assert_eq!(Frame::read(&unknown), None);
    assert_eq!(Frame::read(&[0; 64]), None);
    assert_eq!(Frame::read(&[0x0B, 0x77]), None);
}

#[test]
fn a_frame_made_of_a_plain_one_says_so_after_its_services() {
    // How often it is sampled and how many blocks it has, then what is told only of
    // the frames of as many.
    let half_as_often = ([(3, 2), (1, 2)], vec![(63, 6)], (1, 1, 6));
    let of_one_block = ([(1, 2), (0, 2)], vec![(0, 1), (1, 1), (63, 6)], (1, 0, 1));

    for (rate, origin, expected) in [half_as_often, of_one_block] {
        let head = [(0x0B77, 16), (2, 2), (0, 3), (383, 11), rate[0], rate[1]];
        let stereo = [(2, 3), (0, 1), (16, 5), (0, 6)];
        let services = [(1, 1), (1, 1), (5, 3), (0, 6), (0, 1)];
        let packed = [(1, 1), (1, 6), (0, 7), (1, 1), (12, 8)];

        let frame = read(&frame(
            &[&head[..], &stereo, &services, &origin, &packed].concat(),
            768,
        ));

        assert_eq!((frame.rate, frame.halved, frame.blocks), expected);
        assert_eq!((frame.service, frame.objects), (5, Some(12)));
        assert!(!frame.is_dependent && !frame.is_convertible);
    }
}

#[test]
fn a_plain_frame_of_the_later_version_says_more_finely_how_it_is_mixed() {
    const FINER: Mix = Mix {
        center: 1,
        around: 4,
    };
    let mix = |version| {
        let head = [(0x0B77, 16), (0, 18), (30, 6), (version, 5), (0, 3)];
        let stereo = [(2, 3), (3, 2), (0, 1), (0, 10)];
        let more = [(1, 1), (0, 8), (1, 3), (4, 3), (0, 1)];
        read(&frame(&[&head[..], &stereo, &more].concat(), 1792)).mix
    };

    assert_eq!(mix(6), FINER);
    assert_eq!(mix(8), Mix::USUAL);
}
