//! What WASI has no call for on the files a module holds.

use crate::outside::outside;

/// `path` with its symlinks resolved, the way the core's scanner keys a file.
/// `None` when it does not exist or is not in a folder this module holds.
pub fn canonical(path: &str) -> Option<String> {
    outside().ok()?.canonical(path)
}

/// Copy `source` to `destination`, as a reflink where the filesystem has them, so
/// a large file costs neither the module's time nor the disk's.
pub fn copy(source: &std::path::Path, destination: &std::path::Path) -> Result<u64, String> {
    outside()?.copy(&source.to_string_lossy(), &destination.to_string_lossy())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_path_through_a_link_resolves_to_the_file_it_names() {
        let dir = kroma_testing::temp_dir("files-canonical");
        let root = dir.path().canonicalize().unwrap();
        std::fs::write(root.join("film.mkv"), "film").unwrap();
        std::os::unix::fs::symlink(root.join("film.mkv"), root.join("link.mkv")).unwrap();

        let resolved = canonical(&root.join("link.mkv").to_string_lossy());
        let missing = canonical(&root.join("gone.mkv").to_string_lossy());

        assert_eq!(resolved.as_deref(), root.join("film.mkv").to_str());
        assert_eq!(missing, None);
    }

    #[test]
    fn a_copy_answers_the_bytes_it_wrote_and_a_missing_source_why_not() {
        let dir = kroma_testing::temp_dir("files-copy");
        let (source, destination) = (dir.path().join("a"), dir.path().join("b"));
        std::fs::write(&source, "film").unwrap();

        let copied = copy(&source, &destination);
        let missing = copy(&dir.path().join("gone"), &destination);

        assert_eq!(copied, Ok(4));
        assert_eq!(std::fs::read(&destination).unwrap(), b"film");
        assert!(missing.is_err());
    }
}
