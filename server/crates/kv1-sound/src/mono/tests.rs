use super::*;
use crate::dolby;
use crate::form::Form;

const SIX_TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const BLOCK: usize = 896;
const LASTING: usize = 1_536;
const RATE: u32 = 48_000;

fn stream() -> Stream {
    Stream::Dolby(dolby::Stream::of(&SIX_TONES[..BLOCK]).expect("AC-3"))
}

#[test]
fn one_speaker_plays_what_two_do_together() {
    let mut mono = Mono::new(&stream(), RATE);
    let mut reader = stream().reader(Form::Stereo);
    let (mut played, mut given) = (Vec::new(), Vec::new());

    for block in SIX_TONES.chunks(BLOCK) {
        reader.read(block, &mut played);
        given.extend_from_slice(mono.hear(block, 0));
    }
    given.extend_from_slice(mono.finish());

    let (played, _) = played.as_chunks::<2>();
    assert_eq!(given.len(), played.len());
    assert!(given.iter().any(|sample| sample.abs() > 0.1));
    for (given, [left, right]) in given.iter().zip(played) {
        let together = (left + right) * std::f32::consts::FRAC_1_SQRT_2 / LOUDEST;
        assert!((given - together).abs() < 1e-5, "{given} {together}");
    }
}

#[test]
fn the_early_samples_of_a_block_are_left_out() {
    let (mut whole, mut late) = (Mono::new(&stream(), RATE), Mono::new(&stream(), RATE));
    let all = |mono: &mut Mono, early| {
        let mut given = mono.hear(&SIX_TONES[..BLOCK], early).to_vec();
        given.extend_from_slice(mono.finish());
        given
    };

    let whole = all(&mut whole, 0);

    assert_eq!(whole.len(), LASTING);
    assert_eq!(all(&mut late, 500), whole[500..]);
    assert!(all(&mut Mono::new(&stream(), RATE), LASTING + 1).is_empty());
}

#[test]
fn a_pause_is_as_long_as_it_says_and_silent() {
    let mut mono = Mono::new(&stream(), RATE / 3);

    let mut given = mono.pause(4_800).to_vec();
    given.extend_from_slice(mono.finish());

    assert_eq!(given, vec![0.0; 1_600]);
}
