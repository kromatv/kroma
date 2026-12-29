use std::fs;
use std::path::{Path, PathBuf};

use kv1::LAYOUT;

use super::super::shelf;
use crate::tmp_file::publish;

/// What is kept of a film between two starts of the server.
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct Notes {
    /// The source's subtitle streams that hold no line at all.
    pub(super) silent: Vec<usize>,
    /// What its [`Whole`](kv1::Whole) learned.
    pub(super) learned: Vec<u8>,
}

impl Notes {
    /// Those for `key`, or empty ones where there are none, or where they are of a
    /// download laid out in another way.
    pub(super) fn read(root: &Path, key: &str) -> Self {
        fs::read(at(root, key)).ok().and_then(|notes| Self::of(&notes)).unwrap_or_default()
    }

    pub(super) fn write(&self, root: &Path, key: &str) {
        let silent: Vec<String> = self.silent.iter().map(usize::to_string).collect();
        let head = format!("{LAYOUT} {}\n", silent.join(","));
        let notes = [head.as_bytes(), &self.learned].concat();
        publish(&at(root, key), |tmp| fs::write(tmp, notes).is_ok());
    }

    pub(super) fn remove(root: &Path, key: &str) {
        shelf::remove(&at(root, key));
    }

    fn of(notes: &[u8]) -> Option<Self> {
        let end = notes.iter().position(|byte| *byte == b'\n')?;
        let (head, learned) = notes.split_at_checked(end)?;
        let (layout, silent) = std::str::from_utf8(head).ok()?.split_once(' ')?;
        let silent = silent.split(',').filter_map(|index| index.parse().ok()).collect();
        let learned = learned.get(1..)?.to_vec();
        (layout == LAYOUT.to_string()).then_some(Self { silent, learned })
    }
}

fn at(root: &Path, key: &str) -> PathBuf {
    shelf::notes(root, key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notes_are_read_as_they_were_written() {
        let dir = kroma_testing::temp_dir("offline-notes");
        let notes = Notes { silent: vec![0, 12], learned: vec![7, b'\n', 0, 255] };

        notes.write(dir.path(), "abc");

        assert_eq!(Notes::read(dir.path(), "abc"), notes);
        Notes::remove(dir.path(), "abc");
        assert_eq!(Notes::read(dir.path(), "abc"), Notes::default());
    }

    #[test]
    fn notes_of_another_layout_or_cut_short_say_nothing() {
        let another = format!("{} 1\nlearned", LAYOUT + 1);

        assert_eq!(Notes::of(another.as_bytes()), None);
        assert_eq!(Notes::of(format!("{LAYOUT} 1").as_bytes()), None);
        assert_eq!(Notes::of(b""), None);
    }
}
