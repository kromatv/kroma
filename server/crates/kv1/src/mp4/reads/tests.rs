use std::io::Write;

use kroma_testing::temp_dir;

use super::*;
use crate::track::PICTURE;

const FAR: u64 = GAP + 100;

fn wanted(place: u64, len: usize) -> Wanted {
    let sample = Sample {
        of: PICTURE,
        time: place as i64,
        is_key: true,
        at: 0,
        len,
    };
    Wanted { place, sample }
}

// Every byte of it tells where it is.
fn file() -> File {
    let dir = temp_dir("samples");
    let at = dir.path().join("film");
    let mut file = File::create(&at).expect("a file");
    let bytes: Vec<u8> = (0..FAR + 200).map(|place| (place % 251) as u8).collect();
    file.write_all(&bytes).expect("write it");
    File::open(at).expect("open it")
}

fn read(wanted: &[Wanted]) -> Vec<Vec<u8>> {
    let mut buf = Vec::new();
    let samples = gather(&file(), wanted, &mut buf).expect("the samples");
    samples
        .iter()
        .map(|sample| buf[sample.range()].to_vec())
        .collect()
}

fn bytes(places: Range<u64>) -> Vec<u8> {
    places.map(|place| (place % 251) as u8).collect()
}

#[test]
fn samples_come_back_in_the_order_they_were_asked_for() {
    let found = read(&[wanted(40, 5), wanted(10, 3), wanted(43, 4)]);

    assert_eq!(found, [bytes(40..45), bytes(10..13), bytes(43..47)]);
}

#[test]
fn what_lies_far_from_the_rest_is_read_by_itself() {
    let mut buf = Vec::new();

    let samples = gather(&file(), &[wanted(FAR, 8), wanted(0, 8)], &mut buf).expect("read");

    assert_eq!(buf.len(), 16);
    assert_eq!(buf[samples[0].range()], bytes(FAR..FAR + 8));
}

#[test]
fn a_sample_past_the_end_of_the_file_is_an_error() {
    let mut buf = Vec::new();

    let read = gather(&file(), &[wanted(FAR + 199, 8)], &mut buf);

    assert_eq!(
        read.map_err(|error| error.kind()),
        Err(io::ErrorKind::UnexpectedEof)
    );
}

#[test]
fn nothing_asked_for_reads_nothing() {
    assert_eq!(read(&[]), Vec::<Vec<u8>>::new());
}

#[test]
fn samples_are_read_after_what_was_read_before() {
    let mut buf = vec![9; 64];

    let samples = gather(&file(), &[wanted(40, 5)], &mut buf).expect("read");

    assert_eq!(buf[samples[0].range()], bytes(40..45));
    assert_eq!(buf[..64], [9; 64]);
}
