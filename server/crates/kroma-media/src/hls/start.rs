//! Where a session's stream begins on the film's clock: the probe that guesses
//! it before ffmpeg runs, and the read of what ffmpeg wrote.

use std::path::Path;
use std::process::Output;
use std::sync::OnceLock;
use std::time::Duration;

use tokio::process::Command;
use tracing::info;

use crate::input;

const FIRST_FRAME_WAIT: Duration = Duration::from_secs(3);
const STEPS_BACK: [f64; 6] = [1.0, 2.0, 4.0, 8.0, 16.0, 32.0];
const PAST_THE_KEYFRAME: f64 = 0.005;
const FFMPEG_STEP_BACK: f64 = 3.0 / 23.0;
const SEEKS_BY_PTS: [&str; 5] = ["mov", "mxf", "nut", "dhav", "dvdvideo"];

/// The start a client adds its own clock to. The probe of the source guesses it
/// before ffmpeg has written anything; the first segment on disk settles it,
/// since ffmpeg's seek does not always land on the keyframe the probe's did.
pub(super) struct Start {
    probed: f64,
    written: OnceLock<f64>,
}

impl Start {
    pub(super) fn probed(secs: f64) -> Self {
        Self {
            probed: secs,
            written: OnceLock::new(),
        }
    }

    pub(super) fn settled(secs: f64) -> Self {
        Self {
            probed: secs,
            written: OnceLock::from(secs),
        }
    }

    pub(super) fn for_anchor(anchor: f64, secs: f64) -> Self {
        if seeks(anchor) {
            Self::probed(secs)
        } else {
            Self::settled(secs)
        }
    }

    pub(super) fn secs(&self) -> f64 {
        self.written.get().copied().unwrap_or(self.probed)
    }

    pub(super) async fn settle(&self, session: &str, dir: &Path) -> f64 {
        if let Some(secs) = self.written.get() {
            return *secs;
        }
        let Some(written) = first_frame(&dir.join("index.m3u8")).await else {
            return self.probed;
        };
        if (written - self.probed).abs() > 0.01 {
            info!(
                session,
                probed = self.probed,
                written,
                "the remux began elsewhere than probed"
            );
        }
        *self.written.get_or_init(|| written)
    }
}

/// Whether a remux from `anchor` seeks, rather than starting at the top of the
/// film, where nothing moves its start off zero.
pub fn seeks(anchor: f64) -> bool {
    anchor > 0.5
}

/// Where a remux asked for at an anchor begins on the film's clock, and the
/// second its `-ss` seeks to so that it begins there.
pub(super) struct Entry {
    pub(super) start: f64,
    pub(super) seek: f64,
}

struct Keyframe {
    secs: f64,
    whole: bool,
}

/// The keyframe the remux should start on for `anchor`, on the film's clock (the
/// file's timestamps less the one they begin at). The client takes it as
/// `baseSec` until [`first_frame`] can say where the remux really began. Falls
/// back to `anchor` itself where the container answers nothing.
///
/// Read as one frame FROM the anchor, not a scan of the window before it: the
/// demuxer's seek, counted like `-ss` from where the file's clock begins, is the
/// seek `-ss` will make, so the first frame handed back is the answer, and a scan
/// would demux every byte of that window instead. Where ffmpeg steps back before
/// it seeks, on a container that does not seek by presentation time holding
/// video that reorders frames, the seek it is handed carries that step.
///
/// A keyframe that does not decode on its own, an IDR picture leaning on
/// parameter sets sent before it, is passed over for one further back that does:
/// a player that starts decoding on it fails.
pub(super) async fn entry_before(input: &Path, anchor: f64) -> Entry {
    if !seeks(anchor) {
        return Entry {
            start: 0.0,
            seek: anchor,
        };
    }
    let (found, lead) = tokio::join!(keyframe(input, anchor), step_back(input));
    let start = found.as_ref().map_or(anchor, |found| found.secs);
    let unseekable = Entry {
        start,
        seek: anchor,
    };
    let entry = match found {
        Some(found) if !found.whole => whole_before(input, found.secs).await.unwrap_or(unseekable),
        _ => unseekable,
    };
    Entry {
        seek: entry.seek + lead,
        ..entry
    }
}

async fn step_back(input: &Path) -> f64 {
    let Ok(out) = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=format_name:stream=has_b_frames",
        ])
        .args(["-of", "default=nw=1"])
        .args(input::file(input))
        .output()
        .await
    else {
        return 0.0;
    };
    lead(&String::from_utf8_lossy(&out.stdout))
}

fn lead(probed: &str) -> f64 {
    let by_pts = values(probed, "format_name")
        .any(|names| names.split(',').any(|name| SEEKS_BY_PTS.contains(&name)));
    let reorders = values(probed, "has_b_frames")
        .any(|delay| delay.parse::<u32>().is_ok_and(|delay| delay > 0));
    if reorders && !by_pts {
        FFMPEG_STEP_BACK
    } else {
        0.0
    }
}

fn values<'a>(probed: &'a str, key: &'a str) -> impl Iterator<Item = &'a str> {
    probed
        .lines()
        .filter_map(move |line| Some(line.strip_prefix(key)?.strip_prefix('=')?.trim()))
}

async fn whole_before(input: &Path, broken: f64) -> Option<Entry> {
    for back in STEPS_BACK {
        let found = keyframe(input, (broken - back).max(0.0)).await?;
        if found.whole {
            return Some(Entry {
                start: found.secs,
                seek: found.secs + PAST_THE_KEYFRAME,
            });
        }
    }
    None
}

async fn keyframe(input: &Path, at: f64) -> Option<Keyframe> {
    let out = Command::new("ffprobe")
        .args(["-v", "error", "-err_detect", "explode"])
        .args(["-select_streams", "v:0", "-skip_frame", "nokey"])
        .arg("-read_intervals")
        .arg(format!("+{at:.3}%+#1"))
        .args([
            "-show_entries",
            "format=start_time:packet=pts_time:frame=pts_time",
        ])
        .args(["-of", "csv=p=1"])
        .args(input::file(input))
        .output()
        .await
        .ok()?;
    read(&out)
}

fn read(out: &Output) -> Option<Keyframe> {
    let probed = String::from_utf8_lossy(&out.stdout);
    let field = |section: &str| {
        probed.lines().find_map(|line| {
            let value = line.strip_prefix(section)?.strip_prefix(',')?;
            value.split(',').next()?.trim().parse::<f64>().ok()
        })
    };
    let frame = field("frame");
    Some(Keyframe {
        secs: frame.or(field("packet"))? - field("format").unwrap_or(0.0),
        whole: frame.is_some() && out.stderr.trim_ascii().is_empty(),
    })
}

/// The first video frame the session playlist at `playlist` holds, on the clock
/// ffmpeg wrote it on. `None` while no segment of it can be read.
pub async fn first_frame(playlist: &Path) -> Option<f64> {
    let out = tokio::time::timeout(
        FIRST_FRAME_WAIT,
        Command::new("ffprobe")
            .args(["-v", "error", "-live_start_index", "0"])
            .args(["-select_streams", "v:0", "-show_entries", "packet=pts_time"])
            .args(["-read_intervals", "%+#1"])
            .args(["-of", "csv=p=0"])
            .args(input::file(playlist))
            .kill_on_drop(true)
            .output(),
    )
    .await
    .ok()?
    .ok()?;
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .find_map(|line| line.trim().trim_end_matches(',').parse::<f64>().ok())
}

#[cfg(test)]
mod tests;
