use super::*;

const SAMPLE: [u8; 5] = [31 << 3 | 1, 0, 0, 0, 0];

fn head(channels: u8, family: u8, table: &[u8]) -> Vec<u8> {
    let head = [
        &b"OpusHead"[..],
        &[1, channels, 0x38, 1, 0x44, 0xAC, 0, 0, 0, 0xFA, family],
    ]
    .concat();
    [&head, table].concat()
}

#[test]
fn a_track_of_two_channels_is_one_stream() {
    let stream = Stream::of(&head(2, 0, &[]), &SAMPLE).expect("a stream");

    assert_eq!(stream.lasting(), 1920);
    assert_eq!(
        stream.streams(),
        &Streams {
            count: 1,
            pairs: 1,
            places: vec![0, 1]
        }
    );
    assert_eq!(stream.dops(), [0, 2, 1, 0x38, 0, 0, 0xAC, 0x44, 0xFA, 0, 0]);
    assert!((stream.louder() - 0.501).abs() < 0.001);
}

#[test]
fn a_box_of_an_mp4_says_the_same() {
    let told = [4, 2, 0, 1, 4, 5, 2, 3];
    let stream = Stream::of(&head(6, 1, &told), &[31 << 3, 0]).expect("a stream");

    let boxed = Stream::of(&stream.dops(), &[31 << 3, 0]);

    assert_eq!(boxed, Some(stream));
}

#[test]
fn a_table_that_names_a_stream_that_is_not_there_is_none() {
    let of = |channels, told: &[u8]| Stream::of(&head(channels, 1, told), &[31 << 3, 0]).is_some();

    assert!(of(2, &[1, 1, 0, 1]));
    assert!(of(2, &[1, 1, 0, SILENT]));
    assert!(!of(2, &[1, 1, 0, 2]));
    assert!(!of(2, &[1, 2, 0, 1]));
    assert!(!of(2, &[0, 0, SILENT, SILENT]));
    assert!(!of(2, &[1, 1, 0]));
}

#[test]
fn channels_that_no_speaker_has_a_place_for_are_none() {
    let of = |channels, family| {
        Stream::of(
            &head(channels, family, &[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            &SAMPLE,
        )
    };

    assert!(of(8, 1).is_some());
    assert_eq!(
        [of(0, 0), of(3, 0), of(9, 1), of(2, 255)],
        [None, None, None, None]
    );
}

#[test]
fn a_head_of_a_later_kind_is_none() {
    let mut told = head(1, 0, &[]);
    told[8] = 16;

    assert_eq!(Stream::of(&told, &SAMPLE), None);
    assert_eq!(Stream::of(&told[..12], &SAMPLE), None);
}
