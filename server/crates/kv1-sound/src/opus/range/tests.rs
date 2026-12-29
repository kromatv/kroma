use super::*;

#[test]
fn whole_bits_are_read_from_the_end_the_lowest_first() {
    let mut packed = Packed::new(&[0, 0, 0b1010_0101, 0b1100_0011]);

    let read = [packed.raw(4), packed.raw(8), packed.raw(4), packed.raw(0)];

    assert_eq!(read, [0b0011, 0b0101_1100, 0b1010, 0]);
    assert_eq!(packed.told(), 1 + 16);
}

#[test]
fn past_the_end_there_are_only_zeros() {
    let mut packed = Packed::new(&[0xFF]);

    assert_eq!((packed.raw(8), packed.raw(8)), (0xFF, 0));
    assert_eq!(Packed::new(&[]).bits(), 0);
}

#[test]
fn a_likely_bit_costs_less_than_a_rare_one() {
    let bytes = [0; 8];
    let (mut likely, mut rare) = (Packed::new(&bytes), Packed::new(&bytes));

    assert!(!likely.bit(15));
    assert!(!rare.bit(1));

    assert_eq!((likely.told(), likely.told_eighths()), (2, 9));
    assert_eq!((rare.told(), rare.told_eighths()), (2, 16));
}

#[test]
fn what_is_skipped_counts_as_read() {
    let mut packed = Packed::new(&[1, 2, 3, 4]);

    packed.skip();

    assert_eq!((packed.told(), packed.bits()), (32, 32));
}

#[test]
fn numbers_end_where_they_are_said_to() {
    let mut packed = Packed::new(&[1, 2, 3, 4, 5]);

    packed.ends_after(3);

    assert_eq!((packed.bits(), packed.raw(8)), (24, 3));
}

#[test]
fn a_number_past_the_last_of_a_table_is_the_first() {
    let mut packed = Packed::new(&[0xFF; 4]);

    assert_eq!(packed.one_of(&[200, 100], 8), 0);
}
