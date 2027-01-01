mod reader;

use std::f32::consts::PI;

use super::window::Window;
use super::*;
use reader::Frame;

const RATE: u32 = 48_000;
const LOUD: f32 = 8000.0;

fn encoder() -> Encoder {
    Encoder::new(RATE, STEREO, 192.0)
}

fn tone(hertz: f32, at: usize) -> f32 {
    LOUD * (2.0 * PI * hertz * at as f32 / RATE as f32).sin()
}

// Something that no two samples of have in common.
fn hiss(at: usize) -> f32 {
    let mixed = (at as u32)
        .wrapping_mul(0x9E37_79B9)
        .rotate_left(13)
        .wrapping_mul(0x85EB_CA6B);
    (mixed >> 16) as f32 / 16.0 - 2048.0
}

fn pairs(frame: usize, sides: impl Fn(usize) -> [f32; 2]) -> Vec<f32> {
    (frame * LINES..(frame + 1) * LINES)
        .flat_map(sides)
        .collect()
}

// How much louder the lines are than what was changed of them, in decibels.
fn kept(encoder: &Encoder, frame: &Frame) -> f32 {
    let sum = |lines: &mut dyn Iterator<Item = f32>| lines.map(|line| line * line).sum::<f32>();
    let whole = encoder.parts[0].lines.concat();
    let read = frame.lines.concat();
    let changed = sum(&mut whole.iter().zip(&read).map(|(one, other)| one - other));
    10.0 * (sum(&mut whole.iter().copied()) / changed).log10()
}

#[test]
fn a_reader_finds_the_lines_that_were_written() {
    let mut encoder = encoder();

    for at in 0..12 {
        let sound = pairs(at, |at| [tone(440.0, at) + hiss(at), tone(3000.0, at)]);
        let frame = Frame::read(encoder.frame(&sound));

        let kept = kept(&encoder, &frame);
        assert!(at < 2 || kept > 18.0, "frame {at}: {kept}");
    }
}

#[test]
fn two_sides_that_are_alike_are_written_once() {
    let mut encoder = encoder();
    let sound = |at| pairs(at, |at| [tone(440.0, at) + hiss(at); 2]);
    for at in 0..4 {
        encoder.frame(&sound(at));
    }

    let frame = Frame::read(encoder.frame(&sound(4)));

    assert!(
        frame
            .is_middle
            .iter()
            .filter(|is_middle| **is_middle)
            .count()
            > 40
    );
    assert!(kept(&encoder, &frame) > 18.0);
    assert_eq!(frame.lines[0], frame.lines[1]);
}

#[test]
fn a_sound_that_begins_at_once_is_cut_into_short_blocks() {
    const BEGINS: usize = 5 * LINES + 700;
    let mut encoder = encoder();
    let sound = |at: usize| {
        if at < BEGINS {
            hiss(at) / 100.0
        } else {
            tone(5000.0, at)
        }
    };
    let power = |lines: &[f32]| lines.iter().map(|line| line * line).sum::<f32>();

    let mut windows = Vec::new();
    for at in 0..10 {
        let frame = Frame::read(encoder.frame(&pairs(at, |at| [sound(at), hiss(at) / 100.0])));
        if frame.window == Window::Short as u32 {
            let (before, after) = frame.lines[0].split_at(SHORT);
            assert!(
                power(before) < 1e-4 * power(after),
                "nothing is heard before it begins"
            );
            assert!(kept(&encoder, &frame) > 15.0);
        }
        windows.push(frame.window);
    }

    assert_eq!(windows[5..], [0, 1, 2, 3, 0]);
}

#[test]
fn the_sound_keeps_to_its_bitrate() {
    let mut encoder = encoder();
    let loud = |at| pairs(at, |at| [hiss(at), hiss(at + 77)]);
    for at in 0..300 {
        encoder.frame(&loud(at));
    }

    let bytes: usize = (300..600).map(|at| encoder.frame(&loud(at)).len()).sum();

    let kbps = bytes as f32 * 8.0 / (300.0 * LINES as f32 / RATE as f32) / 1000.0;
    assert!((kbps / 192.0 - 1.0).abs() < 0.03, "{kbps}");
}

#[test]
fn silence_takes_a_few_bytes() {
    let mut encoder = encoder();

    let frame = encoder.frame(&[0.0; 2 * LINES]);

    assert!(frame.len() < 20, "{}", frame.len());
    assert_eq!(Frame::read(frame).lines.concat(), vec![0.0; 2 * LINES]);
}

#[test]
fn a_frame_too_large_for_a_reader_is_coded_again_with_less_in_it() {
    const MOST: usize = 12_000;
    let mut encoder = Encoder::new(32_000, STEREO, 1000.0);
    let burst = |at: usize| {
        if at % LINES < LINES / 2 {
            8.0 * hiss(at)
        } else {
            0.0
        }
    };

    let bits = (0..200).map(|frame| {
        let sound = pairs(frame, |at| [burst(at), burst(at + 7 * LINES + 300)]);
        encoder.frame(&sound).len() * 8
    });

    let most = bits.max().expect("a frame");
    assert!((MOST / 2..=MOST).contains(&most), "{most}");
}
