//! What a folder holds on the disk.

use std::path::Path;

use serde::{Deserialize, Serialize};

/// How many files a folder holds, and what they weigh together.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct FolderUsage {
    pub files: u64,
    pub bytes: u64,
}

impl FolderUsage {
    /// Reads the size of every file under `folder`, the folders in it
    /// included; nothing for one that is missing. Blocking.
    pub fn of(folder: &Path) -> Self {
        walkdir::WalkDir::new(folder)
            .into_iter()
            .filter_map(Result::ok)
            .filter(|entry| entry.file_type().is_file())
            .filter_map(|entry| entry.metadata().ok())
            .fold(Self::default(), |held, file| Self {
                files: held.files + 1,
                bytes: held.bytes + file.len(),
            })
    }
}

#[cfg(test)]
mod tests {
    use super::FolderUsage;

    #[test]
    fn it_counts_the_files_of_the_folders_inside_too() {
        let root = kroma_testing::temp_dir("folder-usage");
        std::fs::create_dir_all(root.path().join("sub")).unwrap();
        std::fs::write(root.path().join("a.bin"), b"abc").unwrap();
        std::fs::write(root.path().join("sub/b.bin"), b"hello").unwrap();

        let usage = FolderUsage::of(root.path());

        assert_eq!(usage, FolderUsage { files: 2, bytes: 8 });
    }

    #[test]
    fn a_missing_folder_holds_nothing() {
        let root = kroma_testing::temp_dir("folder-usage-missing");

        let usage = FolderUsage::of(&root.path().join("gone"));

        assert_eq!(usage, FolderUsage::default());
    }
}
