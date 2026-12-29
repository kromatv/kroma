use super::*;

const WITH_CHECK: [u8; 11] = [
    b'1', b'2', b'3', b'4', b'5', b'6', b'7', b'8', b'9', 0xFE, 0xE8,
];

#[test]
fn a_frame_that_ends_with_its_check_is_intact() {
    assert!(is_intact(&WITH_CHECK));
}

#[test]
fn a_bit_that_changed_anywhere_is_seen() {
    for bit in 0..8 * WITH_CHECK.len() {
        let mut damaged = WITH_CHECK;
        damaged[bit / 8] ^= 0x80 >> (bit % 8);

        assert!(!is_intact(&damaged), "bit {bit}");
    }
}

#[test]
fn a_byte_with_three_after_it_is_checked_as_one_by_one() {
    let [alone, _, _, later] = after();

    let one_by_one = [0, 0, 0].iter().fold(alone[0x5A], |check, byte| {
        let [high, low] = check.to_be_bytes();
        u16::from_be_bytes([low, 0]) ^ alone[usize::from(byte ^ high)]
    });

    assert_eq!(later[0x5A], one_by_one);
}
