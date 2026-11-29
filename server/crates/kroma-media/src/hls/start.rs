//! Where a session's stream begins on the film's clock: the probe that guesses
//! it before ffmpeg runs, and the read of what ffmpeg wrote.

use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;

use tokio::process::Command;
use tracing::info;

use crate::input;

const FIRST_FRAME_WAIT: Duration = Duration::from_secs(3);
const STEPS_BACK: [f64; 6] = [1.0, 2.0, 4.0, 8.0, 16.0, 32.0];
const PAST_THE_KEYFRAME: f64 = 0.005;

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
/// would demux every byte of that window instead.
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
    let found = keyframe(input, anchor).await;
    let start = found.as_ref().map_or(anchor, |found| found.secs);
    let unseekable = Entry {
        start,
        seek: anchor,
    };
    match found {
        Some(found) if !found.whole => whole_before(input, found.secs).await.unwrap_or(unseekable),
        _ => unseekable,
    }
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
    let probed = String::from_utf8_lossy(&out.stdout);
    let field = |section: &str| {
        probed.lines().find_map(|line| {
            let value = line.strip_prefix(section)?.strip_prefix(',')?;
            value.trim().trim_end_matches(',').parse::<f64>().ok()
        })
    };
    let frame = field("frame");
    Some(Keyframe {
        secs: frame.or(field("packet"))? - field("format").unwrap_or(0.0),
        whole: frame.is_some(),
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
mod tests {
    use std::path::PathBuf;

    use super::*;

    fn clip(dir: &Path) -> Option<PathBuf> {
        clip_clocked_from(dir, 0.0)
    }

    fn clip_clocked_from(dir: &Path, secs: f64) -> Option<PathBuf> {
        let path = dir.join("clip.mp4");
        std::process::Command::new("ffmpeg")
            .args(["-v", "error"])
            .args(input::generated("testsrc=duration=20:size=64x48:rate=25"))
            .args(["-c:v", "libx264", "-g", "50", "-y"])
            .arg("-output_ts_offset")
            .arg(secs.to_string())
            .arg(&path)
            .status()
            .ok()?
            .success()
            .then_some(path)
    }

    fn encoded(dir: &Path, (qp, keyint): (u32, u32)) -> Option<Vec<u8>> {
        let path = dir.join(format!("qp{qp}.h264"));
        std::process::Command::new("ffmpeg")
            .args(["-v", "error"])
            .args(input::generated("testsrc=duration=6:size=64x48:rate=24"))
            .args(["-c:v", "libx264", "-bf", "0", "-x264-params"])
            .arg(format!(
                "qp={qp}:keyint={keyint}:min-keyint={keyint}:scenecut=0"
            ))
            .args(["-f", "h264", "-y"])
            .arg(&path)
            .status()
            .ok()?
            .success()
            .then(|| std::fs::read(&path).ok())?
    }

    fn units(stream: &[u8]) -> Vec<&[u8]> {
        let starts: Vec<usize> = (0..stream.len().saturating_sub(2))
            .filter(|at| stream[*at..*at + 3] == [0, 0, 1])
            .map(|at| at + 3)
            .collect();
        starts
            .iter()
            .enumerate()
            .map(|(index, start)| {
                let end = starts.get(index + 1).map_or(stream.len(), |next| next - 3);
                let unit = &stream[*start..end];
                unit.strip_suffix(&[0]).unwrap_or(unit)
            })
            .collect()
    }

    fn sets_on_the_first_picture_only(stream: &[u8]) -> Vec<u8> {
        let mut sliced = false;
        let mut kept = Vec::new();
        for unit in units(stream) {
            let kind = unit[0] & 0x1f;
            if !(sliced && matches!(kind, 7 | 8)) {
                kept.extend([[0, 0, 0, 1].as_slice(), unit].concat());
            }
            sliced |= matches!(kind, 1 | 5);
        }
        kept
    }

    fn leaning_clip(dir: &Path) -> Option<PathBuf> {
        let parts: Option<Vec<Vec<u8>>> = [(20, 48), (36, 12)]
            .into_iter()
            .map(|part| encoded(dir, part))
            .collect();
        let stream: Vec<u8> = parts?
            .iter()
            .flat_map(|part| sets_on_the_first_picture_only(part))
            .collect();
        let raw = dir.join("leaning.h264");
        std::fs::write(&raw, stream).ok()?;
        let path = dir.join("leaning.mp4");
        std::process::Command::new("ffmpeg")
            .args([
                "-v", "error", "-y", "-fflags", "+genpts", "-r", "24", "-f", "h264",
            ])
            .args(input::file(&raw))
            .args(["-c", "copy"])
            .arg(&path)
            .status()
            .ok()?
            .success()
            .then_some(path)
    }

    #[tokio::test]
    async fn a_seek_starts_on_the_keyframe_at_or_before_the_second_asked_for() {
        let dir = kroma_testing::temp_dir("hls-keyframe");
        let Some(path) = clip(dir.path()) else {
            return;
        };

        let entry = entry_before(&path, 11.0).await;

        assert!((entry.start - 10.0).abs() < 0.05, "{}", entry.start);
        assert_eq!(entry.seek, 11.0);
    }

    #[tokio::test]
    async fn a_keyframe_leaning_on_sets_sent_before_it_is_passed_over_for_one_that_stands_alone() {
        let dir = kroma_testing::temp_dir("hls-keyframe-leaning");
        let Some(path) = leaning_clip(dir.path()) else {
            return;
        };

        let entry = entry_before(&path, 9.2).await;

        assert!((entry.start - 4.0).abs() < 0.05, "{}", entry.start);
        assert!((entry.seek - entry.start - PAST_THE_KEYFRAME).abs() < 1e-9);
    }

    #[tokio::test]
    async fn the_top_of_the_film_needs_no_probe() {
        let entry = entry_before(Path::new("/nonexistent/clip.mp4"), 0.2).await;

        assert_eq!((entry.start, entry.seek), (0.0, 0.2));
    }

    #[tokio::test]
    async fn a_file_whose_clock_starts_late_is_probed_on_the_film_s_own_clock() {
        let dir = kroma_testing::temp_dir("hls-keyframe-late");
        let Some(path) = clip_clocked_from(dir.path(), 8.7) else {
            return;
        };

        let start = entry_before(&path, 11.0).await.start;

        assert!((start - 10.0).abs() < 0.05, "{start}");
    }

    #[tokio::test]
    async fn a_second_the_container_cannot_answer_for_keeps_the_anchor() {
        let start = entry_before(Path::new("http://127.0.0.1:1/clip.mp4"), 42.0)
            .await
            .start;

        assert_eq!(start, 42.0);
    }
}
