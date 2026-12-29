//! The subtitles inside one input: its lines written out as WebVTT, and its
//! pictures given a stretch at a time.

mod lines;
mod opened;
pub mod pictures;
mod reading;

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

pub use reading::Reading;

use crate::input;
use crate::tmp_file::{finalize, unique_tmp};

const READ_BYTES_PER_SEC: u64 = 20 * 1024 * 1024;
const SHORTEST_BUDGET: u64 = 150;
const LONGEST_BUDGET: u64 = 7200;

/// Whether a normalised codec can become WebVTT. A picture subtitle (PGS,
/// VobSub, DVB) is a bitmap and never can.
pub fn is_text_codec(codec: &str) -> bool {
    matches!(
        codec,
        "subrip" | "srt" | "ass" | "ssa" | "mov_text" | "webvtt" | "vtt"
    )
}

/// The wall-clock budget one whole-file pass over `input` gets: its size at
/// 20 MB/s, held between 150 s and two hours. A text-subtitle demux is
/// bandwidth-bound, and a fixed ceiling times a 4K remux out and throws away
/// the partial output, so the next attempt reads it all again.
pub fn timeout_for(input: &str) -> Duration {
    let size = std::fs::metadata(input)
        .map(|m| m.len())
        .unwrap_or_default();
    Duration::from_secs((size / READ_BYTES_PER_SEC).clamp(SHORTEST_BUDGET, LONGEST_BUDGET))
}

/// Writes each of `tracks` (a subtitle-relative index and where its WebVTT goes)
/// out of `input`, in one ffmpeg pass so N tracks cost one read and not N. Each
/// output lands atomically, and the count is how many did. Blocking; run it on a
/// blocking thread.
pub fn extract_vtt(
    input: &str,
    tracks: &[(usize, PathBuf)],
    timeout: Duration,
    cancel: &dyn Fn() -> bool,
) -> Result<usize, String> {
    let demux = Demux {
        input,
        format: None,
        tracks,
    };
    extract_vtt_as(&demux, timeout, cancel)
}

/// The milliseconds of a WebVTT time, `[hh:]mm:ss.ttt`.
pub fn instant(clock: &str) -> Option<u64> {
    let (clock, thousandths) = clock.split_once('.')?;
    let seconds = clock.split(':').try_fold(0, |sum: u64, part| {
        sum.checked_mul(60)?.checked_add(part.parse().ok()?)
    })?;
    seconds.checked_mul(1000)?.checked_add(thousandths.parse().ok()?)
}

/// What one subtitle pass reads: the input, the format it is read as (`srt`,
/// `ass`, `webvtt`, so a file's text cannot make ffmpeg read it as anything
/// else; `None` lets ffmpeg probe it), and each track with where its WebVTT
/// goes.
pub struct Demux<'a> {
    pub input: &'a str,
    pub format: Option<&'a str>,
    pub tracks: &'a [(usize, PathBuf)],
}

/// [`extract_vtt`] for a [`Demux`] that may name the format its input is read as.
pub fn extract_vtt_as(
    demux: &Demux<'_>,
    timeout: Duration,
    cancel: &dyn Fn() -> bool,
) -> Result<usize, String> {
    let Some((_, first)) = demux.tracks.first() else {
        return Ok(0);
    };
    make_its_folder(first)?;
    let tmps: Vec<PathBuf> = demux.tracks.iter().map(|(_, out)| unique_tmp(out)).collect();
    let _released = crate::page_cache::release_while_reading(Path::new(demux.input));
    let outcome = crate::ffmpeg_run::run_capturing_cancellable(
        pass(input::file_as(demux.format, demux.input), demux.tracks, &tmps),
        timeout,
        crate::ffmpeg_gate::Footprint::LIGHT,
        cancel,
    );
    if outcome.is_err() {
        tmps.iter().for_each(|tmp| drop(std::fs::remove_file(tmp)));
    }
    outcome.map(|()| landed(demux.tracks, &tmps))
}

fn landed(tracks: &[(usize, PathBuf)], tmps: &[PathBuf]) -> usize {
    let written = tracks.iter().zip(tmps).filter(|((_, out), tmp)| {
        let landed = wrote_anything(tmp) && finalize(tmp, out);
        if !landed {
            let _ = std::fs::remove_file(tmp);
        }
        landed
    });
    written.count()
}

// Text-subtitle decode is trivial; the cost is the demux read, so one thread
// keeps this from competing with a live remux for cores.
fn pass(source: Vec<OsString>, tracks: &[(usize, PathBuf)], tmps: &[PathBuf]) -> Command {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin", "-threads", "1", "-y"]);
    cmd.args(source);
    for ((track, _), tmp) in tracks.iter().zip(tmps) {
        cmd.arg("-map").arg(format!("0:s:{track}"));
        cmd.args(["-f", "webvtt"]).arg(tmp);
    }
    cmd
}

