use super::super::books::books;
use super::super::coding::{Numbers, Scales};
use super::*;
use crate::bits::testing::written;

#[test]
fn four_samples_come_out_of_one_number() {
    let read = |number| four::<5>(&mut Bits::at(&written(&[(number, 10)]), 0));

    assert_eq!(read(0), Some([-2; 4]));
    assert_eq!(read(1 + 5 * 2 + 25 * 3 + 125 * 4), Some([-1, 0, 1, 2]));
    assert_eq!(read(624), Some([2; 4]));
    assert_eq!(read(625), None);
}

#[test]
fn what_came_before_a_part_is_the_end_of_the_last() {
    let mut samples = Samples::new();
    samples.move_on(EIGHT);
    for (at, sample) in samples.channels[1][3][BEFORE..][..EIGHT]
        .iter_mut()
        .enumerate()
    {
        *sample = at as f32;
    }

    samples.move_on(LONGEST);

    assert_eq!(samples.channels[1][3][..BEFORE], [4.0, 5.0, 6.0, 7.0]);
    assert_eq!(samples.channels[1][3][BEFORE..], [0.0; LONGEST]);
}

#[test]
fn a_band_past_the_last_one_heard_is_read_and_left_out() {
    let channel = Channel {
        bands: 1,
        sampled: 2,
        source: None,
        depths: Numbers::Plain(4),
        changes: &books().changes[0],
        scales: Scales::Fine,
        samples: [(Held::Plain, 1.0); DEEPEST + 1],
    };
    let bands = Bands {
        depths: [5; BANDS],
        loudness: [[1.0; 2]; BANDS],
        ..Bands::default()
    };
    let bytes = [0b0101_0101; 4];
    let mut bits = Bits::at(&bytes, 0);
    let mut samples = Samples::new();

    let read = read_eights(
        &mut bits,
        (&channel, &STEPS, 0),
        (&bands, &mut samples.channels[0]),
    );

    assert_eq!((read, bits.passed()), (Some(()), 2 * EIGHT * 2));
    assert!(
        samples.channels[0][0][BEFORE..][..EIGHT]
            .iter()
            .all(|sample| *sample > 0.0)
    );
    assert_eq!(samples.channels[0][1], [0.0; BEFORE + LONGEST]);
}
