//! Files read for the kernel to keep, ahead of whoever asks for them.

use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};

use super::workers::share_out;

/// Reads each of `files` to its end, the first ones first and `at_once` at a
/// time, and gives how many bytes that was. One that cannot be read is passed
/// over.
pub(crate) fn read_through(files: &[PathBuf], at_once: usize) -> u64 {
    let read = share_out(files, at_once, |path| to_its_end(path));
    read.into_iter().filter_map(Result::ok).sum()
}

fn to_its_end(path: &Path) -> io::Result<u64> {
    io::copy(&mut File::open(path)?, &mut io::sink())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_not_written_yet_leaves_the_others_read() {
        let folder = kroma_testing::temp_dir("read-through");
        let written = folder.path().join("track.vtt");
        std::fs::write(&written, [7u8; 100]).unwrap();

        let read = read_through(&[folder.path().join("gone.json"), written], 4);

        assert_eq!(read, 100);
    }
}
