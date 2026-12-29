//! Scratch directories, media fixtures, source scans, nested cargo runs and
//! what a program is doing, for test harnesses.
//!
//! A hand-built `env::temp_dir().join(pid)` is a path, not a resource: nothing
//! removes it when the test ends, panics, or is killed. A [`TempDir`] goes when
//! its holder drops, unwinding included.

mod blu_ray;
mod cargo;
mod media;
mod process;
mod sources;
#[cfg(feature = "tls")]
mod tls;

pub use blu_ray::blu_ray;
pub use cargo::cargo;
pub use media::{clip, film, unindexed};
pub use process::{alone, comes_to_pause, is_alive, is_paused};
pub use sources::{findings, rust_sources, Finding};
pub use tempfile::TempDir;
#[cfg(feature = "tls")]
pub use tls::TlsDevice;

/// A fresh, empty directory under `$TMPDIR`, named `kroma-<tag>-<random>` so a
/// stray one is still identifiable. WASI has no temp dir of its own, so a
/// component reads `$TMPDIR` itself, and `/tmp` when it is unset.
///
/// The directory is removed when the returned guard drops, so bind the guard
/// for as long as the path is used: a caller that keeps only `path()` is
/// holding a directory that is already gone.
pub fn temp_dir(tag: &str) -> TempDir {
    tempfile::Builder::new()
        .prefix(&format!("kroma-{tag}-"))
        .tempdir_in(scratch_root())
        .expect("create temp dir")
}

#[cfg(not(target_family = "wasm"))]
fn scratch_root() -> std::path::PathBuf {
    std::env::temp_dir()
}

#[cfg(target_family = "wasm")]
fn scratch_root() -> std::path::PathBuf {
    std::env::var_os("TMPDIR").map_or_else(|| "/tmp".into(), Into::into)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_directory_exists_while_the_guard_does_and_not_after() {
        let path = {
            let dir = temp_dir("selftest");
            let path = dir.path().to_path_buf();
            assert!(path.is_dir());
            std::fs::write(path.join("payload"), b"x").expect("write into the temp dir");
            path
        };
        assert!(!path.exists(), "the guard dropped but left {path:?} behind");
    }

    #[test]
    fn two_guards_never_share_a_directory() {
        let a = temp_dir("selftest");
        let b = temp_dir("selftest");
        assert_ne!(a.path(), b.path());
    }

    #[test]
    fn a_panicking_test_still_takes_its_directory_with_it() {
        let leaked = std::panic::catch_unwind(|| {
            let dir = temp_dir("selftest-panic");
            let path = dir.path().to_path_buf();
            panic!("{}", path.display());
        })
        .unwrap_err();
        let path = leaked
            .downcast_ref::<String>()
            .expect("panicked with a String");
        assert!(
            !std::path::Path::new(path).exists(),
            "unwinding left {path} behind"
        );
    }

    #[test]
    fn the_name_says_which_harness_made_it() {
        let dir = temp_dir("scanroot");
        let name = dir
            .path()
            .file_name()
            .and_then(|n| n.to_str())
            .expect("a utf-8 name");
        assert!(name.starts_with("kroma-scanroot-"), "{name}");
    }
}
