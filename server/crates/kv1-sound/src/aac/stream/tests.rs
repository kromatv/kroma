use super::*;
use crate::bits::testing::written;

const fn config([kind, rate, channels, flags]: [u16; 4]) -> [u8; 2] {
    (kind << 11 | rate << 7 | channels << 3 | flags).to_be_bytes()
}

#[test]
fn the_configuration_says_the_rate_and_the_channels() {
    let told = [3, 4].map(|rate| Stream::of(&config([2, rate, 6, 0])).expect("a stream"));

    let rates = told.each_ref().map(Stream::rate);
    assert_eq!(rates, [48_000, 44_100]);
    assert_eq!(told.map(|stream| stream.elements().len()), [4, 4]);
}

#[test]
fn what_is_not_low_complexity_in_whole_frames_is_not_read() {
    const SHORTER: u16 = 0b100;
    let others = [[5, 3, 2, 0], [2, 6, 2, 0], [2, 3, 2, SHORTER], [2, 3, 8, 0]];

    let read = others.map(|other| Stream::of(&config(other)));

    assert_eq!(read, [None, None, None, None]);
    assert_eq!(Stream::of(&[]), None);
}

#[test]
fn two_channels_told_to_be_in_the_same_place_are_not_read() {
    const HEAD: [(u32, u32); 7] = [(2, 5), (3, 4), (0, 4), (0, 3), (0, 4), (1, 2), (3, 4)];
    const NONE_MIXED_DOWN: (u32, u32) = (0, 3);
    let told = |front: &[(u32, u32)]| {
        let counts = [(front.len() as u32, 4), (0, 4 + 4 + 2 + 3 + 4)];
        let each = front.iter().flat_map(|(kind, nth)| [(*kind, 1), (*nth, 4)]);
        let all = HEAD.into_iter().chain(counts).chain([NONE_MIXED_DOWN]);
        Stream::of(&written(&all.chain(each).collect::<Vec<_>>()))
    };

    assert!(told(&[(0, 0), (1, 0), (1, 1)]).is_some());
    assert!(told(&[(0, 0), (0, 1)]).is_none());
}

#[test]
fn a_track_is_read_where_all_of_its_first_samples_are() {
    const EMPTY: &[u8] = &[0xE0];
    const COUPLED: &[u8] = &[0x40, 0, 0, 0xE0];
    let stream = Stream::of(&config([2, 3, 2, 0])).expect("a stream");

    let read = [&[EMPTY, EMPTY][..], &[EMPTY, COUPLED]].map(|few| stream.reads(few.iter()));

    assert_eq!(read, [true, false]);
}
