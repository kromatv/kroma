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
