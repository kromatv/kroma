use super::*;

#[test]
fn a_unit_says_the_same_once_kept_apart_from_the_next() {
    let says = [
        vec![0x65, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0, 0, 4, 9],
        vec![0, 0, 0, 0, 0, 0],
        vec![7, 0, 1, 0, 2],
        vec![0, 3, 7, 0, 3, 0, 0, 3],
    ];

    let units = says.each_ref().map(|says| kept_apart(says));

    assert_eq!(
        units,
        [
            vec![0x65, 0, 0, 3, 1, 0, 0, 3, 0, 0, 3, 0, 3, 0, 0, 4, 9],
            vec![0, 0, 3, 0, 0, 3, 0, 0],
            vec![7, 0, 1, 0, 2],
            vec![0, 3, 7, 0, 3, 0, 0, 3, 3],
        ]
    );
    assert_eq!(units.map(|unit| plain(&unit)), says);
}

#[test]
fn numbers_are_read_across_bytes_and_none_past_the_end() {
    let mut bits = Bits::of(&[0b1010_0110, 0xFF, 0, 0xFF, 0x81]);

    assert_eq!(bits.number(3), 0b101);
    assert_eq!(bits.number(32), 0b0011_0111_1111_1000_0000_0111_1111_1100);
    assert_eq!((bits.at, bits.number(5), bits.is_lost), (35, 1, false));
    assert_eq!((bits.yes(), bits.is_lost), (false, true));
}

#[test]
fn small_numbers_take_few_bits() {
    let mut bits = Bits::of(&[0b1010_0110, 0b0100_0010, 0b1000_1000]);

    let small = [(); 3].map(|()| bits.small());
    let signed = [(); 2].map(|()| bits.signed());

    assert_eq!((small, signed), ([0, 1, 2], [2, -2]));
    assert_eq!((bits.small(), bits.is_lost), (7, false));
}

#[test]
fn a_number_no_film_writes_is_where_its_reader_is_lost() {
    let mut longest = Bits::of(&[0, 0, 0, 1, 0xFF, 0xFF, 0xFF, 0xFE]);
    let mut too_long = Bits::of(&[0, 0, 0, 0, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]);

    assert_eq!((longest.small(), longest.is_lost), (u32::MAX - 1, false));
    assert_eq!((too_long.small(), too_long.is_lost), (0, true));
}

#[test]
fn what_is_copied_goes_on_where_the_last_bit_was_written() {
    let read = [0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE];
    let mut bits = Bits::of(&read);
    bits.number(4);
    let mut written = Written::default();

    written.number(0b101, 3);
    written.copy(&bits, 52);
    assert_eq!(written.len(), 51);
    written.fill(1);
    written.number(1, 1);

    let bytes = written.bytes();
    assert_eq!(bytes, [0xA4, 0x68, 0xAC, 0xF1, 0x35, 0x79, 0xBF, 0x80]);
}
