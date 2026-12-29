use super::*;

const SPEECH: u8 = 1 << 3;
const PAIR: u8 = 4;

fn sizes(bytes: &[u8], says_end: bool) -> Option<(Vec<usize>, usize)> {
    let (packet, rest) = Packet::read(bytes, says_end)?;
    Some((
        packet.frames.iter().map(|frame| frame.len()).collect(),
        rest.len(),
    ))
}

#[test]
fn a_packet_says_what_made_it_and_how_long_its_frames_last() {
    const KINDS: [(u8, Mode, usize, u32); 9] = [
        (0, Mode::Speech, 0, 480),
        (7, Mode::Speech, 1, 2880),
        (10, Mode::Speech, 2, 1920),
        (12, Mode::Both, 3, 480),
        (15, Mode::Both, 4, 960),
        (16, Mode::Music, 0, 120),
        (22, Mode::Music, 2, 480),
        (25, Mode::Music, 3, 240),
        (31, Mode::Music, 4, 960),
    ];
    for (kind, mode, height, each) in KINDS {
        let bytes = [kind << 3 | PAIR, 1, 2, 3];

        let (packet, rest) = Packet::read(&bytes, false).expect("a packet");

        assert_eq!(
            (packet.mode, packet.height, packet.each),
            (mode, height, each)
        );
        assert_eq!((packet.channels, packet.lasting()), (2, each));
        assert_eq!((packet.frames, rest), (vec![&bytes[1..]], &[][..]));
    }
}

#[test]
fn music_beside_speech_begins_above_it() {
    let bands = |kind: u8| Packet::of(kind << 3, vec![]).bands();

    assert_eq!(
        [bands(12), bands(14), bands(16), bands(20), bands(24)],
        [17..19, 17..21, 0..13, 0..17, 0..19]
    );
}

#[test]
fn frames_are_as_long_as_each_other_or_say_how_long() {
    assert_eq!(
        sizes(&[SPEECH | 1, 1, 2, 3, 4], false),
        Some((vec![2, 2], 0))
    );
    assert_eq!(sizes(&[SPEECH | 1, 1, 2, 3], false), None);
    assert_eq!(
        sizes(&[SPEECH | 2, 1, 2, 3, 4], false),
        Some((vec![1, 2], 0))
    );
    assert_eq!(sizes(&[SPEECH | 2, 9, 2, 3, 4], false), None);
    assert_eq!(
        sizes(&[SPEECH | 3, 3, 1, 2, 3], false),
        Some((vec![1, 1, 1], 0))
    );
    assert_eq!(
        sizes(&[SPEECH | 3, 0x83, 0, 2, 7, 7, 9], false),
        Some((vec![0, 2, 1], 0))
    );
}

#[test]
fn a_long_frame_says_its_length_in_two_bytes() {
    let mut bytes = vec![SPEECH | 2, 253, 1];
    bytes.resize(3 + 257 + 5, 0);

    assert_eq!(sizes(&bytes, false), Some((vec![257, 5], 0)));
}

#[test]
fn a_packet_that_others_follow_says_where_it_ends() {
    assert_eq!(sizes(&[SPEECH, 2, 1, 2, 3, 4, 5], true), Some((vec![2], 3)));
    assert_eq!(
        sizes(&[SPEECH | 1, 2, 1, 2, 3, 4, 5], true),
        Some((vec![2, 2], 1))
    );
    assert_eq!(
        sizes(&[SPEECH | 2, 1, 2, 3, 4, 5, 6], true),
        Some((vec![1, 2], 1))
    );
    assert_eq!(sizes(&[SPEECH, 2, 1], true), None);
}

#[test]
fn what_fills_a_packet_is_left_out() {
    assert_eq!(
        sizes(&[SPEECH | 3, 0x41, 2, 8, 0, 0], false),
        Some((vec![1], 0))
    );
    let mut long = vec![SPEECH | 3, 0x41, 255, 1, 8, 8];
    long.resize(6 + 255, 0);
    assert_eq!(sizes(&long, false), Some((vec![2], 0)));
    assert_eq!(sizes(&[SPEECH | 3, 0x41, 9, 8, 0], false), None);
}

#[test]
fn no_packet_is_empty_or_lasts_more_than_120_ms() {
    assert_eq!(sizes(&[], false), None);
    assert_eq!(sizes(&[SPEECH | 3], false), None);
    assert_eq!(sizes(&[SPEECH | 3, 0], false), None);
    assert_eq!(sizes(&[SPEECH | 3, 6], false), Some((vec![0; 6], 0)));
    assert_eq!(sizes(&[SPEECH | 3, 7], false), None);
    assert_eq!(sizes(&[16 << 3 | 3, 48], false), Some((vec![0; 48], 0)));
    assert_eq!(sizes(&[16 << 3 | 3, 49], false), None);
}
