//! The remux process: what is spawned. Everything here shells out; nothing here
//! touches the session map.

use std::path::Path;
use std::process::Stdio;
use std::sync::OnceLock;

use tokio::process::{Child, Command};

use crate::input;

use super::hwaccel::Pipeline;
use super::listing::{GROUP_SECONDS, PIECE_SECONDS};
use super::naming::{INIT, contains};
use super::prelude;
use super::produced::PLAYLIST;
use super::start::seeks;
use super::{StreamMode, VideoMode};

/// The write pattern handed to `-hls_segment_filename`; `naming::seg_index`
/// parses what it produces.
pub const SEGMENT_PATTERN: &str = "seg_%05d.m4s";
// Multiple of realtime ffmpeg may read at, so concurrent sessions don't
// thrash the mount; above 1.0 so clients can still build a forward buffer.
const READRATE: &str = "2.0";
// Seconds read at full speed before READRATE throttling starts (ffmpeg >= 6.1).
const READRATE_BURST: &str = "60";

/// A keyframe every piece of the opening, then every group, counted from the
/// first frame OUT rather than from the source clock: a seek runs under
/// `-copyts`, so an expression in absolute time would force a keyframe on every
/// frame until it caught up with the anchor.
///
/// Left alone, the encoder keys on its own schedule (~10 s at libx264's default
/// keyint) and the HLS muxer can only cut where it finds one, so segments run
/// half again as long as the playlist asks for and the first one costs that much
/// media before anything can be played.
fn keyframe_cadence() -> String {
    let opening = GROUP_SECONDS / PIECE_SECONDS;
    let gap = format!("if(lte(n_forced,{opening}),{PIECE_SECONDS},{GROUP_SECONDS})");
    format!("expr:if(isnan(prev_forced_t),1,gte(t,prev_forced_t+{gap}))")
}

/// What `ffmpeg <args>` printed, both streams together because which one carries
/// the answer varies by build. Empty where ffmpeg could not be run at all.
pub(super) fn ffmpeg_output(args: &[&str]) -> Vec<u8> {
    std::process::Command::new("ffmpeg")
        .args(args)
        .output()
        .map(|o| {
            let mut s = o.stdout;
            s.extend_from_slice(&o.stderr);
            s
        })
        .unwrap_or_default()
}

/// `-readrate_initial_burst` only exists from ffmpeg 6.1; older builds get a
/// plain `-readrate` and a slightly slower first segment. ffmpeg is asked once
/// per process.
pub fn detect_burst() -> bool {
    static LISTED: OnceLock<bool> = OnceLock::new();
    *LISTED.get_or_init(|| {
        contains(
            &ffmpeg_output(&["-hide_banner", "-h", "full"]),
            b"readrate_initial_burst",
        )
    })
}

/// One remux of `input`: the stream wanted out of it, from `start_secs`, and
/// what the picture is re-encoded on where it is.
pub struct Remux<'a> {
    pub input: &'a Path,
    pub audio: u32,
    pub mode: StreamMode,
    pub start_secs: f64,
    pub burst: bool,
    pub pipeline: Pipeline,
    /// Whether the [`prelude`] is written beside the segments.
    pub(super) prelude: bool,
}

