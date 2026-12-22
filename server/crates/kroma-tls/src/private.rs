//! Files only this server's own account may read.

use std::io::Write;
use std::path::Path;

pub(crate) fn write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        options.mode(0o600);
        if path.exists() {
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
        }
    }
    options.open(path)?.write_all(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_shorter_file_leaves_nothing_of_the_one_before() {
        let folder = kroma_testing::temp_dir("private");
        let file = folder.path().join("key");

        write(&file, b"a longer key").unwrap();
        write(&file, b"a key").unwrap();

        assert_eq!(std::fs::read(&file).unwrap(), b"a key");
    }
}
