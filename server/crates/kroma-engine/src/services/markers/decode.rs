//! Reading a season's episodes for detection: each episode's chapter titles
//! and, when fingerprinting, the fingerprint of its opening and ending, the kept
//! one (`kept`) where it was listened to before, on a bounded pool of workers that
//! gives way to live playback and to someone browsing.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

use kroma_domain::AudioStream;
use kroma_media::VideoEngine;

use super::episode;
use super::fingerprint::{self, WindowFp};
use super::kept;
use crate::infra::probe::{markers_from_chapters, probe_file};
use crate::infra::workers::share_out;
use crate::model::{MarkerKind, MediaItem};
use crate::services::jobs::{now_ms, JobContext};
use crate::services::presence::anyone_there;

const PAUSE_POLL_S: u64 = 4;

#[derive(Default)]
pub(super) struct EpData {
    pub(super) chapters: Vec<(MarkerKind, u64, u64)>,
    pub(super) duration_ms: u64,
    pub(super) start: Option<WindowFp>,
    pub(super) end: Option<WindowFp>,
    pub(super) error: Option<anyhow::Error>,
}

#[derive(Clone, Copy)]
pub(super) struct Plan {
    pub(super) fingerprinting: bool,
    pub(super) pictures: bool,
    pub(super) ffprobe: bool,
    pub(super) engine: VideoEngine,
    pub(super) workers: usize,
}

/// A bounded set of workers for one season's heavy reads, that waits while
/// anyone is watching.
pub(super) struct Pool<'a> {
    pub(super) ctx: &'a JobContext,
    workers: usize,
    paused: AtomicBool,
    poll: Duration,
}

impl<'a> Pool<'a> {
    pub(super) fn new(ctx: &'a JobContext, workers: usize) -> Self {
        Self {
            ctx,
            workers,
            paused: AtomicBool::new(false),
            poll: Duration::from_secs(PAUSE_POLL_S),
        }
    }

    /// What `work` gives for each of `items`, in their order, each after
    /// playback has stopped; an item the pass never reached, because the job was
    /// cancelled, holds the default.
    pub(super) fn run<I: Sync, T: Default + Send>(
        &self,
        items: &[I],
        work: impl Fn(&I) -> T + Sync,
    ) -> Vec<T> {
        share_out(items, self.workers, |item| {
            self.give_way();
            if self.ctx.cancelled() {
                T::default()
            } else {
                work(item)
            }
        })
    }

    /// Blocks while any playback session is live or someone browses, logging
    /// the pause and the resume once each.
    pub(super) fn give_way(&self) {
        while !self.ctx.cancelled() && self.someone_there() {
            thread::sleep(self.poll);
        }
    }

    fn someone_there(&self) -> bool {
        let there = anyone_there(&self.ctx.state, now_ms());
        if self.paused.swap(there, Ordering::Relaxed) != there {
            self.ctx.info(if there {
                "  ⏸ someone is watching or browsing - pausing (they have priority)"
            } else {
                "  ▶ nobody is watching or browsing - resuming"
            });
        }
        there
    }
}

/// Reads every episode of `eps` as `plan` says, in their order, on `pool`.
pub(super) fn parallel_decode(pool: &Pool, eps: &[&MediaItem], plan: Plan) -> Vec<EpData> {
    pool.run(eps, |e| decode_one(pool, plan, e))
}

fn decode_one(pool: &Pool, plan: Plan, e: &MediaItem) -> EpData {
    let path = Path::new(e.abs_path.as_deref().unwrap_or_default());
    let probed = probe_file(path, plan.ffprobe).unwrap_or_default();
    let duration_ms = probed.duration_ms.or(e.duration_ms).unwrap_or_default();
    let chapters = markers_from_chapters(&probed.chapters, Some(duration_ms));
    if !plan.fingerprinting {
        return EpData {
            chapters,
            duration_ms,
            ..EpData::default()
        };
    }
    let track = given_to_kv1(plan.engine, &probed.audio_tracks);
    match both_ends(pool, (path, track), duration_ms as f64 / 1000.0) {
        (Ok(start), Ok(end)) => EpData {
            chapters,
            duration_ms,
            start: Some(start),
            end: Some(end),
            error: None,
        },
        (Err(err), _) | (_, Err(err)) => EpData {
            error: Some(err.context(path.display().to_string())),
            ..EpData::default()
        },
    }
}

