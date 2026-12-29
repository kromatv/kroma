use super::*;
use crate::bits::testing::written;

const HELD: u32 = 100;
const SCALE: u32 = 60;

// A part whose every sample of bass is alike.
fn steady(count: usize, scale: u32) -> Vec<u8> {
    let mut fields = vec![(HELD, 8); count];
    fields.push((scale, 8));
    written(&fields)
}

// What is heard of steady bass once nothing of before it is.
fn heard(each: usize) -> Vec<f32> {
    let mut bass = Bass::new();
    let part = steady(4 * each, SCALE);
    for _ in 0..4 {
        bass.read(&mut Bits::at(&part, 0), (each, 4))
            .expect("a part");
    }
    bass.sound().collect()
}

#[test]
fn bass_lasts_as_long_and_is_as_loud_however_many_samples_hold_it() {
    let expected = f64::from(HELD) * f64::from(SCALES[SCALE as usize]) * 0.035 / 256.0;

    for each in [2, 4] {
        let heard = heard(each);

        assert_eq!(heard.len(), 4 * 256);
        for sample in heard {
            let louder = f64::from(sample) / expected;
            assert!((louder - 1.0).abs() < 0.01, "{each}: {louder}");
        }
    }
}

#[test]
fn bass_goes_on_from_one_part_to_the_next() {
    let mut bass = Bass::new();
    let part = steady(8, SCALE);
    bass.read(&mut Bits::at(&part, 0), (2, 4)).expect("a part");
    let first: Vec<f32> = bass.sound().collect();

    bass.read(&mut Bits::at(&part, 0), (2, 4)).expect("a part");
    let next: Vec<f32> = bass.sound().collect();

    assert!(first[0].abs() < 0.01 * next[1023]);
    assert!((first[1023] / next[0] - 1.0).abs() < 0.01);
}

#[test]
fn a_part_without_bass_is_silent_and_an_unknown_loudness_cannot_be_read() {
    let mut bass = Bass::new();

    assert_eq!(bass.read(&mut Bits::at(&[], 0), (0, 4)), Some(()));
    assert_eq!(bass.sound().count(), 0);
    assert_eq!(bass.read(&mut Bits::at(&steady(8, 255), 0), (2, 4)), None);
}
