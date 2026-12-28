//! What the host's page cache holds of a file, for the tests that empty it.

use std::fs::File;
use std::io::Write;
use std::os::fd::AsRawFd;
use std::path::Path;

const PAGE: usize = 4_096;
const PAGES: usize = 64;

/// Writes a film to `path` and leaves the whole of it in the page cache.
pub(crate) fn film_in_memory(path: &Path) {
    let mut film = File::create(path).unwrap();
    film.write_all(&[7u8; PAGE * PAGES]).unwrap();
    film.sync_all().unwrap();
    std::fs::read(path).unwrap();
}

/// How many pages of `path` the page cache holds.
pub(crate) fn pages_held(path: &Path) -> usize {
    let file = File::open(path).unwrap();
    let length = file.metadata().unwrap().len() as usize;
    let mut held = vec![0u8; length.div_ceil(PAGE)];
    // SAFETY: the mapping covers the file, which stays open and as long as it is
    // until it is unmapped, and `held` has one byte for each of its pages.
    unsafe {
        let start = libc::mmap(
            std::ptr::null_mut(),
            length,
            libc::PROT_READ,
            libc::MAP_SHARED,
            file.as_raw_fd(),
            0,
        );
        assert_ne!(start, libc::MAP_FAILED);
        assert_eq!(libc::mincore(start, length, held.as_mut_ptr()), 0);
        libc::munmap(start, length);
    }
    held.iter().filter(|page| **page & 1 == 1).count()
}

/// Whether files under `dir` live on a disk, and not in the page cache alone.
pub(crate) fn is_on_a_disk(dir: &Path) -> bool {
    let probe = dir.join("probe");
    film_in_memory(&probe);
    let file = File::open(&probe).unwrap();
    // SAFETY: the descriptor belongs to `file`, and posix_fadvise reads no memory.
    unsafe { libc::posix_fadvise(file.as_raw_fd(), 0, 0, libc::POSIX_FADV_DONTNEED) };
    pages_held(&probe) == 0
}
