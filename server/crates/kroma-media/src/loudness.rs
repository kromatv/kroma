//! How loud a film is, as KV1 tells it out of the sound the film holds.

use std::path::Path;

use crate::ffmpeg_run::Cancel;
use crate::listening::read_last;

pub use kv1::Loudness;

/// How loud the sound number `track` of the film at `path` is. It is read behind
/// everything a viewer waits on, in one of the turns ffmpeg takes. A film KV1 does
/// not read is an error, and so is one `stop` calls off.
#[tracing::instrument(level = "trace", skip_all, name = "kv1::loudness")]
pub fn measure(path: &Path, track: usize, stop: Cancel<'_>) -> Result<Loudness, String> {
    read_last(path, track, (stop, |film| {
        let loudness = film.loudness(|| !stop()).map_err(|error| error.to_string())?;
        loudness.ok_or_else(|| "cancelled".to_owned())
    }))
}

#[cfg(test)]
mod tests {
    use std::process::Command;

    use kroma_testing::{temp_dir, TempDir};

    use super::*;
    use crate::input;

    fn film(sound: &str) -> TempDir {
        let dir = temp_dir("loudness");
        let made = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin"])
            .args(input::generated("testsrc=size=64x36:rate=25:duration=4"))
            .args(input::generated("sine=frequency=1000:duration=4:sample_rate=48000"))
            .args(["-c:v", "libx264", "-g", "25", "-c:a", sound])
            .arg(dir.path().join("film.mkv"))
            .status();
        assert!(made.is_ok_and(|status| status.success()));
        dir
    }

    #[test]
    fn a_film_tells_how_loud_it_is() {
        let dir = film("ac3");

        let loudness = measure(&dir.path().join("film.mkv"), 0, &|| false).expect("a film of ours");

        assert!((loudness.all - -21.1).abs() < 0.2, "{loudness:?}");
    }

    #[test]
    fn a_film_without_an_index_is_gone_through_before_it_is_measured() {
        let dir = film("ac3");
        let unindexed = crate::test_support::unindexed(&dir.path().join("film.mkv"));

        assert!(measure(&unindexed, 0, &|| false).is_ok());
    }

    #[test]
    fn a_film_kv1_does_not_read_or_that_is_called_off_is_not_measured() {
        let (read, unread) = (film("ac3"), film("pcm_s16le"));
        let measured = |dir: &TempDir, stop: Cancel<'_>| {
            measure(&dir.path().join("film.mkv"), 0, stop).expect_err("nothing to tell")
        };

        assert_eq!(measured(&read, &|| true), "cancelled");
        assert!(measured(&unread, &|| false).contains("sound"));
    }
}