impl Remux<'_> {
    /// Starts ffmpeg writing this remux into `dir`.
    pub async fn spawn_into(&self, dir: &Path) -> std::io::Result<Child> {
        tokio::fs::create_dir_all(dir.join(prelude::DIR)).await?;
        let log = match tokio::fs::File::create(dir.join("ffmpeg.log")).await {
            Ok(file) => Stdio::from(file.into_std().await),
            Err(_) => Stdio::null(),
        };
        self.command(dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(log)
            .kill_on_drop(true)
            .spawn()
    }

    fn command(&self, dir: &Path) -> Command {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-v", "error", "-nostdin"]);
        self.decoder(&mut cmd);
        self.source(&mut cmd);
        self.tracks(&mut cmd);
        self.picture(&mut cmd);
        self.sound(&mut cmd);
        // A second is fine-grained enough for a dashboard and cheap enough that a
        // two-hour session's log is about a megabyte, inside the directory the
        // reclaim sweep takes away with the rest of it.
        cmd.arg("-progress")
            .arg(dir.join(super::progress::FILE))
            .args(["-stats_period", "1"]);
        let every = f64::from(PIECE_SECONDS);
        hls_output(&mut cmd, dir, (every, "independent_segments"));
        if self.prelude {
            self.tracks(&mut cmd);
            self.picture(&mut cmd);
            self.sound(&mut cmd);
            let until = prelude::written_until(self.start_secs);
            cmd.arg("-to").arg(format!("{until:.3}"));
            hls_output(
                &mut cmd,
                &dir.join(prelude::DIR),
                (prelude::PIECE_SECONDS, "split_by_time"),
            );
        }
        cmd
    }

    pub(super) fn copies_the_picture(&self) -> bool {
        matches!(self.mode.video, VideoMode::Copy)
    }

    // `-threads` lands on the DECODER here (before `-i`): a remux never decodes
    // video, so a pool is pure overhead - but a transcode does, and one thread
    // cannot keep a 4K source ahead of the player.
    fn decoder(&self, cmd: &mut Command) {
        if self.copies_the_picture() {
            cmd.args(["-threads", "1", "-copytb", "1"]);
        } else {
            // Puts the decode on the device too where there is one, so a 4K source
            // never touches the CPU on its way to a 1080p screen.
            cmd.args(self.pipeline.accel.input_args(self.pipeline.effort));
        }
    }

    // The selected audio track is MUXED into one media playlist rather than exposed as
    // an alternate rendition: hls.js keeps playing rendition 0 regardless of selection.
    // A language switch is therefore a reload with a different `audio` (a new session).
    fn source(&self, cmd: &mut Command) {
        let seeking = seeks(self.start_secs);
        if seeking {
            // Required for A/V sync: an accurate seek backs the video to a keyframe but
            // decodes-and-discards audio to the exact `-ss`, starting it a GOP late.
            cmd.arg("-noaccurate_seek")
                .arg("-ss")
                .arg(format!("{:.3}", self.start_secs));
        }
        // Input option: must come before `-i`.
        cmd.args(["-readrate", READRATE]);
        if self.burst {
            cmd.args(["-readrate_initial_burst", READRATE_BURST]);
        }
        cmd.args(input::file(self.input));
        if seeking {
            cmd.args(["-copyts", "-start_at_zero"]); // keep source timestamps so video + audio stay on one timeline
        }
    }

    fn tracks(&self, cmd: &mut Command) {
        cmd.args(["-map", "0:v:0"])
            .arg("-map")
            .arg(format!("0:a:{}", self.audio));
    }

    fn picture(&self, cmd: &mut Command) {
        if self.copies_the_picture() {
            cmd.args(["-c:v", "copy"]);
            return;
        }
        let Pipeline { accel, effort } = self.pipeline;
        // The picture only shrinks when the client said its decoder needs it to;
        // the filter runs in whatever memory the device decoded into.
        if let Some(filter) = accel.video_filter(self.mode.video.box_size(), effort) {
            cmd.arg("-vf").arg(filter);
        }
        // 8-bit H.264 for every device: the re-encode is for decoders the source defeats. HDR is
        // not tone-mapped (no zimg) and comes out pale.
        cmd.args(accel.encoder_args(effort))
            .arg("-force_key_frames")
            .arg(keyframe_cadence());
    }

    fn sound(&self, cmd: &mut Command) {
        if !self.mode.audio.transcode() {
            cmd.args(["-c:a", "copy"]);
            return;
        }
        if let Some(filter) = self.mode.audio.filter_chain() {
            cmd.args(["-af", filter]);
        }
        cmd.args(crate::aac::stereo(":a"));
    }
}

fn hls_output(cmd: &mut Command, dir: &Path, (every, cut): (f64, &str)) {
    cmd.args(["-f", "hls", "-hls_time"])
        .arg(every.to_string())
        .args(["-hls_playlist_type", "event"])
        .args(["-hls_segment_type", "fmp4"])
        .args(["-hls_segment_options", "movflags=+skip_sidx"])
        .args(["-hls_fmp4_init_filename", INIT])
        .arg("-hls_segment_filename")
        .arg(dir.join(SEGMENT_PATTERN))
        .arg("-hls_flags")
        .arg(format!("{cut}+temp_file"))
        .arg(dir.join(PLAYLIST));
}

#[cfg(test)]
mod tests;
