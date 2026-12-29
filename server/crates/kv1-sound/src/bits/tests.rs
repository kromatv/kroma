use super::*;

const BYTES: [u8; 11] = [0b1010_0110, 0xFF, 0, 1, 2, 3, 4, 5, 6, 0x80, 0b0111_0000];

#[test]
fn numbers_of_any_width_follow_each_other() {
    let mut bits = Bits::at(&BYTES, 1);

    assert_eq!(
        (bits.take(2), bits.take(5), bits.take(9)),
        (0b01, 0b00110, 0x1FE)
    );
    assert_eq!((bits.take(32), bits.passed()), (0x0002_0406, 49));
}

#[test]
fn a_number_may_be_under_zero() {
    let mut bits = Bits::at(&BYTES, 0);

    assert_eq!(
        (bits.signed(3), bits.signed(3), bits.signed(4)),
        (-3, 1, -5)
    );
}

#[test]
fn what_lies_past_the_end_is_zeros() {
    let mut bits = Bits::at(&BYTES, 81);

    assert_eq!(
        (bits.take(9), bits.take(32), bits.flag()),
        (0b1_1100_0000, 0, false)
    );
}

#[test]
fn what_is_told_to_be_there_is_skipped() {
    let mut bits = Bits::at(&BYTES, 0);

    bits.skip_told(3);
    assert_eq!(bits.passed(), 4);
    bits.skip_told(3);
    assert_eq!(bits.passed(), 5);
    bits.skip(2);
    assert_eq!(bits.passed(), 7);
}

#[test]
fn zeros_are_counted_up_to_the_next_one() {
    let bytes = [&[0b1000_0000][..], &[0; 9], &[0b0001_0100]].concat();
    let mut bits = Bits::at(&bytes, 0);

    assert_eq!((bits.zeros(), bits.passed()), (0, 1));
    assert_eq!((bits.zeros(), bits.passed()), (82, 84));
    assert_eq!((bits.zeros(), bits.passed()), (1, 86));
    assert_eq!(bits.zeros(), 32);
}

#[test]
fn a_rice_number_is_as_many_zeros_and_then_some_bits() {
    let bytes = [&[0b0010_1011, 0b1000_0000][..], &[0; 8], &[0b0000_0110]].concat();
    let mut bits = Bits::at(&bytes, 0);

    assert_eq!((bits.rice(3), bits.passed()), (0b10_010, 6));
    assert_eq!((bits.rice(0), bits.passed()), (0, 7));
    assert_eq!((bits.rice(0), bits.passed()), (0, 8));
    assert_eq!((bits.rice(0), bits.passed()), (0, 9));
    assert_eq!((bits.rice(1), bits.passed()), (76 << 1 | 1, 87));
}
