//! Where a session's stream begins on the film's clock: the probe that guesses
//! it before ffmpeg runs, and the read of what ffmpeg wrote.

mod written;

use std::ffi::OsStr;
use std::path::Path;
use std::process::Output;
use std::sync::OnceLock;

use kv1::Showing;
use tokio::process::Command;
use tracing::info;

use crate::input;

use super::shelf::Shelf;

use written::first_shown;

const STEPS_BACK: [f64; 6] = [1.0, 2.0, 4.0, 8.0, 16.0, 32.0];
const PAST_THE_KEYFRAME: f64 = 0.005;
const FFMPEG_STEP_BACK: f64 = 3.0 / 23.0;
const SEEKS_BY_PTS: [&str; 5] = ["mov", "mxf", "nut", "dhav", "dvdvideo"];
const NAMED_AS_MOV: [&str; 3] = ["mp4", "m4v", "mov"];

/// The start a client adds its own clock to. The probe of the source guesses it
/// before ffmpeg has written anything; the first segment on disk settles it,
/// since ffmpeg's seek does not always land on the keyframe the probe's did.
pub(super) struct Start {
    probed: f64,
    written: OnceLock<f64>,
    // Where the clock of what is served begins, if it is not with the first picture.
    clock: Option<f64>,
}

impl Start {
    pub(super) fn probed(secs: f64) -> Self {
        Self {
            probed: secs,
            written: OnceLock::new(),
            clock: None,
        }
    }

    pub(super) fn settled(secs: f64) -> Self {
        Self {
            probed: secs,
            written: OnceLock::from(secs),
            clock: None,
        }
    }

    pub(super) fn read_here(showing: &Showing) -> Self {
        Self {
            clock: Some(showing.clock()),
            ..Self::settled(showing.start())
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

    /// What a player adds its own clock to.
    pub(super) fn clock(&self) -> f64 {
        self.clock.unwrap_or_else(|| self.secs())
    }

    pub(super) async fn settle(&self, session: &str, shelf: &Shelf) -> f64 {
        if self.written.get().is_some() {
            return self.clock();
        }
        let written = first_shown(shelf).await;
        written.map_or(self.probed, |secs| self.keep(session, secs))
    }

    fn keep(&self, session: &str, written: f64) -> f64 {
        if (written - self.probed).abs() > 0.01 {
            info!(%session, probed = %self.probed, %written, "the remux began elsewhere than probed");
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
/// `baseSec` until [`first_shown`] can say where the remux really began. Falls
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

/// The seek [`entry_before`] most likely asks for, told by the name of the file
/// before anything has read it.
pub(super) fn likely_seek(input: &Path, anchor: f64) -> f64 {
    let by_pts = input
        .extension()
        .and_then(OsStr::to_str)
        .is_some_and(|named| NAMED_AS_MOV.iter().any(|mov| named.eq_ignore_ascii_case(mov)));
    if by_pts || !seeks(anchor) {
        anchor
    } else {
        anchor + FFMPEG_STEP_BACK
    }
}

async fn step_back(input: &Path) -> f64 {
    let said = Command::new("ffprobe")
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
        .map(|out| out.stdout)
        .unwrap_or_default();
    lead(&String::from_utf8_lossy(&said))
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
    let mut steps = STEPS_BACK.iter();
    loop {
        let found = keyframe(input, (broken - steps.next()?).max(0.0)).await?;
        if found.whole {
            return Some(Entry {
                start: found.secs,
                seek: found.secs + PAST_THE_KEYFRAME,
            });
        }
    }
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
        .await;
    read(&out.ok()?)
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

#[cfg(test)]
mod tests;
