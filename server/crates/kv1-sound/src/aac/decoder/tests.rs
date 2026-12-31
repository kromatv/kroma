use super::*;
use crate::bits::testing::written;

/// Half a second of tones and of bursts of noise in stereo: long blocks and short ones,
/// middle and sides, bands told by those of the left, noise shaped in time.
const EVERY: &[u8] = include_bytes!("every.packets");
/// Each thirteenth of the samples ffmpeg makes of it, in 16 bits.
const BY_FFMPEG: &[u8] = include_bytes!("every.sound");
const APART: usize = 13;

const ONE: [u8; 2] = [0x11, 0x88];
const TWO: [u8; 2] = [0x11, 0x90];

type Fields = Vec<(u32, u32)>;

fn blocks() -> Vec<&'static [u8]> {
    let mut blocks = Vec::new();
    let mut rest = EVERY;
    while let Some((length, more)) = rest.split_first_chunk::<2>() {
        let (block, more) = more.split_at(u16::from_be_bytes(*length).into());
        blocks.push(block);
        rest = more;
    }
    blocks.split_off(1)
}

fn decoder(config: [u8; 2]) -> Decoder<2> {
    Decoder::new(&Stream::of(&config).expect("a stream"))
}

fn heard(decoder: &mut Decoder<2>, frame: &[u8]) -> Vec<[f32; 2]> {
    let mut sound = Vec::new();
    decoder.read(frame, &mut sound);
    sound.as_chunks().0.to_vec()
}

fn power(sound: &[[f32; 2]]) -> f32 {
    sound.iter().map(|[left, _]| left * left).sum()
}

// A channel of noise so loud in its first two bands, and of nothing above.
fn hisses(loud: u32) -> Fields {
    let shape = [(0, 1), (0, 2), (0, 1), (2, 6), (0, 1)];
    let bands = [(13, 4), (2, 5), (256 + loud, 9), (0, 1), (0, 3)];
    [&[(0, 3), (0, 4), (90, 8)], &shape[..], &bands].concat()
}

fn frame(elements: &[Fields]) -> Vec<u8> {
    written(&[elements.concat(), vec![(7, 3)]].concat())
}

#[test]
fn every_way_to_tell_a_sound_is_heard_as_ffmpeg_plays_it() {
    let mut decoder = decoder(TWO);

    let sound: Vec<[f32; 2]> = blocks()
        .into_iter()
        .flat_map(|block| heard(&mut decoder, block))
        .collect();

    let (expected, _) = BY_FFMPEG.as_chunks::<4>();
    assert_eq!(sound.len().div_ceil(APART), expected.len());
    for (nth, (heard, [a, b, c, d])) in sound.iter().step_by(APART).zip(expected).enumerate() {
        let expected = [i16::from_le_bytes([*a, *b]), i16::from_le_bytes([*c, *d])];
        let is_near = heard
            .iter()
            .zip(expected)
            .all(|(one, by)| (one - f32::from(by)).abs() < 1.2);
        assert!(
            is_near,
            "sample {}: {heard:?}, not {expected:?}",
            nth * APART
        );
    }
}

#[test]
fn noise_is_as_loud_as_it_is_told_and_never_the_same() {
    let mut decoder = decoder(ONE);
    let powers = [40, 44].map(|loud| {
        let frames = [(); 2].map(|()| heard(&mut decoder, &frame(&[hisses(loud)])));
        assert!(frames[0] != frames[1]);
        let steady = (0..20).map(|_| power(&heard(&mut decoder, &frame(&[hisses(loud)]))));
        steady.sum::<f32>()
    });

    let louder = powers[1] / powers[0];
    assert!((3.0..5.0).contains(&louder), "{louder}");
    let one_line = 2.0 * (40.0f32 / 2.0).exp2() / 1024.0 / 2.0 * 20.0 / 2.0;
    assert!(
        (powers[0] / one_line - 1.0).abs() < 0.3,
        "{} {one_line}",
        powers[0]
    );
}