// The one ffmpeg chooses by itself.
fn given_to_kv1(engine: VideoEngine, tracks: &[AudioStream]) -> Option<usize> {
    let last_to_first = tracks.iter().filter(|_| engine == VideoEngine::Kv1).rev();
    let chosen = last_to_first.max_by_key(|track| (track.default, track.channels));
    chosen.map(|track| track.index as usize)
}

fn both_ends(
    pool: &Pool,
    (path, track): (&Path, Option<usize>),
    duration_s: f64,
) -> (anyhow::Result<WindowFp>, anyhow::Result<WindowFp>) {
    let stop = || pool.ctx.cancelled();
    let folder = pool.ctx.state.config.data_dir.join(kept::FOLDER);
    let hear = |window| {
        let listen = || fingerprint::fingerprint_window(path, window, (track, &stop));
        kept::heard(&folder, (path, window), listen)
    };
    let start = hear(episode::intro_window(duration_s));
    pool.give_way();
    (start, hear(episode::credits_window(duration_s)))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use tokio::sync::broadcast::Receiver;

    use super::*;
    use crate::infra::events::Envelope;
    use crate::services::jobs::RunHandle;
    use crate::services::markers::test_support::someone_watches;
    use crate::test_support::test_state;

    fn logged(rx: &mut Receiver<Envelope>) -> Vec<String> {
        std::iter::from_fn(|| rx.try_recv().ok())
            .filter_map(|env| serde_json::from_str::<serde_json::Value>(env.payload_unrouted()).ok())
            .filter_map(|event| event["message"].as_str().map(str::to_string))
            .collect()
    }

    #[test]
    fn kv1_is_given_the_default_track_or_else_the_one_with_the_most_channels() {
        let track = |index, channels, default| AudioStream {
            index,
            channels,
            default,
            ..AudioStream::default()
        };
        let several = [
            track(0, Some(2), false),
            track(1, Some(6), false),
            track(2, Some(6), false),
            track(3, None, false),
        ];
        let one_by_default = [track(0, Some(6), false), track(1, Some(2), true)];

        assert_eq!(given_to_kv1(VideoEngine::Kv1, &several), Some(1));
        assert_eq!(given_to_kv1(VideoEngine::Kv1, &one_by_default), Some(1));
        assert_eq!(given_to_kv1(VideoEngine::Kv1, &[]), None);
        assert_eq!(given_to_kv1(VideoEngine::Ffmpeg, &several), None);
    }

    #[test]
    fn a_live_session_holds_the_pool_until_it_ends() {
        let state = test_state();
        let ctx = JobContext::for_test(state.clone());
        let mut pool = Pool::new(&ctx, 1);
        pool.poll = Duration::from_millis(1);
        someone_watches(&state);
        let mut rx = state.events.subscribe();

        thread::scope(|scope| {
            let held = scope.spawn(|| pool.give_way());
            while !pool.paused.load(Ordering::Relaxed) {
                thread::yield_now();
            }
            assert!(pool.someone_there());
            assert!(!held.is_finished());
            state.playback.remove("watching");
        });

        assert_eq!(
            logged(&mut rx),
            [
                "  ⏸ someone is watching or browsing - pausing (they have priority)",
                "  ▶ nobody is watching or browsing - resuming",
            ]
        );
        assert_eq!(pool.run(&[1, 2], |n| n * 10), vec![10, 20]);
    }

    #[test]
    fn a_cancelled_pass_does_not_wait_for_someone_browsing() {
        let state = test_state();
        let handle = Arc::new(RunHandle::new("r".into(), "k".into()));
        let ctx = JobContext::from_handle(state.clone(), handle.clone());
        let pool = Pool::new(&ctx, 1);
        state.presence.seen(now_ms());
        handle.request_cancel();
        let mut rx = state.events.subscribe();

        pool.give_way();

        assert!(logged(&mut rx).is_empty());
    }

    #[test]
    fn someone_browsing_holds_the_pool() {
        let state = test_state();
        let ctx = JobContext::for_test(state.clone());
        let pool = Pool::new(&ctx, 1);

        state.presence.seen(now_ms());

        assert!(pool.someone_there());
    }
}
