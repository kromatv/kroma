use super::super::channel::COUNT;
use super::super::testing::plain;
use super::*;

const LEFT: usize = 1;
const WHOLE: Halved = [false; COUNT];
const HALVED: Halved = [true; COUNT];

fn stereo() -> Frame {
    Frame {
        layout: 2,
        ..Frame::read(&plain()).expect("a frame")
    }
}

fn sound() -> Vec<f64> {
    (0..6 * LINES)
        .map(|at| ((at * 7919) % 1000) as f64 / 1000.0 - 0.5)
        .collect()
}

// The lines of `samples`, already cut, as the standard has a coder make them.
// `turned` is -1 and 1 for the two halves of a block, and 0 for a whole one.
fn lines(samples: &[f64], turned: f64) -> Vec<f64> {
    let count = samples.len() as f64;
    let wave = |at: usize, line: usize| {
        let (at, line) = ((2 * at + 1) as f64, (2 * line + 1) as f64);
        (PI / (2.0 * count) * at * line + PI / 4.0 * line * (1.0 + turned)).cos()
    };
    let line = |line: usize| {
        let each = samples
            .iter()
            .enumerate()
            .map(|(at, sample)| sample * wave(at, line));
        each.sum::<f64>() * -2.0 / count
    };
    (0..samples.len() / 2).map(line).collect()
}

// Block `at` of `sound` as a coder makes it.
fn block(sound: &[f64], at: usize, is_halved: bool) -> Vec<Channel> {
    let slope = slope();
    let gain = |at: usize| f64::from(slope[at.min(2 * LINES - 1 - at)]);
    let samples = &sound[at * LINES..][..2 * LINES];
    let cut: Vec<f64> = samples
        .iter()
        .enumerate()
        .map(|(at, value)| value * gain(at))
        .collect();
    let lines = if is_halved {
        let (first, second) = cut.split_at(LINES);
        let pairs = lines(first, -1.0).into_iter().zip(lines(second, 1.0));
        pairs.flat_map(|(first, second)| [first, second]).collect()
    } else {
        lines(&cut, 0.0)
    };
    let mut channels: Vec<Channel> = (0..COUNT).map(|_| Channel::default()).collect();
    channels[LEFT].lines = std::array::from_fn(|line| lines[line] as f32);
    channels
}

#[test]
fn sound_cut_into_whole_and_halved_blocks_is_whole_again() {
    let (sound, frame) = (sound(), stereo());
    let mut mixer = Mixer::<2>::new();
    let mut mixed = Vec::new();

    for (at, is_halved) in [false, true, true, false, false].into_iter().enumerate() {
        let shapes = if is_halved { HALVED } else { WHOLE };
        let channels = block(&sound, at, is_halved);
        mixer.mix((&frame, &channels), (&shapes, [1.0; 2]), &mut mixed);
    }

    let pairs = mixed.as_chunks::<2>().0;
    for at in LINES..5 * LINES {
        let [left, right] = pairs[at];
        assert!(
            (f64::from(left) / 32_768.0 - sound[at]).abs() < 1e-5,
            "{at}"
        );
        assert_eq!(right, 0.0);
    }
}

#[test]
fn after_silence_nothing_is_heard_of_what_was_before() {
    let (sound, frame) = (sound(), stereo());
    let mut mixer = Mixer::<2>::new();
    let mut mixed = Vec::new();
    mixer.mix(
        (&frame, &block(&sound, 0, false)),
        (&WHOLE, [1.0; 2]),
        &mut mixed,
    );
    mixer.silence(2, &mut mixed);
    let silent: Vec<Channel> = (0..COUNT).map(|_| Channel::default()).collect();

    mixer.mix((&frame, &silent), (&WHOLE, [1.0; 2]), &mut mixed);

    assert_eq!(mixed.len(), 4 * 2 * LINES);
    assert!(mixed[2 * LINES..].iter().all(|sample| *sample == 0.0));
}

#[test]
fn each_language_of_a_frame_with_two_has_its_own_loudness() {
    let sound = sound();
    let mut channels = block(&sound, 0, false);
    channels[2].lines = channels[LEFT].lines;
    let mix = |layout| {
        let mut mixed = Vec::new();
        let frame = Frame { layout, ..stereo() };
        Mixer::<2>::new().mix((&frame, &channels), (&WHOLE, [1.0, 0.5]), &mut mixed);
        mixed.as_chunks::<2>().0.to_vec()
    };

    assert!(
        mix(0)
            .iter()
            .all(|[left, right]| (left * 0.5 - right).abs() < 0.01)
    );
    assert!(mix(2).iter().all(|[left, right]| left == right));
}

#[test]
fn each_layout_has_its_channels_in_their_place() {
    const HALF: f32 = std::f32::consts::FRAC_1_SQRT_2;
    let gains = |layout| {
        let [_, full @ .., bass] = gains(&Frame {
            layout,
            ..Frame::read(&plain()).expect("a frame")
        });
        assert_eq!(bass, [0.0; 2]);
        full
    };
    let (center, around) = ([HALF; 2], HALF);
    let behind = [around * HALF; 2];
    let (left, right, none) = ([1.0, 0.0], [0.0, 1.0], [0.0; 2]);

    assert_eq!(gains(0), [left, right, none, none, none]);
    assert_eq!(gains(1), [[HALF; 2], none, none, none, none]);
    assert_eq!(gains(2), [left, right, none, none, none]);
    assert_eq!(gains(3), [left, center, right, none, none]);
    assert_eq!(gains(4), [left, right, behind, none, none]);
    assert_eq!(gains(5), [left, center, right, behind, none]);
    assert_eq!(gains(6), [left, right, [around, 0.0], [0.0, around], none]);
    assert_eq!(
        gains(7),
        [left, center, right, [around, 0.0], [0.0, around]]
    );
}

#[test]
fn blocks_overlap_along_the_slope_of_the_standard() {
    const FIRST: [f32; 5] = [0.00014, 0.00024, 0.00037, 0.00051, 0.00067];

    let slope = slope();

    for (value, expected) in slope.iter().zip(FIRST) {
        assert!(
            (value - expected).abs() < 0.000_006,
            "{value}, not {expected}"
        );
    }
    assert!(
        slope
            .iter()
            .zip(slope.iter().rev())
            .all(|(one, other)| (one * one + other * other - 1.0).abs() < 1e-5)
    );
}
