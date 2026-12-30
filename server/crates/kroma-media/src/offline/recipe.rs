use std::ffi::OsString;
use std::path::PathBuf;
use std::time::Duration;

use kroma_primitives::language::three_letter_code;

use super::audio::Audio;
use super::light;
use crate::VideoEngine;
use crate::ffmpeg_gate::Footprint;
use crate::hls::{Light, LightCodec, Pipeline};
use crate::input;

const TRAILER: [&str; 7] = [
    "-dn",
    "-map_chapters",
    "-1",
    "-movflags",
    "frag_keyframe+default_base_moof+delay_moov",
    "-f",
    "mp4",
];

const SUBTITLE_CLOCK: &str = "1:240000";

/// What happens to the picture.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Video {
    /// Copied as it is; `hevc` tags it `hvc1`, without which Apple's decoders
    /// play the sound alone.
    Copy { hevc: bool },
    /// Re-encoded to 8-bit H.264 on this pipeline.
    Reencode(Pipeline),
    /// Taken from the small picture made at this path ([`super::small`]).
    Small(PathBuf),
    /// Made light on the video chip, while it is downloaded.
    Light(Light),
}

/// A text subtitle the download carries as a track of its own, so the phone's
/// player lists it and can draw it where the app cannot, in picture in picture.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Subtitle {
    /// The source's own subtitle stream, by its subtitle-relative index.
    Stream {
        index: usize,
        language: Option<String>,
        /// Where its WebVTT is once it was read out of the source.
        webvtt: PathBuf,
    },
    /// A WebVTT file, tagged with its language where one is known.
    File {
        path: PathBuf,
        language: Option<String>,
    },
}

impl Subtitle {
    fn token(&self) -> String {
        match self {
            Self::Stream { index, .. } => format!("Stream({index})"),
            Self::File { path, language } => {
                format!("File {{ path: {path:?}, language: {language:?} }}")
            }
        }
    }
}

/// One download, as the ffmpeg that makes it: a fragmented MP4 of the first
/// picture, the audio the caller chose and the text subtitles, in that order.
#[derive(Clone, Debug)]
pub struct Recipe {
    pub input: PathBuf,
    pub video: Video,
    pub audio: Audio,
    /// Written as `mov_text` tracks in this order.
    pub subtitles: Vec<Subtitle>,
    /// The title's length, which turns the encoder's position into progress.
    pub duration_ms: Option<u64>,
    /// What the pass holds in memory, weighed before it may start.
    pub footprint: Footprint,
    pub engine: VideoEngine,
}

impl Recipe {
    /// Every argument up to the output, which the caller appends.
    pub fn args(&self) -> Vec<OsString> {
        let before = match &self.video {
            Video::Reencode(pipeline) => words(&pipeline.accel.input_args(pipeline.effort)),
            Video::Light(light) => light.input_args().into_iter().map(OsString::from).collect(),
            Video::Copy { .. } | Video::Small(_) => Vec::new(),
        };
        let beside = match &self.video {
            Video::Small(picture) => {
                [&words(&["-seek_timestamp", "1"])[..], &input::file(picture)].concat()
            }
            Video::Copy { .. } | Video::Reencode(_) | Video::Light(_) => Vec::new(),
        };
        self.reading(before, beside)
    }

    /// [`Self::args`] of a pass that is written its picture, made light already, on
    /// the clock of the film.
    pub(super) fn joining_args(&self) -> Vec<OsString> {
        let hevc = self.light_codec() == Some(LightCodec::Hevc.name());
        let copied = Self {
            video: Video::Copy { hevc },
            ..self.clone()
        };
        copied.reading(words(&["-copyts"]), input::written_to_it("mp4").to_vec())
    }

    // `before` goes before the film, and `beside` is an input of the picture's own.
    fn reading(&self, before: Vec<OsString>, beside: Vec<OsString>) -> Vec<OsString> {
        let subtitles = self.subtitle_files();
        let picture = if beside.is_empty() { 0 } else { 1 + self.subtitle_files().count() };
        let mut args = words(&["-v", "error", "-nostdin"]);
        args.extend(before);
        args.extend(input::file(&self.input));
        args.extend(subtitles.flat_map(|path| input::file_as(Some("webvtt"), path)));
        args.extend(beside);
        args.extend(["-map".into(), format!("{picture}:v:0").into()]);
        args.extend(self.picture().into_iter().map(OsString::from));
        args.extend(self.audio.args().into_iter().map(OsString::from));
        args.extend(self.subtitle_tracks().into_iter().map(OsString::from));
        args.extend(words(&TRAILER));
        args
    }

