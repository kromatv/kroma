use super::*;

const TOLD: &str = "00c000c000006e00007a0bb802f0000003c02288a762dd486b58c18922d46953ed75";

fn told() -> Vec<u8> {
    let digits = TOLD.as_bytes().chunks(2);
    digits
        .map(|two| u8::from_str_radix(&String::from_utf8_lossy(two), 16).expect("a byte"))
        .collect()
}

fn stream(change: impl FnOnce(&mut Vec<u8>)) -> Option<Stream> {
    let mut config = [b"fLaC\x80\0\0\x22", &told()[..]].concat();
    change(&mut config);
    Stream::of(&config)
}

#[test]
fn a_stream_says_how_it_was_made() {
    let stream = stream(|_| {}).expect("a stream");

    assert_eq!(
        (stream.lasting(), stream.rate(), stream.depth()),
        (192, 48_000, 16)
    );
}

#[test]
fn the_box_of_an_mp4_track_says_the_same() {
    let stream = stream(|_| {}).expect("a stream");

    assert_eq!(
        stream.dfla(),
        [b"\0\0\0\0\x80\0\0\x22", &told()[..]].concat()
    );
    assert_eq!(Stream::of(&stream.dfla()), Some(stream));
}

#[test]
fn a_stream_whose_frames_are_not_all_as_long_is_refused() {
    assert_eq!(stream(|config| config[9] = 0x10), None);
    assert_eq!(stream(|config| config[8..12].fill(0)), None);
}

#[test]
fn what_is_not_the_configuration_of_flac_is_refused() {
    assert_eq!(stream(|config| config[0] = b'F'), None);
    assert_eq!(stream(|config| config[4] = 0x84), None);
    assert_eq!(stream(|config| config.truncate(41)), None);
    assert_eq!(Stream::of(&[]), None);
}
