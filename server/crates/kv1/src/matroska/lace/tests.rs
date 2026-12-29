use super::*;

const NONE: u8 = 0;
const EACH_ITS_OWN: u8 = 3;

#[test]
fn a_block_without_lacing_is_one_frame() {
    let found = frames(&[0; 9], 4..9, NONE).unwrap_or_default();

    assert_eq!(found.as_slice(), std::slice::from_ref(&(4..9)));
}

#[test]
fn frames_of_one_size_share_what_the_block_holds() {
    let block = [2, 1, 1, 2, 2, 3, 3];

    assert_eq!(frames(&block, 0..7, EVEN), Some(vec![1..3, 3..5, 5..7]));
}

#[test]
fn a_size_told_in_bytes_goes_on_past_255() {
    let mut block = vec![1, 255, 5];
    block.resize(3 + 260 + 7, 0);

    assert_eq!(frames(&block, 0..270, XIPH), Some(vec![3..263, 263..270]));
}

#[test]
fn a_size_may_be_told_by_what_it_adds_to_the_one_before() {
    const FOUR: u8 = 0x84;
    const ONE_LESS: u8 = 0x80 | (63 - 1);
    let mut block = vec![2, FOUR, ONE_LESS];
    block.resize(3 + 4 + 3 + 2, 0);

    assert_eq!(
        frames(&block, 0..12, EACH_ITS_OWN),
        Some(vec![3..7, 7..10, 10..12])
    );
}

#[test]
fn sizes_the_block_has_no_room_for_give_no_frames() {
    assert_eq!(frames(&[1, 200, 0, 0], 0..4, XIPH), None);
    assert_eq!(frames(&[1, 0xC0], 0..2, EACH_ITS_OWN), None);
    assert_eq!(frames(&[], 0..0, EVEN), None);
}

#[test]
fn a_size_that_comes_to_less_than_nothing_gives_no_frames() {
    const ONE: u8 = 0x81;
    const FAR_LESS: u8 = 0x80;

    assert_eq!(frames(&[2, ONE, FAR_LESS, 0, 0], 0..5, EACH_ITS_OWN), None);
}
