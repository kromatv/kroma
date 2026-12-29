use super::super::testing::frame;
use super::*;

fn read(bands: &mut Bands, flags: &[u32], steps: Range<usize>, usual: Option<&[u8]>) -> Option<()> {
    let fields: Vec<(u32, u32)> = flags.iter().map(|flag| (*flag, 1)).collect();
    let bytes = frame(&fields, 8);
    bands.read(&mut Bits::at(&bytes, 0), steps, (!flags.is_empty(), usual))
}

#[test]
fn a_step_that_goes_on_belongs_to_the_band_before() {
    let mut bands = Bands::default();

    assert_eq!(read(&mut bands, &[1, 0, 1, 1], 3..8, None), Some(()));

    assert_eq!(bands.sizes(), [24, 36]);
}

#[test]
fn bands_that_are_not_told_are_the_usual_ones_and_then_those_of_before() {
    let mut bands = Bands::default();

    read(&mut bands, &[], 1..5, Some(&[1, 1, 0, 1, 0, 1, 1]));
    let usual = bands.sizes().to_vec();
    read(&mut bands, &[], 1..5, None);

    assert_eq!(usual, [12, 24, 12]);
    assert_eq!(bands.sizes(), usual);
}

#[test]
fn steps_past_the_usual_ones_are_bands_of_their_own() {
    let mut bands = Bands::default();

    read(&mut bands, &[], 0..4, Some(&[0, 1]));

    assert_eq!(bands.sizes(), [24, 12, 12]);
}

#[test]
fn there_is_no_band_of_no_step_nor_of_too_many() {
    let mut bands = Bands::default();

    assert_eq!(read(&mut bands, &[], 4..4, None), None);
    assert_eq!(read(&mut bands, &[], 0..MOST + 1, None), None);
    assert_eq!(read(&mut bands, &[], 0..MOST, None), Some(()));
}
