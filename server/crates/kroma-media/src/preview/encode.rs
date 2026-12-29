use std::ffi::OsString;
use std::fmt::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::Duration;

use kroma_module_wire::VideoStream;

use super::{Desk, Film, SHOT};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_timed, Broken, Terms};
use crate::{input, page_cache};

const LONGEST: Duration = Duration::from_secs(600);
const ONE_KEYFRAME_A_SHOT: &str = "240";
const PICTURE_ALONE: [&str; 6] = [
    "-map_metadata",
    "-1",
    "-map_chapters",
    "-1",
    "-write_tmcd",
    "0",
];
const TO_SDR: &str = ":out_primaries=bt709:out_transfer=bt709:out_color_matrix=bt709:out_range=tv";

/// What a preview is encoded in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Format {
    /// Tells its file from the other format's.
    pub name: &'static str,
    encoder: &'static str,
    fits: (u32, u32),
    settings: &'static [&'static str],
}

impl Format {
    /// Half the weight of H.264, at a higher resolution.
    pub const AV1: Self = Self {
        name: "av1",
        encoder: "libsvtav1",
        fits: (1920, 1080),
        settings: &["-pix_fmt", "yuv420p10le", "-preset", "8", "-crf", "50"],
    };

    /// For the devices that cannot play AV1.
    pub const H264: Self = Self {
        name: "h264",
        encoder: "libx264",
        fits: (1280, 720),
        settings: &[
            "-pix_fmt",
            "yuv420p",
            "-profile:v",
            "high",
            "-preset",
            "medium",
            "-crf",
            "28",
        ],
    };

    /// The formats this server can write, H.264 first: every device plays it.
    pub fn offered() -> &'static [Self] {
        static OFFERED: OnceLock<Vec<Format>> = OnceLock::new();
        OFFERED.get_or_init(|| {
            let listed = encoders();
            let formats = [Self::H264, Self::AV1].into_iter();
            formats
                .filter(|format| listed.contains(&format!(" {} ", format.encoder)))
                .collect()
        })
    }

    pub(super) fn encode(self, desk: &Desk, start: f64, out: &Path) -> Result<(), Broken> {
        let part = desk.scratch.join("part");
        let mut cmd = Command::new("ffmpeg");
        cmd.args(self.args(desk.film, start)).arg(&part);
        ffmpeg_gate::behind_playback(&mut cmd);
        let _read = page_cache::release_while_reading(&desk.film.input);
        let terms = Terms {
            within: LONGEST,
            need: Footprint::encoding_av1(desk.film.video.as_ref()),
            stop: desk.stop,
        };
        run_timed(cmd, &terms)?;
        Ok(std::fs::rename(part, out)?)
    }

    fn args(self, film: &Film, start: f64) -> Vec<OsString> {
        let mut args = words(&["-y", "-v", "error", "-nostdin"]);
        args.extend(words(&["-ss", &format!("{start:.3}")]));
        args.extend(words(&["-t", &SHOT.as_secs().to_string()]));
        args.extend(input::file(&film.input));
        args.extend(words(&["-map", "0:v:0", "-vf"]));
        args.push(self.scale(film.video.as_ref()).into());
        args.extend(words(&["-c:v", self.encoder]));
        args.extend(words(self.settings));
        args.extend(words(&PICTURE_ALONE));
        args.extend(words(&["-g", ONE_KEYFRAME_A_SHOT, "-f", "mp4"]));
        args
    }

    fn scale(self, video: Option<&VideoStream>) -> String {
        let (width, height) = self.fits;
        let colours = match video {
            Some(video) if video.hdr => TO_SDR,
            _ => "",
        };
        format!(
            "scale='min({width},iw)':'min({height},ih)':force_original_aspect_ratio=decrease\
             :force_divisible_by=2{colours}"
        )
    }
}

/// Joins `pieces`, shots of one format, into `out` in that order.
pub(super) fn join(pieces: &[PathBuf], desk: &Desk, out: &Path) -> Result<(), Broken> {
    let list = desk.scratch.join("list");
    std::fs::write(&list, listed(pieces))?;
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin"])
        .args(input::file_as(Some("concat"), &list))
        .args(["-c", "copy", "-movflags", "+faststart", "-f", "mp4"])
        .arg(out);
    ffmpeg_gate::behind_playback(&mut cmd);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::LIGHT,
        stop: desk.stop,
    };
    run_timed(cmd, &terms).map(drop)
}

fn listed(pieces: &[PathBuf]) -> String {
    let mut list = "ffconcat version 1.0\n".to_owned();
    for name in pieces.iter().filter_map(|piece| piece.file_name()) {
        let _ = writeln!(list, "file '{}'", name.to_string_lossy());
    }
    list
}

fn encoders() -> String {
    let listed = Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .output();
    listed.map_or_else(
        |_| String::new(),
        |listed| String::from_utf8_lossy(&listed.stdout).into_owned(),
    )
}

fn words(list: &[&str]) -> Vec<OsString> {
    list.iter().map(OsString::from).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn film(video: Option<VideoStream>) -> Film {
        Film {
            input: PathBuf::from("/films/a.mkv"),
            duration: Duration::from_secs(7200),
            video,
        }
    }

    fn hdr() -> VideoStream {
        VideoStream {
            hdr: true,
            ..VideoStream::default()
        }
    }

    fn spelled(format: Format, film: &Film) -> String {
        let args = format.args(film, 61.5);
        args.join(std::ffi::OsStr::new(" ")).into_string().unwrap()
    }

    #[test]
    fn a_shot_is_three_seconds_of_picture_and_no_sound() {
        let args = spelled(Format::AV1, &film(None));

        assert!(args.contains("-ss 61.500 -t 3 "), "{args}");
        assert!(args.contains("-i /films/a.mkv -map 0:v:0 -vf "), "{args}");
        assert!(args.ends_with("-g 240 -f mp4"), "{args}");
    }

    #[test]
    fn av1_goes_up_to_1080p_and_h264_to_720p() {
        let [av1, h264] = [Format::AV1, Format::H264].map(|format| spelled(format, &film(None)));

        assert!(av1.contains("'min(1920,iw)':'min(1080,ih)'"), "{av1}");
        assert!(av1.contains("-c:v libsvtav1 -pix_fmt yuv420p10le"), "{av1}");
        assert!(h264.contains("'min(1280,iw)':'min(720,ih)'"), "{h264}");
        assert!(h264.contains("-c:v libx264 -pix_fmt yuv420p "), "{h264}");
    }

    #[test]
    fn only_an_hdr_film_has_its_colours_brought_to_what_every_screen_shows() {
        let bright = spelled(Format::H264, &film(Some(hdr())));
        let plain = spelled(Format::H264, &film(Some(VideoStream::default())));

        assert!(bright.contains(TO_SDR), "{bright}");
        assert!(!plain.contains("out_transfer"), "{plain}");
    }

    #[test]
    fn the_pieces_are_joined_in_the_order_they_are_given() {
        let pieces = [PathBuf::from("/w/1.mp4"), PathBuf::from("/w/0.mp4")];

        assert_eq!(
            listed(&pieces),
            "ffconcat version 1.0\nfile '1.mp4'\nfile '0.mp4'\n"
        );
    }
}
