use super::*;

const LONGEST: Shape = Shape {
    bands: 0..21,
    size: 3,
    channels: 1,
};

#[test]
fn a_note_told_with_the_last_bits_has_no_width_of_its_own() {
    let told = |bytes: &[u8]| {
        let mut packed = Packed::new(bytes);
        packed.raw(6);
        Pitch::read(&mut packed, &LONGEST)
    };
    let widest = Pitch {
        period: 1022,
        gain: 0.75,
        width: 2,
    };

    assert_eq!(told(&[0xFF; 4]), widest);
    assert_eq!(told(&[0xFF; 3]), Pitch { width: 0, ..widest });
}
