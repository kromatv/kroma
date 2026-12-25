//! Writing a file something else is already serving, by way of a sibling temp.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

static SEQ: AtomicU64 = AtomicU64::new(0);

/// A temp sibling of `out` that keeps `out`'s extension last, so ffmpeg and
/// cwebp still infer the format from it, and that no concurrent writer of the
/// same path can collide with.
pub fn unique_tmp(out: &Path) -> PathBuf {
    let seq = SEQ.fetch_add(1, Ordering::Relaxed);
    let base = out
        .file_name()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("out");
    let ext = out
        .extension()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("tmp");
    out.with_file_name(format!("{base}.{}.{seq}.tmp.{ext}", std::process::id()))
}

/// Move a written temp onto the path readers ask for, cleaning the temp up when
/// it cannot. Whether it landed.
pub fn finalize(tmp: &Path, out: &Path) -> bool {
    match std::fs::rename(tmp, out) {
        Ok(()) => true,
        Err(_) => {
            let _ = std::fs::remove_file(tmp);
            false
        }
    }
}

/// Lends `work` the path of a temp beside `out`, and deletes what is left there
/// once it returns.
pub fn with_tmp<T>(out: &Path, work: impl FnOnce(&Path) -> T) -> T {
    let tmp = unique_tmp(out);
    let done = work(&tmp);
    let _ = std::fs::remove_file(&tmp);
    done
}

/// Has `write` fill a temp, then moves it onto `out`, so nobody reads `out` half
/// written. Its folder is made first. Whether it landed: a `write` that answers
/// false, or writes nothing, leaves `out` as it was.
pub fn publish(out: &Path, write: impl FnOnce(&Path) -> bool) -> bool {
    if let Some(dir) = out.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    with_tmp(out, |tmp| write(tmp) && std::fs::rename(tmp, out).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_temp_keeps_the_extension_the_encoder_reads_the_format_from() {
        let tmp = unique_tmp(Path::new("/cache/sheet.webp"));

        assert_eq!(tmp.extension().unwrap(), "webp");
        assert_eq!(tmp.parent().unwrap(), Path::new("/cache"));
    }

    #[test]
    fn two_writers_of_one_path_are_given_two_temps() {
        let out = Path::new("/cache/sheet.jpg");

        let (first, second) = (unique_tmp(out), unique_tmp(out));

        assert_ne!(first, second);
    }

    #[test]
    fn a_temp_that_cannot_be_moved_is_not_left_behind() {
        let dir = kroma_testing::temp_dir("tmp-file");
        let tmp = dir.path().join("cue.vtt.part");
        std::fs::write(&tmp, b"WEBVTT").unwrap();

        let landed = finalize(&tmp, &dir.path().join("gone").join("cue.vtt"));

        assert!(!landed);
        assert!(!tmp.exists());
    }

    #[test]
    fn a_file_is_published_once_it_is_whole_and_only_then() {
        let dir = kroma_testing::temp_dir("tmp-publish");
        let out = dir.path().join("made/for/it/cue.vtt");
        let fill = |tmp: &Path, text: &str| std::fs::write(tmp, text).is_ok() && !out.exists();

        let whole = publish(&out, |tmp| fill(tmp, "WEBVTT"));
        let half = publish(&out, |tmp| fill(tmp, "WEB"));
        let nothing = publish(&out, |_| true);

        assert_eq!((whole, half, nothing), (true, false, false));
        assert_eq!(std::fs::read(&out).unwrap(), b"WEBVTT");
        assert_eq!(std::fs::read_dir(out.parent().unwrap()).unwrap().count(), 1);
    }
}
