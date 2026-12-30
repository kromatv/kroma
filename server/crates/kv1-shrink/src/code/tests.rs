use super::{Coder, Reader, States, Writer};
use crate::units::AFTER;

const SEED: u32 = 0x2545_F491;

fn numbers() -> impl Iterator<Item = u32> {
    std::iter::successors(Some(SEED), |last| {
        let mixed = last ^ last << 13;
        let mixed = mixed ^ mixed >> 17;
        Some(mixed ^ mixed << 5)
    })
}

/// Goes over what `count` numbers say, and answers what was read of each.
fn go(coder: &mut impl Coder, count: usize) -> Vec<u32> {
    let step = |number: u32| match number % 5 {
        0 => {
            let width = 1 + number / 5 % 16;
            coder.plain(width, number >> 8 & ((1 << width) - 1))
        }
        1 => u32::from(coder.flag(7u8, number >> 9 & 15 == 0)),
        _ => u32::from(coder.flag((number / 5 % 170) as u8, number >> 9 & 7 < 5)),
    };
    numbers().take(count).map(step).collect()
}

fn written(count: usize) -> (Vec<u8>, Vec<u32>) {
    let mut writer = Writer::new(States::new(1, 30));
    let told = go(&mut writer, count);
    writer.end_if(false);
    writer.end_if(true);
    (writer.bytes, told)
}

#[test]
fn what_is_written_is_read_again_up_to_its_end() {
    for count in (0..90).chain([1000, 20_000]) {
        let (written, told) = written(count);
        let bytes = [&written[..], &[0; AFTER]].concat();

        let mut reader = Reader::new(States::new(1, 30), &bytes);
        let read = go(&mut reader, count);

        assert_eq!(read, told);
        assert!(!reader.code.ends());
        assert!(reader.code.ends());
        assert_eq!(reader.code.taken(&bytes), written.len());
    }
}

#[test]
fn another_code_begins_where_one_ended() {
    let (first, _) = written(700);
    let (second, told) = written(300);
    let bytes = [&first[..], &second, &[0; AFTER]].concat();
    let mut reader = Reader::new(States::new(1, 30), &bytes);
    go(&mut reader, 700);
    reader.code.ends();
    reader.code.ends();

    reader.code = reader.code.next(&bytes);
    reader.states.follow(&States::new(1, 30));

    assert_eq!(go(&mut reader, 300), told);
}

#[test]
fn a_flag_that_is_always_the_same_costs_next_to_nothing() {
    let mut writer = Writer::new(States::new(0, 30));

    for _ in 0..8000 {
        writer.flag(3u8, true);
    }
    writer.end_if(true);

    assert!(writer.bytes.len() < 50, "{} bytes", writer.bytes.len());
}

#[test]
fn bytes_no_code_begins_with_never_come_to_an_end() {
    let bytes = [0xff; 64];
    let mut reader = Reader::new(States::new(1, 30), &bytes);

    for _ in 0..200 {
        assert!(reader.plain(5, 0) < 32);
        assert!(!reader.code.ends());
    }
}
