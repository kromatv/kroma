//! The demo library as REAL files, written with ffmpeg into
//! `<data>/demo-media` and then scanned like any other library.
//!
//! The rows [`super::demo_data`] seeds have no bytes behind them, so on a server
//! with nothing configured — a fresh clone, a first install, CI — nothing that
//! reads a file works: no playback, no transcode, no storyboard, no subtitle
//! extraction. That is most of what a first look wants to try.
//!
//! Written rather than shipped: video cannot live in the repo, and a download
//! would need a network and someone else's licence. ffmpeg is already required
//! for a real library, so the frames are generated here (a test pattern and a
//! tone) and belong to nobody.
//!
//! Each title is named the way a release is named and carries a shape the player
//! branches on, so what a first look exercises is the real path: 10-bit HDR HEVC,
//! plain h264, and two audio languages with an embedded subtitle track.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use tracing::{info, warn};

use crate::infra::or_warn::OrWarn as _;

mod ffmpeg_args;

/// What a generated title looks like to a player.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Shape {
    /// h264 8-bit, one English AAC track. The direct-play case.
    Plain,
    /// HEVC 10-bit with BT.2020/PQ signalling. The HDR + transcode case.
    Hdr,
    /// h264 with English and French audio plus an embedded subtitle track. The
    /// track-picker case.
    Tracks,
}

/// One file to write, at `rel` under the demo root.
#[derive(Debug, Clone)]
pub struct Title {
    pub rel: &'static str,
    pub shape: Shape,
    pub size: &'static str,
}

/// The library: four films and four episodes, the same titles
/// [`super::demo_data`] names, so the two seeds tell one story.
pub fn plan() -> Vec<Title> {
    vec![
        Title {
            rel: "movies/Blade Runner 2049 (2017)/Blade Runner 2049 (2017) 2160p BluRay x265 10bit HDR-DEMO.mkv",
            shape: Shape::Hdr,
            size: "1920x1080",
        },
        Title {
            rel: "movies/Dune Part Two (2024)/Dune.Part.Two.2024.1080p.WEB-DL.x264-DEMO.mkv",
            shape: Shape::Tracks,
            size: "1280x720",
        },
        Title {
            rel: "movies/The Matrix (1999)/The.Matrix.1999.1080p.BluRay.x264-DEMO.mp4",
            shape: Shape::Plain,
            size: "1280x720",
        },
        Title {
            rel: "movies/Spirited Away (2001)/Spirited Away (2001) 1080p BluRay x264-DEMO.mkv",
            shape: Shape::Tracks,
            size: "1280x720",
        },
        Title {
            rel: "shows/Planet Earth II/Season 01/Planet Earth II - S01E01 - Islands [2160p HDR].mkv",
            shape: Shape::Hdr,
            size: "1920x1080",
        },
        Title {
            rel: "shows/Planet Earth II/Season 01/Planet Earth II - S01E02 - Mountains [2160p HDR].mkv",
            shape: Shape::Plain,
            size: "1280x720",
        },
        Title {
            rel: "shows/The Office/Season 02/The Office - S02E01 - The Dundies [1080p x264].mp4",
            shape: Shape::Plain,
            size: "1280x720",
        },
        Title {
            rel: "shows/The Office/Season 02/The Office - S02E02 - Sexual Harassment [1080p x264].mkv",
            shape: Shape::Tracks,
            size: "1280x720",
        },
    ]
}

/// `(movies, shows)` roots under `data_dir`, which is what a library definition
/// points at.
pub fn roots(data_dir: &Path) -> (PathBuf, PathBuf) {
    let base = data_dir.join("demo-media");
    (base.join("movies"), base.join("shows"))
}

/// Write whatever the plan is missing, and answer whether the library is there.
///
/// Idempotent and cheap to call: a title already on disk is left alone, so a
/// restart costs a handful of `stat`s. `false` means nothing was written and the
/// caller should fall back to the row-only seed — no ffmpeg, or every write
/// failed.
pub fn ensure(data_dir: &Path) -> bool {
    write_missing(&data_dir.join("demo-media"), &plan())
}

fn write_missing(base: &Path, plan: &[Title]) -> bool {
    let is_there = |title: &Title| base.join(title.rel).is_file();
    let missing: Vec<&Title> = plan.iter().filter(|title| !is_there(title)).collect();
    if missing.is_empty() {
        return true;
    }
    if !ffmpeg_available() {
        warn!("no ffmpeg on PATH: the demo library stays row-only (nothing will play)");
        return false;
    }
    info!(titles = missing.len(), path = %base.display(), "writing the demo library");
    for title in missing {
        write(title, &base.join(title.rel)).or_warn(format_args!("could not write {}", title.rel));
    }
    let present = plan.iter().filter(|title| is_there(title)).count();
    if present > 0 {
        info!(present, total = plan.len(), "demo library ready");
        return true;
    }
    // Leaving the empty folders behind would read as a configured library
    // with nothing in it, which is how an unmounted share looks: the scan
    // would hold the index and the row-only seed would never run.
    let _ = std::fs::remove_dir_all(base);
    warn!("no demo title could be written; falling back to the row-only demo");
    false
}

fn ffmpeg_available() -> bool {
    run(&["-version".into()]).is_ok()
}

fn write(title: &Title, out: &Path) -> anyhow::Result<()> {
    std::fs::create_dir_all(out.parent().unwrap_or(out))?;
    let tmp = partial(out);
    let written = encode(title, &tmp).and_then(|()| Ok(std::fs::rename(&tmp, out)?));
    let _ = std::fs::remove_file(&tmp);
    written
}

