//! The credits of the episodes whose audio leaves them in doubt, read from the
//! picture of the same window the audio was read from.

use std::path::Path;

use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::ffmpeg_run::Terms;

use super::decode::Pool;
use super::episode;
use super::video::{self, FrameStats};
use crate::model::MediaItem;
use crate::services::fingerprint::abs_ms;
use crate::services::video_engine::offered;

const MIN_TEXT_S: usize = 20;
const RUNS_TO_END_S: usize = 10;
const MAX_AFTER_ROLL_S: usize = 180;

/// For each episode of `eps` whose entry in `wanted` holds its length in ms,
/// where its credits roll in the picture, in ms of the file, on `pool`. `None`
/// for the others, for a picture that never rolls like credits and for a scan
/// that fails, which is logged.
pub(super) fn picture_credits(
    pool: &Pool,
    eps: &[&MediaItem],
    wanted: &[Option<u64>],
) -> Vec<Option<(u64, u64)>> {
    let asked: Vec<_> = eps.iter().zip(wanted).collect();
    pool.run(&asked, |(e, wanted)| {
        wanted.and_then(|duration_ms| scan(pool, e, duration_ms))
    })
}

fn scan(pool: &Pool, e: &MediaItem, duration_ms: u64) -> Option<(u64, u64)> {
    let path = Path::new(e.abs_path.as_deref()?);
    let window = episode::credits_window(duration_ms as f64 / 1000.0);
    let start_s = (window.duration_s - f64::from(window.secs)).max(0.0);
    let stop = || pool.ctx.cancelled();
    let terms = Terms::unhurried(Footprint::decoding(e.video.as_ref()), &stop);
    let engine = offered(&pool.ctx.state);
    match video::scan_tail(path, start_s..window.duration_s, (engine, &terms)) {
        Ok(frames) => roll_ms(&frames, start_s, duration_ms),
        Err(err) => {
            pool.ctx
                .warn(format!("  {}: picture scan failed: {err:#}", e.title));
            None
        }
    }
}

fn roll_ms(frames: &[FrameStats], start_s: f64, duration_ms: u64) -> Option<(u64, u64)> {
    let (first, past) = video::last_credits_run(frames, MIN_TEXT_S)?;
    let after = frames.len() - past;
    if after > MAX_AFTER_ROLL_S {
        return None;
    }
    let end = if after <= RUNS_TO_END_S {
        duration_ms
    } else {
        abs_ms(start_s, past as f32)
    };
    Some((abs_ms(start_s, first as f32), end))
}

#[cfg(test)]
mod tests;
