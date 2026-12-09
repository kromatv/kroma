use std::ffi::OsString;
use std::path::PathBuf;

use crate::ffmpeg_gate::Footprint;
use crate::hls::Pipeline;
use crate::input;

const TRAILER: [&str; 7] = [
    "-dn",
    "-map_chapters",
    "-1",
    "-movflags",
    "frag_keyframe+default_base_moof",
    "-f",
    "mp4",
];

/// What happens to the picture.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Video {
    /// Copied as it is; `hevc` tags it `hvc1`, without which Apple's decoders
    /// play the sound alone.
    Copy { hevc: bool },
    /// Re-encoded to 8-bit H.264 on this pipeline.
    Reencode(Pipeline),
}

/// One download, as the ffmpeg that makes it: a fragmented MP4 of the first
/// picture and the audio the caller chose.
#[derive(Clone, Debug)]
pub struct Recipe {
    pub input: PathBuf,
    pub video: Video,
    /// The `-map` and `-c:a` arguments that choose and convert the audio.
    pub audio: Vec<String>,
    /// The title's length, which turns the encoder's position into progress.
    pub duration_ms: Option<u64>,
    /// What the pass holds in memory, weighed before it may start.
    pub footprint: Footprint,
}

impl Recipe {
    /// Every argument up to the output, which the caller appends.
    pub fn args(&self) -> Vec<OsString> {
        let mut args = words(&["-v", "error", "-nostdin"]);
        if let Video::Reencode(pipeline) = self.video {
            args.extend(words(&pipeline.accel.input_args(pipeline.effort)));
        }
        args.extend(input::file(&self.input));
        args.extend(words(&["-map", "0:v:0"]));
        args.extend(self.picture().into_iter().map(OsString::from));
        args.extend(self.audio.iter().map(OsString::from));
        args.extend(words(&TRAILER));
        args
    }

    /// The same download with the re-encode taken off the device, or None where
    /// nothing runs on one.
    pub fn in_software(&self) -> Option<Self> {
        let Video::Reencode(pipeline) = self.video else {
            return None;
        };
        Some(Self {
            video: Video::Reencode(pipeline.in_software()?),
            ..self.clone()
        })
    }

    pub(super) fn token(&self) -> String {
        let video = match self.video {
            Video::Copy { hevc: false } => "copy",
            Video::Copy { hevc: true } => "copy-hvc1",
            Video::Reencode(_) => "h264",
        };
        format!("{video}|{}", self.audio.join(" "))
    }

    fn picture(&self) -> Vec<String> {
        match self.video {
            Video::Copy { hevc } => {
                let tag: &[&str] = if hevc { &["-tag:v", "hvc1"] } else { &[] };
                ["-c:v", "copy"]
                    .iter()
                    .chain(tag)
                    .map(|w| (*w).to_owned())
                    .collect()
            }
            Video::Reencode(pipeline) => {
                let filter = pipeline.accel.video_filter(None, pipeline.effort);
                let filter = filter.into_iter().flat_map(|f| ["-vf".to_owned(), f]);
                let encoder = pipeline.accel.encoder_args(pipeline.effort);
                filter
                    .chain(encoder.into_iter().map(str::to_owned))
                    .collect()
            }
        }
    }
}

fn words(list: &[&str]) -> Vec<OsString> {
    list.iter().map(OsString::from).collect()
}