// HEVC is attempted first for an HDR title and falls back to h264: a
// distribution build without libx265 is common, and a demo file that exists
// beats one that matches the name exactly.
fn encode(title: &Title, tmp: &Path) -> anyhow::Result<()> {
    let plain = || run(&ffmpeg_args::plain(title.size, tmp));
    match title.shape {
        Shape::Hdr => run(&ffmpeg_args::hdr(title.size, tmp)).or_else(|_| plain()),
        Shape::Plain => plain(),
        Shape::Tracks => {
            let srt = tmp.with_extension("srt");
            std::fs::write(&srt, CUES)?;
            let encoded = run(&ffmpeg_args::tracks(title.size, &srt, tmp));
            let _ = std::fs::remove_file(&srt);
            encoded
        }
    }
}

// A half-written file must not be scanned, and ffmpeg picks its muxer from the
// EXTENSION: the marker goes in front of the name, never over its suffix.
fn partial(out: &Path) -> PathBuf {
    let name = out
        .file_name()
        .map_or_else(|| ".part".into(), |n| n.to_string_lossy().into_owned());
    out.with_file_name(format!(".part-{name}"))
}

fn run(args: &[OsString]) -> anyhow::Result<()> {
    let ran = Command::new("ffmpeg")
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()?;
    anyhow::ensure!(ran.success(), "ffmpeg exited with {ran}");
    Ok(())
}

const CUES: &str = "1\n00:00:01,000 --> 00:00:05,000\nA demo subtitle track.\n\n\
2\n00:00:06,000 --> 00:00:11,000\nSecond cue, so the timing is visible.\n";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_title_lands_in_a_library_and_reads_as_a_release() {
        let plan = plan();
        assert_eq!(plan.len(), 8);
        for t in &plan {
            assert!(
                t.rel.starts_with("movies/") || t.rel.starts_with("shows/"),
                "{} is in neither library",
                t.rel
            );
            assert!(
                t.rel.ends_with(".mkv") || t.rel.ends_with(".mp4"),
                "{} is not a container the scan walks",
                t.rel
            );
        }
        let episodes: Vec<&Title> = plan
            .iter()
            .filter(|t| t.rel.starts_with("shows/"))
            .collect();
        assert_eq!(episodes.len(), 4);
        for e in episodes {
            assert!(
                e.rel.contains("S01E") || e.rel.contains("S02E"),
                "{} has no season/episode marker",
                e.rel
            );
            assert!(
                e.rel.contains("/Season "),
                "{} is not under a season folder",
                e.rel
            );
        }
    }

    #[test]
    fn the_shapes_a_player_branches_on_are_all_present() {
        let shapes: Vec<Shape> = plan().iter().map(|t| t.shape).collect();
        for want in [Shape::Plain, Shape::Hdr, Shape::Tracks] {
            assert!(
                shapes.contains(&want),
                "{want:?} is not in the demo library"
            );
        }
    }

    #[test]
    fn the_roots_are_the_two_the_libraries_point_at() {
        let (movies, shows) = roots(Path::new("/data"));
        assert_eq!(movies, Path::new("/data/demo-media/movies"));
        assert_eq!(shows, Path::new("/data/demo-media/shows"));
        for t in plan() {
            let abs = Path::new("/data/demo-media").join(t.rel);
            assert!(
                abs.starts_with(&movies) || abs.starts_with(&shows),
                "{} escapes both roots",
                t.rel
            );
        }
    }

    #[test]
    fn the_partial_name_keeps_the_extension_ffmpeg_reads_the_muxer_from() {
        // ffmpeg cannot tell a container from `.part`, so the extension stays last.
        let tmp = partial(Path::new(
            "/data/demo-media/movies/A (2001)/A (2001) 1080p.mkv",
        ));
        assert_eq!(tmp.extension().unwrap(), "mkv");
        assert_eq!(tmp.file_name().unwrap(), ".part-A (2001) 1080p.mkv");
        assert_eq!(
            tmp.parent().unwrap(),
            Path::new("/data/demo-media/movies/A (2001)")
        );
    }

    #[test]
    fn a_library_already_on_disk_is_not_written_again() {
        let dir = kroma_testing::temp_dir("demo-media");
        let base = dir.path().join("demo-media");
        for t in plan() {
            let f = base.join(t.rel);
            std::fs::create_dir_all(f.parent().unwrap()).unwrap();
            std::fs::write(&f, b"not really a video").unwrap();
        }

        assert!(ensure(dir.path()));
    }

    #[test]
    fn a_title_ffmpeg_refuses_does_not_keep_the_others_from_being_written() {
        let dir = kroma_testing::temp_dir("demo-media-written");
        let title = |rel, shape, size| Title { rel, shape, size };
        let refused = title("movies/D.mp4", Shape::Plain, "no size");
        let plan = [
            title("movies/A.mkv", Shape::Hdr, "64x64"),
            title("movies/B.mp4", Shape::Plain, "64x64"),
            title("shows/C.mkv", Shape::Tracks, "64x64"),
            refused.clone(),
        ];

        let is_there = write_missing(dir.path(), &plan);
        let alone = dir.path().join("alone");
        let is_alone_there = write_missing(&alone, &[refused]);

        let written =
            |rel: &str| std::fs::metadata(dir.path().join(rel)).is_ok_and(|m| m.len() > 0);
        assert!(is_there && !is_alone_there && !alone.exists());
        assert_eq!(
            plan.map(|title| written(title.rel)),
            [true, true, true, false]
        );
        assert_eq!(
            std::fs::read_dir(dir.path().join("movies"))
                .unwrap()
                .count(),
            2
        );
    }

    #[test]
    fn the_cues_are_a_subtitle_file_a_muxer_accepts() {
        assert!(CUES.starts_with("1\n00:00:01,000 --> "), "{CUES}");
        assert_eq!(CUES.matches(" --> ").count(), 2);
    }
}
