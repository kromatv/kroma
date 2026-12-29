use std::fs::File;
use std::io;
use std::mem::MaybeUninit;
use std::ops::Range;
use std::os::unix::fs::FileExt;

use rustix::buffer::spare_capacity;
use rustix::io::{Errno, pread};
#[cfg(target_os = "linux")]
use rustix::mm::{Advice, madvise};

pub(crate) fn read<const N: usize>(bytes: &[u8], at: usize) -> Option<[u8; N]> {
    bytes.get(at..)?.first_chunk().copied()
}

pub(crate) fn read_u16(bytes: &[u8], at: usize) -> Option<u16> {
    read(bytes, at).map(u16::from_be_bytes)
}

pub(crate) fn read_u32(bytes: &[u8], at: usize) -> Option<u32> {
    read(bytes, at).map(u32::from_be_bytes)
}

pub(crate) fn read_u64(bytes: &[u8], at: usize) -> Option<u64> {
    read(bytes, at).map(u64::from_be_bytes)
}

/// The number `bytes` spell, however many they are.
pub(crate) fn number(bytes: &[u8]) -> u64 {
    bytes
        .iter()
        .fold(0, |value, byte| value << 8 | u64::from(*byte))
}

/// The most that is read at once: far more than a piece of any film, and what
/// keeps a damaged one from filling the memory.
pub(crate) const LARGEST_READ: u64 = 512 << 20;

/// A time told by a file. One no film has is brought back to where sums with it
/// still hold.
pub(crate) fn believed(time: impl Into<i128>) -> i64 {
    const FARTHEST: i128 = 1 << 50;
    time.into().clamp(-FARTHEST, FARTHEST) as i64
}

/// `time`, in ticks of which a second has `from`, in ticks of which it has `to`.
pub(crate) fn rescaled(time: i64, (from, to): (u32, u32)) -> i64 {
    believed(i128::from(time) * i128::from(to) / i128::from(from.max(1)))
}

/// Reads `file` from `at` on into the bytes `place` of `buf`, which grows to hold
/// them. Room it did not have is not emptied first.
pub(crate) fn read_into(
    buf: &mut Vec<u8>,
    file: &File,
    (at, place): (u64, Range<usize>),
) -> io::Result<()> {
    if let Some(there) = buf.get_mut(place.clone()) {
        return file.read_exact_at(there, at);
    }
    buf.truncate(place.start);
    buf.reserve_exact(place.len());
    ask_for_large_pages(buf.spare_capacity_mut());
    while buf.len() < place.end {
        let from = at + (buf.len() - place.start) as u64;
        match pread(file, spare_capacity(buf), from) {
            Ok(0) => return Err(io::ErrorKind::UnexpectedEof.into()),
            Ok(_) | Err(Errno::INTR) => {}
            Err(error) => return Err(error.into()),
        }
    }
    buf.truncate(place.end);
    Ok(())
}

const LARGE_PAGE: usize = 2 << 20;

// Has the system give `room` out in large pages, as many as are whole in it: one
// for every 512 it would fill with zeros one by one.
#[cfg(target_os = "linux")]
fn ask_for_large_pages(room: &mut [MaybeUninit<u8>]) {
    let whole = whole_pages(room);
    let (at, long) = (whole.as_mut_ptr().cast(), whole.len());
    // SAFETY: the bytes are a slice held here alone, and the advice changes nothing
    // that is in them.
    let _ = unsafe { madvise(at, long, Advice::LinuxHugepage) };
}

#[cfg(not(target_os = "linux"))]
fn ask_for_large_pages(room: &mut [MaybeUninit<u8>]) {
    whole_pages(room);
}

fn whole_pages(room: &mut [MaybeUninit<u8>]) -> &mut [MaybeUninit<u8>] {
    let first = room.as_ptr().align_offset(LARGE_PAGE);
    let after = room.get_mut(first..).unwrap_or_default();
    let whole = after.len() / LARGE_PAGE * LARGE_PAGE;
    &mut after[..whole]
}

#[cfg(test)]
mod tests {
    use kroma_testing::{TempDir, temp_dir};

