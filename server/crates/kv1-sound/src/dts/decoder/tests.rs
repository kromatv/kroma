use super::*;

// Three frames of each of the ten layouts, made of random numbers: every way a
// band, its loudness and its samples are held is in there. The sound is the last
// 256 samples of each as another decoder plays them.
const EVERY_WAY: &[u8] = include_bytes!("every-way.dts");
const PLAYED: &[u8] = include_bytes!("every-way.pcm");
const LAST: usize = 512;

fn frames() -> Vec<(Frame, &'static [u8])> {
    let mut rest = EVERY_WAY;
    let mut frames = Vec::new();
    while let Some(frame) = Frame::read(rest) {
        let (bytes, after) = rest.split_at(frame.size);
        frames.push((frame, bytes));
        rest = after;
    }
    frames
}

fn decode(bytes: &[u8]) -> Vec<f32> {
    let mut sound = Vec::new();
    Decoder::<2>::new().read(bytes, &mut sound);
    sound
}

fn furthest(one: &[f32], other: &[f32]) -> f32 {
    assert_eq!(one.len(), other.len());
    let apart = one
        .iter()
        .zip(other)
        .map(|(one, other)| (one - other).abs());
    apart.fold(0.0, f32::max)
}

#[test]
fn every_layout_and_every_way_to_code_it_sounds_as_it_should() {
    let frames = frames();
    let played: Vec<f32> = PLAYED
        .as_chunks::<2>()
        .0
        .iter()
        .map(|sample| f32::from(i16::from_le_bytes([sample[0], sample[1]])))
        .collect();

    assert_eq!(frames.len(), 30);
    for (layout, (frames, played)) in frames.chunks(3).zip(played.chunks(LAST)).enumerate() {
        let bytes: Vec<u8> = frames
            .iter()
            .flat_map(|(_, bytes)| bytes.to_vec())
            .collect();

        let sound = decode(&bytes);

        let lasting: usize = frames.iter().map(|(frame, _)| frame.lasting()).sum();
        assert_eq!((frames[0].0.layout, sound.len()), (layout, 2 * lasting));
        assert!(
            furthest(&sound[sound.len() - LAST..], played) < 0.6,
            "layout {layout}"
        );
    }
}

#[test]
fn a_damaged_frame_is_silent_and_as_long_as_it_says() {
    for (frame, bytes) in frames() {
        let cut = &bytes[..frame.body / 8 + 12];

        let sound = decode(cut);

        assert_eq!(sound, vec![0.0; 2 * frame.lasting()]);
    }
}

#[test]
fn nothing_of_what_came_before_a_damaged_frame_is_heard_after_it() {
    let frames = frames();
    let (loud, next) = (frames[3].1, frames[4].1);
    let damaged = &loud[..40];
    let mut decoder = Decoder::<2>::new();
    let mut sound = Vec::new();

    for bytes in [loud, damaged, next] {
        sound.clear();
        decoder.read(bytes, &mut sound);
    }

    assert_eq!(sound, decode(next));
}

#[test]
fn a_frame_that_does_not_go_on_is_foretold_from_nothing() {
    const GOES_ON: usize = 87;
    let frames = frames();
    let (before, mut alone) = (frames[3].1, frames[4].1.to_vec());
    alone[GOES_ON / 8] ^= 0x80 >> (GOES_ON % 8);
    let after = |forgets: bool, bytes: &[u8]| {
        let mut decoder = Decoder::<2>::new();
        let mut sound = Vec::new();
        decoder.read(before, &mut sound);
        if forgets {
            decoder.samples.forget();
        }
        sound.clear();
        decoder.read(bytes, &mut sound);
        sound
    };

    assert_eq!(after(false, &alone), after(true, frames[4].1));
    assert!(furthest(&after(false, &alone), &after(false, frames[4].1)) > 1.0);
}

#[test]
fn what_follows_a_frame_and_is_none_is_left_out() {
    let bytes = frames()[0].1;
    let with_more = [bytes, &[0x64, 0x58, 0x20, 0x25, 1, 2, 3]].concat();

    assert_eq!(decode(&with_more), decode(bytes));
    assert!(decode(&[0x64; 200]).is_empty());
}
