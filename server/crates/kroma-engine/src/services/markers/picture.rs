//! The credits of the episodes whose audio leaves them in doubt, read from the
//! picture of the same window the audio was read from.

use std::path::Path;

use kroma_media::ffmpeg_gate::Footprint;

use super::decode::Pool;
use super::episode;
use super::fingerprint::abs_ms;
use super::video::{self, FrameStats};
use crate::model::MediaItem;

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
    pool.run(eps.len(), |i| {
        wanted[i].and_then(|duration_ms| scan(pool, eps[i], duration_ms))
    })
}

fn scan(pool: &Pool, e: &MediaItem, duration_ms: u64) -> Option<(u64, u64)> {
    let path = Path::new(e.abs_path.as_deref()?);
    let window = episode::credits_window(duration_ms as f64 / 1000.0);
    let start_s = (window.duration_s - f64::from(window.secs)).max(0.0);
    match video::scan_tail(path, start_s, Footprint::decoding(e.video.as_ref())) {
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
mod tests {
    use super::*;
    use crate::services::jobs::JobContext;
    use crate::services::markers::test_support::credits_clip;
    use crate::test_support::{seed_show_episode, test_state};

    fn frames(parts: &[(usize, FrameStats)]) -> Vec<FrameStats> {
        parts
            .iter()
            .flat_map(|&(n, f)| std::iter::repeat_n(f, n))
            .collect()
    }

    const SCENE: FrameStats = FrameStats {
        dark: 0.1,
        edges: 0.1,
    };
    const TEXT: FrameStats = FrameStats {
        dark: 0.9,
        edges: 0.1,
    };

    #[test]
    fn a_roll_into_the_end_of_the_window_runs_to_the_end_of_the_file() {
        let tail = frames(&[(480, SCENE), (55, TEXT), (5, SCENE)]);

        assert_eq!(
            roll_ms(&tail, 2_460.0, 3_000_000),
            Some((2_940_000, 3_000_000))
        );
    }

    #[test]
    fn a_roll_followed_by_a_scene_ends_where_the_scene_begins() {
        let tail = frames(&[(400, SCENE), (30, TEXT), (110, SCENE)]);

        assert_eq!(
            roll_ms(&tail, 1_000.0, 1_540_000),
            Some((1_400_000, 1_430_000))
        );
    }

    #[test]
    fn a_dark_stretch_minutes_before_the_end_is_a_scene_and_not_the_credits() {
        let tail = frames(&[(150, SCENE), (40, TEXT), (350, SCENE)]);

        assert_eq!(roll_ms(&tail, 2_460.0, 3_000_000), None);
    }

    #[test]
    fn a_roll_a_short_scene_follows_is_still_the_credits() {
        let tail = frames(&[(320, SCENE), (40, TEXT), (180, SCENE)]);

        assert_eq!(
            roll_ms(&tail, 2_460.0, 3_000_000),
            Some((2_780_000, 2_820_000))
        );
    }

    #[test]
    fn a_picture_that_never_rolls_like_credits_has_none() {
        let tail = frames(&[(500, SCENE), (12, TEXT), (28, SCENE)]);

        assert_eq!(roll_ms(&tail, 0.0, 540_000), None);
    }

    #[test]
    fn an_episode_in_doubt_is_read_from_its_picture_and_a_failed_scan_is_none() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("picture-credits");
        seed_show_episode(&state, "shw", "ep-1");
        let mut rolled = crate::db::get_item(&state.db, "ep-1").unwrap().unwrap();
        rolled.abs_path = Some(credits_clip(dir.path(), 70).display().to_string());
        let mut gone = rolled.clone();
        gone.abs_path = Some(dir.path().join("gone.mkv").display().to_string());
        let ctx = JobContext::for_test(state);

        let got = picture_credits(
            &Pool::new(&ctx, 1),
            &[&rolled, &gone, &rolled],
            &[Some(70_000), Some(70_000), None],
        );

        assert_eq!(got, vec![Some((45_000, 70_000)), None, None]);
    }
}
