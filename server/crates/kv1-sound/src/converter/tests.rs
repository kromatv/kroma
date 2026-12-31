use super::*;
use crate::form::Form;
use crate::leveller::Levels;

const TONES: &[u8] = include_bytes!("../dolby/decoder/six-tones.ac3");
const SIZE: usize = 896;
const LASTING: u64 = 1536;
const STEREO: Form = Form::Stereo;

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

    let frames = converted(Converter::new(&stream, STEREO, (0, 0)), &blocks);

    let made = frames.sizes.len() as u64 * u64::from(STEREO.step());
    let told = blocks.len() as u64 * LASTING;
    assert_eq!(frames.from, 0);
    assert!(
        (told..told + 2 * u64::from(STEREO.step())).contains(&made),
        "{made}"
    );
    assert_eq!(
        frames.sizes.iter().sum::<u32>() as usize,
        frames.bytes.len()
    );
}

#[test]
fn a_track_that_begins_late_keeps_its_time() {
    let (stream, blocks) = track();

    let frames = converted(Converter::new(&stream, STEREO, (700, 700)), &blocks);

    assert_eq!(frames.from, 700);
}

#[test]
fn a_converter_that_begins_midway_cuts_its_frames_at_the_same_places() {
    const BLOCK: u64 = 2;
    let (stream, blocks) = track();

    let mut converter = Converter::new(&stream, STEREO, (0, BLOCK * LASTING));
    let frames = converter.convert(blocks[BLOCK as usize..].iter().copied());

    assert_eq!(
        frames.from,
        (BLOCK * LASTING).next_multiple_of(STEREO.step().into())
    );
    assert!(!frames.sizes.is_empty());
}

#[test]
fn a_block_too_short_for_a_frame_waits_for_the_next() {
    let (stream, blocks) = track();
    let mut converter = Converter::new(&stream, STEREO, (0, 0));

    let frames = converter.convert(blocks.iter().copied().take(1));

    assert!(frames.sizes.is_empty());
    assert_eq!(converter.due(), LASTING);
}

#[test]
fn sound_that_is_held_down_is_made_into_other_frames() {
    let (stream, blocks) = track();
    let levels = Levels {
        before: 1.0,
        threshold: 0.01,
        ratio: 20.0,
        attack: 5.0,
        release: 50.0,
        knee: 2.0,
        gain: 1.0,
    };

    for form in [Form::Stereo, Form::Cinema] {
        let plain = Making::from(form);
        let held = Making {
            levels: Some(levels),
            ..plain
        };

        let [plain, held] = [plain, held].map(|making| {
            let converter = Converter::new(&stream, making, (0, 0));
            converted(converter, &blocks)
        });

        assert_eq!(held.sizes.len(), plain.sizes.len());
        assert!(held.bytes != plain.bytes, "{form:?}");
    }
}

#[test]
fn a_silent_frame_is_much_shorter_than_one_with_sound() {
    let (stream, blocks) = track();
    let heard = converted(Converter::new(&stream, STEREO, (0, 0)), &blocks);

    let silent = Making::from(STEREO).silence(stream.rate());

    let longest = heard.sizes.iter().max().copied().unwrap_or(0) as usize;
    assert!(
        (1..longest / 4).contains(&silent.len()),
        "{} of {longest}",
        silent.len()
    );
}
