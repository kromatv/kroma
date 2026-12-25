//! What this module may touch of the server's disks.

use std::io;
use std::path::Path;

/// Whether the host opened `path`, or a folder above it, to this module. It
/// opens the folders of the settings when a module starts, and starts it again
/// within half a minute of a change.
#[cfg(not(target_family = "wasm"))]
pub fn holds(_path: &Path) -> bool {
    true
}

/// How many names the file at `path` has.
#[cfg(not(target_family = "wasm"))]
pub fn names_of(path: &Path) -> io::Result<u64> {
    std::fs::metadata(path).map(|found| std::os::unix::fs::MetadataExt::nlink(&found))
}

/// Whether `folder` is there and opened to this module.
pub fn reaches(folder: &Path) -> bool {
    holds(folder) && folder.is_dir()
}

#[cfg(target_family = "wasm")]
pub use component::{holds, names_of};

#[cfg(target_family = "wasm")]
mod component {
    use super::{io, Path};

    use wasip2::filesystem::preopens;
    use wasip2::filesystem::types::{Descriptor, PathFlags};

    fn opened(path: &Path) -> Option<(Descriptor, &Path)> {
        preopens::get_directories()
            .into_iter()
            .filter_map(|(folder, name)| Some((folder, path.strip_prefix(name).ok()?)))
            .min_by_key(|(_, inside)| inside.components().count())
    }

    pub fn holds(path: &Path) -> bool {
        opened(path).is_some()
    }

    pub fn names_of(path: &Path) -> io::Result<u64> {
        let (folder, inside) = opened(path).ok_or(io::ErrorKind::NotFound)?;
        folder
            .stat_at(PathFlags::SYMLINK_FOLLOW, &inside.to_string_lossy())
            .map(|found| found.link_count)
            .map_err(io::Error::other)
    }
}