#[test]
fn how_high_noise_is_shaped_goes_by_the_rate() {
    const AT_44_100: [u8; 2] = [0x12, 0x08];
    let hiss = |filters: Fields| {
        let shape = [(0, 1), (0, 2), (0, 1), (42, 6), (0, 1)];
        let bands = [
            (0, 4),
            (31, 5),
            (9, 5),
            (13, 4),
            (2, 5),
            (256 + 40, 9),
            (0, 1),
        ];
        let begins = [(0, 3), (0, 4), (90, 8)];
        vec![[&begins[..], &shape, &bands, &filters, &[(0, 1)]].concat()]
    };
    let plain = frame(&hiss(vec![(0, 1), (0, 1)]));
    let shaped = [
        (0, 1),
        (1, 1),
        (1, 2),
        (0, 1),
        (49, 6),
        (1, 5),
        (0, 1),
        (0, 1),
        (1, 3),
    ];
    let shaped = frame(&hiss(shaped.to_vec()));

    let is_shaped = |config| {
        let [plain, shaped] = [&plain, &shaped].map(|frame| heard(&mut decoder(config), frame));
        assert!(power(&plain) > 0.0 && power(&shaped) > 0.0);
        plain != shaped
    };

    assert_eq!([ONE, AT_44_100].map(is_shaped), [false, true]);
}

#[test]
fn what_is_no_sound_is_passed() {
    let fill = vec![
        (6, 3),
        (15, 4),
        (2, 8),
        (0x5A5A, 16),
        (0x5A5A5A, 24),
        (0x5A5A5A, 24),
        (0x5A5A5A, 24),
        (0x5A5A5A, 24),
        (0x5A, 8),
        (0x5A, 8),
    ];
    let short_fill = vec![(6, 3), (2, 4), (0xFFFF, 16)];
    let data = vec![(4, 3), (0, 4), (0, 1), (2, 8), (0xFFFF, 16)];
    let plain = heard(&mut decoder(ONE), &frame(&[hisses(40)]));

    let led = [fill, short_fill, data]
        .map(|other| heard(&mut decoder(ONE), &frame(&[other, hisses(40)])));

    assert!(power(&plain) > 0.0);
    assert!(led.iter().all(|led| *led == plain));
}

#[test]
fn data_that_is_aligned_and_a_list_of_channels_are_passed() {
    let data = vec![(4, 3), (0, 4), (1, 1), (255, 8), (1, 8)];
    let bytes = vec![(0xA5, 8); 256];
    let begins = [
        (5, 3),
        (0, 4),
        (1, 2),
        (3, 4),
        (1, 4),
        (0, 4),
        (0, 4),
        (0, 2),
    ];
    let others = [(1, 3), (1, 4), (0, 3)];
    let listed = [(0, 1), (0, 4), (0, 4), (0, 5), (0, 5), (1, 8), (0xFF, 8)];
    let listed = [&begins[..], &others, &listed].concat();
    let plain = heard(&mut decoder(ONE), &frame(&[hisses(40)]));

    let after_data = heard(&mut decoder(ONE), &frame(&[data, bytes, hisses(40)]));
    let after_list = heard(&mut decoder(ONE), &frame(&[listed, hisses(40)]));

    assert!(after_data == plain);
    assert!(after_list == plain);
}

#[test]
fn a_damaged_frame_is_silent_and_nothing_is_heard_over_the_next() {
    let blocks = blocks();
    let mut whole = decoder(TWO);
    let mut damaged = decoder(TWO);
    heard(&mut damaged, blocks[0]);

    let silent = heard(&mut damaged, &blocks[1][..blocks[1].len() / 2]);

    assert!(silent == [[0.0; 2]; LINES]);
    assert!(heard(&mut damaged, blocks[2]) == heard(&mut whole, blocks[2]));
}

#[test]
fn a_channel_the_frame_has_nothing_of_is_heard_out() {
    let mut decoder = decoder(ONE);
    heard(&mut decoder, &frame(&[hisses(40)]));

    let left = heard(&mut decoder, &frame(&[]));
    let nothing = heard(&mut decoder, &frame(&[]));

    assert!(power(&left[..512]) > 100.0 * power(&left[1000..]));
    assert!(nothing == [[0.0; 2]; LINES]);
}

#[test]
fn a_frame_with_more_channels_than_the_track_or_that_never_ends_is_damaged() {
    let twice = frame(&[hisses(40), hisses(40)]);
    let coupled = frame(&[hisses(40), vec![(2, 3)]]);
    let endless = written(&hisses(40));

    for frame in [&twice[..], &coupled, &endless, &[]] {
        assert!(heard(&mut decoder(ONE), frame) == [[0.0; 2]; LINES]);
    }
}

#[test]
fn a_frame_of_one_channel_in_a_track_of_two_is_heard_on_both_sides() {
    let one = frame(&[hisses(40)]);

    let heard = heard(&mut decoder(TWO), &one);

    assert!(power(&heard) > 0.0);
    assert!(heard.iter().all(|[left, right]| left == right));
}
