use super::*;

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