pub(crate) fn make_its_folder(out: &Path) -> Result<(), String> {
    let dir = out.parent().unwrap_or(out);
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("could not create the subtitle output dir: {e}"))
}

fn wrote_anything(vtt: &Path) -> bool {
    std::fs::metadata(vtt).is_ok_and(|m| m.len() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn worded(cmd: &Command) -> Vec<String> {
        cmd.get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect()
    }

    #[test]
    fn a_picture_subtitle_is_never_offered_as_text() {
        let text = ["subrip", "ass", "mov_text", "webvtt"].map(is_text_codec);
        let picture =
            ["pgs", "hdmv_pgs_subtitle", "dvd_subtitle", "dvb_subtitle"].map(is_text_codec);

        assert_eq!(text, [true; 4]);
        assert_eq!(picture, [false; 4]);
    }

    #[test]
    fn a_pass_over_a_whole_input_neither_seeks_nor_bounds_what_it_reads() {
        let tracks = [(2usize, PathBuf::from("/subs/a.vtt"))];

        let args = worded(&pass(
            input::file("/films/one.mkv").to_vec(),
            &tracks,
            &[PathBuf::from("/t")],
        ));

        assert!(!args.contains(&"-ss".to_string()));
        assert!(!args.contains(&"-to".to_string()));
        assert_eq!(args.last().unwrap(), "/t");
    }

    #[test]
    fn every_track_asked_for_is_mapped_into_the_one_read() {
        let tracks = [
            (0usize, PathBuf::from("/subs/a.vtt")),
            (4usize, PathBuf::from("/subs/b.vtt")),
        ];
        let tmps = [PathBuf::from("/a.part"), PathBuf::from("/b.part")];

        let args = worded(&pass(
            input::file("/films/one.mkv").to_vec(),
            &tracks,
            &tmps,
        ));

        assert_eq!(args.iter().filter(|a| *a == "-map").count(), 2, "{args:?}");
        assert!(args.contains(&"0:s:4".to_string()));
    }

    #[test]
    fn a_subtitle_file_read_as_its_format_names_the_demuxer_before_the_input() {
        let tracks = [(0usize, PathBuf::from("/subs/a.vtt"))];

        let args = worded(&pass(
            input::file_as(Some("srt"), "/s/a.srt"),
            &tracks,
            &[PathBuf::from("/t")],
        ));

        let format = args.iter().position(|a| a == "srt").unwrap();
        let input = args.iter().position(|a| a == "/s/a.srt").unwrap();
        assert_eq!(args[format - 1], "-f");
        assert!(format < input);
    }

    #[test]
    fn nothing_asked_for_spawns_nothing() {
        let ran = extract_vtt("/films/one.mkv", &[], Duration::ZERO, &|| false);

        assert_eq!(ran.unwrap(), 0);
    }

    #[test]
    fn a_budget_is_the_input_size_held_inside_the_band() {
        let dir = kroma_testing::temp_dir("subtitles-budget");
        let film = dir.path().join("film.mkv");
        std::fs::File::create(&film)
            .and_then(|film| film.set_len(200 * READ_BYTES_PER_SEC))
            .unwrap();

        let known = timeout_for(film.to_str().unwrap());
        let unknown = timeout_for("/films/nothing-here.mkv");

        assert_eq!(known, Duration::from_secs(200));
        assert_eq!(unknown, Duration::from_secs(SHORTEST_BUDGET));
    }

    #[test]
    fn a_track_with_no_cues_lands_nowhere_and_leaves_nothing_behind() {
        let dir = kroma_testing::temp_dir("subtitles-landed");
        let [worded, silent, worded_tmp, silent_tmp] =
            ["a.vtt", "b.vtt", "a.part", "b.part"].map(|name| dir.path().join(name));
        std::fs::write(&worded_tmp, "W").unwrap();
        std::fs::write(&silent_tmp, "").unwrap();

        let count = landed(
            &[(0, worded.clone()), (1, silent.clone())],
            &[worded_tmp, silent_tmp.clone()],
        );

        assert_eq!(count, 1);
        assert_eq!(std::fs::read(worded).unwrap(), b"W");
        assert!(!silent.exists() && !silent_tmp.exists());
    }

    #[test]
    fn a_time_is_read_with_its_hours_or_without() {
        assert_eq!(instant("01:02:03.004"), Some(3_723_004));
        assert_eq!(instant("02:03.004"), Some(123_004));
        assert_eq!(instant("02:03"), None);
    }
}
