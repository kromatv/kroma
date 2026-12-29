use super::*;
use crate::check::is_intact;

fn ended_with(last: u16) -> Vec<u8> {
    let mut writer = Writer::default();
    (0..SIZE as u32 / 2 - 2).for_each(|at| writer.put(at, 16));
    writer.put(last.into(), 16);
    close(&mut writer);
    writer.bytes().to_vec()
}

#[test]
fn a_frame_never_ends_as_another_starts() {
    const START: u16 = 0x0B77;
    let before = check(&ended_with(0)[2..SIZE - 2]);
    let alike = |last: &u16| before ^ check(&last.to_be_bytes()) == START;
    let last = (0..=u16::MAX).find(alike).expect("one that ends alike");

    let frame = ended_with(last);

    assert!(is_intact(&frame[2..]) && is_intact(&frame[2..FIRST_PART]));
    assert_ne!(frame[SIZE - 2..], START.to_be_bytes());
}

#[test]
fn a_check_is_taken_back_to_what_came_before_it() {
    assert_eq!(times(check(&[0x12, 0x34]), before(16)), 0x1234);
    assert_eq!(before(8 * (FIRST_PART - 4) + CHECK), BEFORE_FIRST_PART);
}
