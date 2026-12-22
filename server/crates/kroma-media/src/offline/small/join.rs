use std::fmt::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use super::piece;
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_timed, Broken, Terms};
use crate::input;

const LONGEST: Duration = Duration::from_secs(3600);

/// When the first of `file`'s streams starts, on the file's own clock. `None`
/// for a file that holds nothing.
pub(super) fn starts_at(file: &Path) -> Option<f64> {
    let printed = Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", "format=start_time"])
        .args(["-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .ok()?;
    String::from_utf8_lossy(&printed.stdout).trim().parse().ok()
}

/// Joins the `count` pieces in `work` into one file beside them, whose clock
/// starts at 0 where the source's stands at `source_starts_at`.
pub(super) fn join(
    (work, count): (&Path, u64),
    source_starts_at: f64,
    stop: &dyn Fn() -> bool,
) -> Result<PathBuf, Broken> {
    let pieces: Vec<(u64, f64)> = (0..count)
        .filter_map(|index| Some((index, starts_at(&piece::file(work, index))?)))
        .collect();
    let Some((_, first)) = pieces.first() else {
        return Err(Broken::Failed("the title has no picture".to_owned()));
    };
    let list = work.join("list");
    std::fs::write(&list, listed(&pieces)).map_err(|e| Broken::Failed(e.to_string()))?;
    let whole = work.join("whole");
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin", "-itsoffset"])
        .arg((first - source_starts_at).to_string())
        .args(input::file_as(Some("concat"), &list))
        .args(["-map", "0:v:0", "-c", "copy", "-f", "matroska"])
        .arg(&whole);
    ffmpeg_gate::behind_playback(&mut cmd);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::LIGHT,
        stop,
    };
    run_timed(cmd, &terms)?;
    Ok(whole)
}

fn listed(pieces: &[(u64, f64)]) -> String {
    let mut list = "ffconcat version 1.0\n".to_owned();
    for (at, (index, start)) in pieces.iter().enumerate() {
        let _ = writeln!(list, "file '{index:05}.mkv'");
        if let Some((_, next)) = pieces.get(at + 1) {
            let _ = writeln!(list, "duration {:.3}", next - start);
        }
    }
    list
}
