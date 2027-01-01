use super::*;
use crate::room::{LESS, MONO, STEREO};

const TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const SIZE: usize = 896;
const LOSSLESS: &[u8] = b"fLaC\x80\0\0\x22\x01\0\x01\0\0\0\0\0\0\0\x0B\xB8\x03\x70\0\0\0\0";
const OPUS: &[u8] = b"OpusHead\x01\x02\x38\x01\x44\xAC\0\0\0\xFA\0";

fn every() -> [Stream; 6] {
    let lossless = [LOSSLESS, &[0; 16]].concat();
    [
        aac::Stream::of(&[0x11, 0x90]).map(Stream::Aac),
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
        (1024, 48_000),
        (1536, 48_000),
        (512, 44_100),
        (256, 48_000),
        (1920, 48_000),
        (40, 48_000),
    ];
    assert_eq!(told, expected);
}

#[test]
fn a_track_with_high_notes_is_read_from_furthest_before_a_moment() {
    let with_high_notes = aac::Stream::of(&[0x13, 0x10]).map(Stream::Aac);

    let warm = every().map(|stream| stream.warm());

    assert_eq!(warm, [12_288; 6]);
    assert_eq!(with_high_notes.map(|stream| stream.warm()), Some(49_152));
}

#[test]
fn a_sample_that_says_nothing_is_silent_and_as_long_as_the_track_says() {
    let heard = every().map(|stream| {
        let mut sound = vec![1.0; 6];
        stream.reader(Form::Stereo).read(&[], &mut sound);
        let (before, silence) = sound.split_at(6);
        assert_eq!(before, [1.0; 6]);
        assert!(silence.iter().all(|sample| *sample == 0.0), "{stream:?}");
        silence.len() / 2
    });

    assert_eq!(heard, [1024, 0, 0, 256, 1920, 40]);
}

const SPEAKERS: usize = CINEMA;
/// Three tenths of a second of a tone in each channel of a room but the middle,
/// which hisses, and how loud each is.
const TONES_OF: [(usize, f32, f32); 5] = [
    (0, 330.0, 6554.0),
    (2, 440.0, 6554.0),
    (3, 660.0, 3277.0),
    (4, 880.0, 3277.0),
    (5, 55.0, 9000.0),
];
const IN_A_ROOM: [(&str, &[u8]); 6] = [
    ("AAC", include_bytes!("../../tests/sounds/aac.packets")),
    ("AC-3", include_bytes!("../../tests/sounds/ac-3.packets")),
    (
        "E-AC-3",
        include_bytes!("../../tests/sounds/e-ac-3.packets"),
    ),
    ("DTS", include_bytes!("../../tests/sounds/dts.packets")),
    ("FLAC", include_bytes!("../../tests/sounds/flac.packets")),
    ("Opus", include_bytes!("../../tests/sounds/opus.packets")),
];

// What a reader is told before any block comes first, and is often nothing.
fn blocks(mut rest: &[u8]) -> Vec<&[u8]> {
    let mut blocks = Vec::new();
    while let Some((length, more)) = rest.split_first_chunk::<2>() {
        let (block, more) = more.split_at(u16::from_be_bytes(*length).into());
        blocks.push(block);
        rest = more;
    }
    blocks
}

fn stream(name: &str, told: &[u8], first: &[u8]) -> Option<Stream> {
    match name {
        "AAC" => aac::Stream::of(told).map(Stream::Aac),
        "DTS" => dts::Stream::of(first).map(Stream::Dts),
        "FLAC" => flac::Stream::of(told).map(Stream::Flac),
        "Opus" => opus::Stream::of(told, first).map(Stream::Opus),
        _ => dolby::Stream::of(first).map(Stream::Dolby),
    }
}

// How loud a tone of `hertz` is on a speaker, in the middle of the sound.
fn tone(sound: &[f32], speaker: usize, hertz: f32) -> f32 {
    const FROM: usize = 4000;
    const LASTING: usize = 7200;
    let samples = sound.iter().skip(speaker).step_by(SPEAKERS);
    let turned = samples.skip(FROM).take(LASTING).enumerate();
    let (one, other) = turned.fold((0.0, 0.0), |(one, other), (at, sample)| {
        let turn = 2.0 * std::f32::consts::PI * hertz * at as f32 / 48_000.0;
        (one + sample * turn.sin(), other + sample * turn.cos())
    });
    f32::hypot(one, other) * 2.0 / LASTING as f32
}

#[test]
fn every_kind_of_sound_is_heard_on_the_speaker_it_was_made_for() {
    const ELSEWHERE: f32 = 600.0;

    for (name, file) in IN_A_ROOM {
        let blocks = blocks(file);
        let stream = stream(name, blocks[0], blocks[1]).expect(name);
        let mut reader = stream.reader(Form::Cinema);
        let mut sound = Vec::new();

        blocks[1..]
            .iter()
            .for_each(|block| reader.read(block, &mut sound));

        for (place, hertz, loud) in TONES_OF {
            for speaker in 0..SPEAKERS {
                let heard = tone(&sound, speaker, hertz);
                let is_there = (heard / loud - 1.0).abs() < 0.2;
                let is_right = is_there == (speaker == place) && (is_there || heard < ELSEWHERE);
                assert!(is_right, "{name}, {hertz} Hz on {speaker}: {heard}");
            }
        }
    }
}

#[test]
fn one_speaker_plays_what_two_do_together_of_every_kind_of_sound() {
    const TRUEHD: &[u8] = include_bytes!("../../tests/sounds/truehd.packets");
    let truehd = |first| truehd::Stream::of(first).map(Stream::TrueHd);

    for (name, file) in IN_A_ROOM.into_iter().chain([("TrueHD", TRUEHD)]) {
        let blocks = blocks(file);
        let stream = stream(name, blocks[0], blocks[1]).or_else(|| truehd(blocks[1]));
        let stream = stream.expect(name);
        let (mut one, mut two) = (stream.read_for::<MONO>(), stream.read_for::<STEREO>());
        let (mut alone, mut played) = (Vec::new(), Vec::new());

        for block in &blocks[1..] {
            one.read(block, &mut alone);
            two.read(block, &mut played);
        }

        let (played, _) = played.as_chunks::<2>();
        let together = played.iter().map(|[left, right]| (left + right) * LESS);
        let apart = alone
            .iter()
            .zip(together)
            .map(|(one, two)| (one - two).abs());
        let furthest = apart.fold(0.0, f32::max);
        assert_eq!(alone.len(), played.len(), "{name}");
        assert!(furthest < 1.5, "{name} {furthest}");
    }
}
