//! The program this process runs. The kernel reads its code from the file as it
//! is first needed and may drop it again, so a page opened once a day waits for
//! the disk before its first line runs. The file stays open from one pass to the
//! next: an update puts another one in its place while this one still runs.

use std::fs::File;

use super::{read_through, told};

pub(super) fn pass(held: Option<File>) -> Option<File> {
    let path = std::env::current_exe().ok()?;
    let program = told(&path, held.map_or_else(|| File::open(&path), Ok))?;
    let read = told(&path, read_through(&program))?;
    tracing::trace!(bytes = read, "the program was read through");
    Some(program)
}

#[cfg(test)]
mod tests;
