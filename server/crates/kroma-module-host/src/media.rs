//! The core's media tools, run by the host on the files a module holds.

use std::path::Path;

pub use kroma_primitives::pcm::{Pcm, SampleFormat};

use crate::outside::{DecodeSpec, outside};

/// Decode audio track `track` of `source` into raw `pcm` at `destination`, with
/// the core's ffmpeg under its budget, and answer the bytes written. Needs
/// `"media": ["decode"]` under `permissions`. The host refuses a `source` outside
/// the folders this module holds or inside one it may write, and a `destination`
/// outside the ones it may write.
pub fn decode_audio(
    source: &Path,
    track: u32,
    pcm: Pcm,
    destination: &Path,
) -> Result<u64, String> {
    outside()?.decode_audio(DecodeSpec {
        source: source.to_string_lossy().into_owned(),
        track,
        pcm,
        destination: destination.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPEECH: Pcm = Pcm {
        sample_rate: 8_000,
        channels: 1,
        format: SampleFormat::S16le,
    };

    #[test]
    fn an_audio_track_is_decoded_to_the_samples_asked_for() {
        let dir = kroma_testing::temp_dir("media-decode");
        let clip = kroma_testing::clip(dir.path());
        let samples = dir.path().join("speech.pcm");

        let written = decode_audio(&clip, 0, SPEECH, &samples).unwrap();

        let seconds = written as f64 / f64::from(SPEECH.sample_rate * 2);
        assert_eq!(written, std::fs::metadata(&samples).unwrap().len());
        assert!((4.5..5.5).contains(&seconds), "{seconds} s");
    }

    #[test]
    fn a_track_that_is_not_there_leaves_no_file_behind() {
        let dir = kroma_testing::temp_dir("media-no-track");
        let clip = kroma_testing::clip(dir.path());
        let samples = dir.path().join("speech.pcm");

        let refused = decode_audio(&clip, 7, SPEECH, &samples).unwrap_err();

        assert!(!refused.is_empty());
        assert!(!samples.exists());
    }
}
