use std::ffi::OsString;
use std::fmt::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::Duration;

use kroma_module_wire::VideoStream;

use super::{Desk, Film, Scene};
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_aside, Broken, Terms};
use crate::{input, page_cache};

const LONGEST: Duration = Duration::from_secs(600);
const PICTURES_BETWEEN_KEYS: &str = "240";
const PICTURE_ALONE: [&str; 6] = [
    "-map_metadata",
    "-1",
    "-map_chapters",
    "-1",
    "-write_tmcd",
    "0",
];
/// Added to a `scale` of a film in high dynamic range, which it makes ordinary.
pub(crate) const TO_SDR: &str = ":out_primaries=bt709:out_transfer=bt709:out_color_matrix=bt709:out_range=tv";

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
        settings: &[
            "-pix_fmt",
            "yuv420p10le",
            "-preset",
            "9",
            "-crf",
            "48",
            "-svtav1-params",
            "lp=2",
        ],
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
            "faster",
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

    pub(super) fn encode(self, desk: &Desk, scene: Scene, out: &Path) -> Result<(), Broken> {
        let part = desk.scratch.join("part");
        let mut cmd = Command::new("ffmpeg");
        cmd.args(self.args(desk.film, scene)).arg(&part);
        ffmpeg_gate::behind_playback(&mut cmd);
        let _read = page_cache::release_while_reading(&desk.film.input);
        let terms = Terms {
            within: LONGEST,
            need: Footprint::encoding_av1(desk.film.video.as_ref()),
            stop: desk.stop,
        };
        run_aside(cmd, &terms)?;
        Ok(std::fs::rename(part, out)?)
    }

    fn args(self, film: &Film, scene: Scene) -> Vec<OsString> {
        let mut args = words(&["-y", "-v", "error", "-nostdin"]);
        args.extend(words(&["-ss", &format!("{:.3}", scene.start)]));
        args.extend(words(&["-t", &format!("{:.3}", scene.lasts)]));
        args.extend(input::file(&film.input));
        args.extend(words(&["-map", "0:v:0", "-vf"]));
        args.push(self.scale(film.video.as_ref()).into());
        args.extend(words(&["-c:v", self.encoder]));
        args.extend(words(self.settings));
        args.extend(words(&PICTURE_ALONE));
        args.extend(words(&["-g", PICTURES_BETWEEN_KEYS, "-f", "mp4"]));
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

/// Joins `pieces`, scenes of one format and the seconds each lasts, into `out` in
/// that order. Each starts when its own sound does, whatever the length of the
/// last picture before it.
pub(super) fn join(pieces: &[(PathBuf, f64)], desk: &Desk, out: &Path) -> Result<(), Broken> {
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
    run_aside(cmd, &terms).map(drop)
}

fn listed(pieces: &[(PathBuf, f64)]) -> String {
    let mut list = "ffconcat version 1.0\n".to_owned();
    for (piece, lasts) in pieces {
        let name = piece.file_name().unwrap_or_default().to_string_lossy();
        let _ = writeln!(list, "file '{name}'\nduration {lasts:.3}");
    }
    list
}

fn encoders() -> String {
    let listed = Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .output();
    let listed = listed.map(|listed| listed.stdout).unwrap_or_default();
    String::from_utf8_lossy(&listed).into_owned()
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
            sound: None,
        }
    }

    fn hdr() -> VideoStream {
        VideoStream {
            hdr: true,
            ..VideoStream::default()
        }
    }

    fn spelled(format: Format, film: &Film) -> String {
        let scene = Scene {
            start: 61.5,
            lasts: 11.25,
        };
        let args = format.args(film, scene);
        args.join(std::ffi::OsStr::new(" ")).into_string().unwrap()
    }

    #[test]
    fn a_scene_is_written_for_as_long_as_it_lasts_without_its_sound() {
        let args = spelled(Format::AV1, &film(None));

        assert!(args.contains("-ss 61.500 -t 11.250 "), "{args}");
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
    fn av1_works_on_few_pictures_at_once_to_leave_the_server_its_memory() {
        let args = spelled(Format::AV1, &film(None));

        assert!(args.contains(" -svtav1-params lp=2 "), "{args}");
    }

    #[test]
    fn only_an_hdr_film_has_its_colours_brought_to_what_every_screen_shows() {
        let bright = spelled(Format::H264, &film(Some(hdr())));
        let plain = spelled(Format::H264, &film(Some(VideoStream::default())));

        assert!(bright.contains(TO_SDR), "{bright}");
        assert!(!plain.contains("out_transfer"), "{plain}");
    }

    #[test]
    fn the_pieces_are_joined_in_the_order_they_are_given_each_for_its_own_time() {
        let pieces = [("/w/1.mp4", 9.5), ("/w/0.mp4", 12.0)];
        let pieces = pieces.map(|(piece, lasts)| (PathBuf::from(piece), lasts));

        assert_eq!(
            listed(&pieces),
            "ffconcat version 1.0\nfile '1.mp4'\nduration 9.500\nfile '0.mp4'\nduration 12.000\n"
        );
    }
}