    use super::*;

    #[test]
    fn a_number_is_read_of_as_many_bytes_as_there_are() {
        assert_eq!(number(&[1, 2, 3]), 0x1_0203);
        assert_eq!(read_u16(&[0, 1, 2], 1), Some(0x102));
        assert_eq!(read_u32(&[0, 0, 1, 2], 0), Some(0x102));
        assert_eq!(read_u64(&[0, 0, 0, 0, 0, 0, 1], 0), None);
    }

    #[test]
    fn a_time_no_film_has_is_brought_back() {
        assert_eq!(believed(90_000), 90_000);
        assert_eq!(believed(i64::MAX), 1 << 50);
        assert_eq!(believed(i64::MIN), -(1 << 50));
    }

    #[test]
    fn a_file_is_read_in_its_place_whether_there_was_room_or_not() {
        let (film, _dir) = film();
        let mut short = b"ab".to_vec();
        let mut long = b"abcdefgh".to_vec();

        read_into(&mut short, &film, (3, 2..6)).expect("what is there");
        read_into(&mut long, &film, (3, 2..6)).expect("what is there");

        assert_eq!(short, b"ab3456");
        assert_eq!(long, b"ab3456gh");
    }

    #[test]
    fn a_file_as_large_as_a_piece_of_film_is_read_whole() {
        let dir = temp_dir("read-into-large-pages");
        let path = dir.path().join("film");
        let held: Vec<u8> = (0..5 << 20).map(|at: u32| (at / 4096) as u8).collect();
        std::fs::write(&path, &held).expect("write the film");
        let film = File::open(&path).expect("open the film");
        let mut read = b"ab".to_vec();

        read_into(&mut read, &film, (0, 2..2 + held.len())).expect("what is there");

        assert!(read[2..] == held);
        assert_eq!(read[..2], *b"ab");
    }

    #[test]
    fn large_pages_are_asked_for_where_they_are_whole() {
        let mut memory = vec![MaybeUninit::uninit(); 6 * LARGE_PAGE];
        let first = memory.as_ptr().align_offset(LARGE_PAGE);
        let begins = first + LARGE_PAGE;

        let mut asked = |room: Range<usize>| {
            let room = &mut memory[room];
            let from = room.as_ptr().addr();
            let whole = whole_pages(room);
            (whole.as_ptr().addr() - from, whole.len())
        };

        assert_eq!(asked(begins..begins + 2 * LARGE_PAGE), (0, 2 * LARGE_PAGE));
        assert_eq!(
            asked(begins - 7..begins + 2 * LARGE_PAGE - 1),
            (7, LARGE_PAGE)
        );
        assert_eq!(asked(begins..begins + LARGE_PAGE - 1).1, 0);
        assert_eq!(whole_pages(&mut memory[begins + 1..begins + 9]).len(), 0);
    }

    #[test]
    fn a_file_that_ends_too_soon_is_an_error() {
        let (film, _dir) = film();

        let past = read_into(&mut Vec::new(), &film, (8, 0..4));

        let kind = past.expect_err("two bytes only").kind();
        assert_eq!(kind, io::ErrorKind::UnexpectedEof);
    }

    #[test]
    fn a_file_that_cannot_be_read_is_an_error() {
        let dir = temp_dir("read-into-a-folder");
        let folder = File::open(dir.path()).expect("open the folder");

        let refused = read_into(&mut Vec::new(), &folder, (0, 0..4));

        let kind = refused.expect_err("a folder holds no film").kind();
        assert_eq!(kind, io::ErrorKind::IsADirectory);
    }

    fn film() -> (File, TempDir) {
        let dir = temp_dir("read-into");
        let path = dir.path().join("film");
        std::fs::write(&path, b"0123456789").expect("write the film");
        (File::open(&path).expect("open the film"), dir)
    }

    #[test]
    fn a_time_is_told_on_another_clock() {
        assert_eq!(rescaled(90_000, (90_000, 1000)), 1000);
        assert_eq!(rescaled(-45_000, (90_000, 1000)), -500);
        assert_eq!(rescaled(3, (0, 1000)), 3000);
    }
}
