use std::fs::OpenOptions;
use std::io::Write;
use std::path::Path;

use anyhow::{Context, Result};

/// Writes `file` whole or not at all, for its owner alone: a backup holds
/// password hashes and API keys.
pub fn write_private(file: &Path, bytes: &[u8]) -> Result<()> {
    let part = file.with_added_extension("part");
    let _ = std::fs::remove_file(&part);
    let written = owner_only()
        .open(&part)
        .and_then(|mut open| open.write_all(bytes).and_then(|()| open.sync_all()))
        .and_then(|()| std::fs::rename(&part, file));
    if written.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    written.with_context(|| format!("could not write {}", file.display()))
}

fn owner_only() -> OpenOptions {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_backup_replaces_the_one_of_its_name_and_leaves_no_draft() {
        let dir = kroma_testing::temp_dir("private-file");
        let file = dir.path().join("a.zip");
        std::fs::write(dir.path().join("a.zip.part"), "cut").unwrap();

        write_private(&file, b"first").unwrap();
        write_private(&file, b"second").unwrap();

        assert_eq!(std::fs::read(&file).unwrap(), b"second");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn a_backup_is_for_its_owner_alone() {
        use std::os::unix::fs::PermissionsExt;
        let dir = kroma_testing::temp_dir("private-file-mode");
        let file = dir.path().join("a.zip");

        write_private(&file, b"secret").unwrap();

        let mode = std::fs::metadata(&file).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn a_backup_that_cannot_be_written_names_its_file() {
        let dir = kroma_testing::temp_dir("private-file-refused");
        let file = dir.path().join("missing/a.zip");

        let refused = write_private(&file, b"x").unwrap_err();

        assert!(refused.to_string().contains("a.zip"), "{refused}");
    }
}