    /// The same download without its subtitle tracks, or None where it carries
    /// none.
    pub fn without_subtitles(&self) -> Option<Self> {
        if self.subtitles.is_empty() {
            return None;
        }
        Some(Self {
            subtitles: Vec::new(),
            ..self.clone()
        })
    }

    /// The same download with the re-encode taken off the device, or None where
    /// nothing runs on one. A light picture keeps its encoder, for it to stay what
    /// the client was told, and only its source is decoded by the CPU.
    pub fn in_software(&self) -> Option<Self> {
        let video = match &self.video {
            Video::Reencode(pipeline) => Video::Reencode(pipeline.in_software()?),
            Video::Light(light) => Video::Light(light.read_by_the_cpu()?),
            Video::Copy { .. } | Video::Small(_) => return None,
        };
        Some(Self {
            video,
            ..self.clone()
        })
    }

    /// About what the download weighs, where that is decided beforehand.
    pub fn weight(&self) -> Option<u64> {
        let Video::Light(light) = &self.video else {
            return None;
        };
        let film = Duration::from_millis(self.duration_ms?);
        Some(light::weight(light, film, self.audio.count()))
    }

    /// The codec of the picture it makes light, None for any other download.
    pub fn light_codec(&self) -> Option<&'static str> {
        match &self.video {
            Video::Light(light) => Some(light.codec().name()),
            Video::Copy { .. } | Video::Reencode(_) | Video::Small(_) => None,
        }
    }

    pub(super) fn token(&self) -> String {
        let video = match &self.video {
            Video::Copy { hevc: false } => "copy",
            Video::Copy { hevc: true } => "copy-hvc1",
            Video::Reencode(_) => "h264",
            Video::Small(_) => "small",
            Video::Light(light) => light.token(),
        };
        let audio = self.audio.args().join(" ");
        if self.subtitles.is_empty() {
            return format!("{video}|{audio}");
        }
        let subtitles: Vec<String> = self.subtitles.iter().map(Subtitle::token).collect();
        format!("{video}|{audio}|[{}]", subtitles.join(", "))
    }

    fn subtitle_files(&self) -> impl Iterator<Item = &PathBuf> {
        self.subtitles.iter().filter_map(|subtitle| match subtitle {
            Subtitle::File { path, .. } => Some(path),
            Subtitle::Stream { .. } => None,
        })
    }

    fn subtitle_tracks(&self) -> Vec<String> {
        if self.subtitles.is_empty() {
            return Vec::new();
        }
        let mut files = 0;
        let mut args = Vec::new();
        for (track, subtitle) in self.subtitles.iter().enumerate() {
            match subtitle {
                Subtitle::Stream { index, .. } => {
                    args.extend(["-map".to_owned(), format!("0:s:{index}?")])
                }
                Subtitle::File { language, .. } => {
                    files += 1;
                    args.extend(["-map".to_owned(), format!("{files}:s:0")]);
                    args.extend(language_of(track, language.as_deref()));
                }
            }
        }
        args.extend(["-c:s", "mov_text", "-disposition:s", "0"].map(str::to_owned));
        args.extend(["-time_base:s", SUBTITLE_CLOCK].map(str::to_owned));
        args
    }

    fn picture(&self) -> Vec<String> {
        match &self.video {
            Video::Small(_) => ["-c:v", "copy"].map(str::to_owned).to_vec(),
            Video::Copy { hevc } => {
                let tag: &[&str] = if *hevc { &["-tag:v", "hvc1"] } else { &[] };
                ["-c:v", "copy"]
                    .iter()
                    .chain(tag)
                    .map(|w| (*w).to_owned())
                    .collect()
            }
            Video::Light(light) => light.output_args(None),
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

fn language_of(track: usize, language: Option<&str>) -> Vec<String> {
    language
        .and_then(three_letter_code)
        .map(|code| vec![format!("-metadata:s:s:{track}"), format!("language={code}")])
        .unwrap_or_default()
}

fn words(list: &[&str]) -> Vec<OsString> {
    list.iter().map(OsString::from).collect()
}
