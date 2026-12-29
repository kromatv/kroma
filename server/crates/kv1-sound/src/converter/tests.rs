use super::*;

const TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const SIZE: usize = 896;
const LASTING: u64 = 1536;

fn track() -> (Stream, Vec<&'static [u8]>) {
    let stream = crate::dolby::Stream::of(TONES).expect("a stream");
    (Stream::Dolby(stream), TONES.chunks(SIZE).collect())
}

fn converted(mut converter: Converter, blocks: &[&[u8]]) -> Frames {
    let mut frames = converter.convert(blocks.iter().copied());
    let end = converter.finish();
    frames.sizes.extend(end.sizes);
    frames.bytes.extend(end.bytes);
    frames
}

#[test]
fn a_track_is_made_into_frames_that_last_as_long_as_it_does() {
    let (stream, blocks) = track();

    let frames = converted(Converter::new(&stream, (0, 0)), &blocks);

    let made = frames.sizes.len() as u64 * u64::from(STEP);
    let told = blocks.len() as u64 * LASTING;
    assert_eq!(frames.from, 0);
    assert!((told..told + 2 * u64::from(STEP)).contains(&made), "{made}");
    assert_eq!(
        frames.sizes.iter().sum::<u32>() as usize,
        frames.bytes.len()
    );
}

#[test]
fn a_track_that_begins_late_keeps_its_time() {
    let (stream, blocks) = track();

    let frames = converted(Converter::new(&stream, (700, 700)), &blocks);

    assert_eq!(frames.from, 700);
}

#[test]
fn a_converter_that_begins_midway_cuts_its_frames_at_the_same_places() {
    const BLOCK: u64 = 2;
    let (stream, blocks) = track();

    let mut converter = Converter::new(&stream, (0, BLOCK * LASTING));
    let frames = converter.convert(blocks[BLOCK as usize..].iter().copied());

    assert_eq!(frames.from, (BLOCK * LASTING).next_multiple_of(STEP.into()));
    assert!(!frames.sizes.is_empty());
}

#[test]
fn a_block_too_short_for_a_frame_waits_for_the_next() {
    let (stream, blocks) = track();
    let mut converter = Converter::new(&stream, (0, 0));

    let frames = converter.convert(blocks.iter().copied().take(1));

    assert!(frames.sizes.is_empty());
    assert_eq!(converter.due(), LASTING);
}

#[test]
fn sound_that_is_held_down_is_made_into_other_frames() {
    let (stream, blocks) = track();
    let levels = Levels {
        threshold: 0.01,
        ratio: 20.0,
        attack: 5.0,
        release: 50.0,
        knee: 2.0,
        gain: 1.0,
    };
    let plain = || Converter::new(&stream, (0, 0));

    let held = converted(plain().levelled(48_000, &levels), &blocks);

    assert_ne!(held.bytes, converted(plain(), &blocks).bytes);
}

#[test]
fn only_the_two_rates_every_player_reads_are_taken() {
    assert!([44_100, 48_000].into_iter().all(Converter::takes));
    assert!(![22_050, 32_000, 96_000].into_iter().any(Converter::takes));
    assert_eq!(Converter::config(48_000), [0x11, 0x90]);
    assert_eq!(Converter::config(44_100), [0x12, 0x10]);
}
