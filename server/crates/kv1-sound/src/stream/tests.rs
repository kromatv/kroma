use super::*;

const TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const SIZE: usize = 896;
const LOSSLESS: &[u8] = b"fLaC\x80\0\0\x22\x01\0\x01\0\0\0\0\0\0\0\x0B\xB8\x03\x70\0\0\0\0";
const OPUS: &[u8] = b"OpusHead\x01\x02\x38\x01\x44\xAC\0\0\0\xFA\0";

fn every() -> [Stream; 5] {
    let lossless = [LOSSLESS, &[0; 16]].concat();
    [
        dolby::Stream::of(&TONES[..SIZE]).map(Stream::Dolby),
        dts::Stream::of(&dts::testing::with(7, 8)).map(Stream::Dts),
        flac::Stream::of(&lossless).map(Stream::Flac),
        opus::Stream::of(OPUS, &[31 << 3 | 1, 0, 0, 0, 0]).map(Stream::Opus),
        truehd::Stream::of(&truehd::testing::opening()).map(Stream::TrueHd),
    ]
    .map(|stream| stream.expect("a stream"))
}

#[test]
fn a_track_says_how_long_and_at_what_rate_whatever_it_is_coded_as() {
    let told = every().map(|stream| (stream.lasting(), stream.rate()));

    let expected = [
        (1536, 48_000),
        (512, 44_100),
        (256, 48_000),
        (1920, 48_000),
        (40, 48_000),
    ];
    assert_eq!(told, expected);
}

#[test]
fn a_sample_that_says_nothing_is_silent_and_as_long_as_the_track_says() {
    let heard = every().map(|stream| {
        let mut sound = vec![1.0; 6];
        stream.reader().read(&[], &mut sound);
        let (before, silence) = sound.split_at(6);
        assert_eq!(before, [1.0; 6]);
        assert!(silence.iter().all(|sample| *sample == 0.0), "{stream:?}");
        silence.len() / 2
    });

    assert_eq!(heard, [0, 0, 256, 1920, 40]);
}
