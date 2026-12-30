//! The clip of a title whose own is not made yet: scenes KV1 reads from the film while
//! someone watches them. Nothing is written, and they are as heavy as the film is, so
//! only a film the viewer's connection carries with ease has one.

use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use kroma_media::preview::Live;
use kroma_media::VideoEngine;
use tokio::sync::OnceCell;
use tokio::task::spawn_blocking;
use tracing::debug;

use crate::domain::flags::Flag;
use crate::domain::User;
use crate::infra::previews::{can_be_made, live};
use crate::model::MediaItem;
use crate::services::{flags, video_engine};
use crate::state::{AppState, SharedState};

const HELD: usize = 8;
const HELD_FOR: Duration = Duration::from_secs(10 * 60);
const PATIENCE: Duration = Duration::from_secs(2);

/// How a viewer reaches this server.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Line {
    Home,
    Away,
}

impl Line {
    const fn bits_a_second(self) -> u64 {
        match self {
            Self::Home => 25_000_000,
            Self::Away => 8_000_000,
        }
    }
}

/// What decides whether a viewer can be sent a film as it is.
#[derive(Clone, Copy, Debug)]
pub struct Viewer {
    pub line: Line,
    /// Whether their device decodes AV1 well.
    pub av1: bool,
}

/// The clips being watched, the latest last.
#[derive(Default)]
pub struct LiveClips {
    held: Mutex<Vec<Held>>,
}

struct Held {
    key: Key,
    clip: Clip,
    used: Instant,
}

type Clip = Arc<OnceCell<Arc<Live>>>;

#[derive(Clone, PartialEq, Eq)]
struct Key {
    file: String,
    track: u32,
}

/// Whether `user` is shown such clips.
pub fn are_shown_to(state: &SharedState, user: &User) -> bool {
    flags::is_on(state, Flag::PreviewClips, user)
        && video_engine::given_to(state, user) == VideoEngine::Kv1
}

/// Whether `item` may be sent as it is to `viewer`. HDR is not: a television would
/// change its picture mode for a few seconds of it.
pub fn is_light(item: &MediaItem, viewer: Viewer) -> bool {
    let is_read = item.video.as_ref().is_some_and(|video| match video.codec.as_str() {
        "h264" | "hevc" => !video.hdr,
        "av1" => !video.hdr && viewer.av1,
        _ => false,
    });
    let most = viewer.line.bits_a_second();
    can_be_made(item) && is_read && bits_a_second(item).is_some_and(|pace| pace <= most)
}

/// The clip of `item` heard in `track`, held from the first time it is asked for until
/// nobody watched it for ten minutes. `None` for a film KV1 cannot read.
pub async fn clip(state: &SharedState, item: &MediaItem, track: u32) -> Option<Arc<Live>> {
    let file = item.abs_path.clone()?;
    let clip = state.live_clips.held(Key { file, track });
    let opened = clip.get_or_try_init(|| async {
        let (state, item) = (state.clone(), item.clone());
        let open = move || live(&item, track, || moments(&state, &item));
        let live = spawn_blocking(open).await.ok().flatten();
        live.map(Arc::new).ok_or(())
    });
    opened.await.ok().cloned()
}

fn bits_a_second(item: &MediaItem) -> Option<u64> {
    let file = item.files.iter().find(|file| file.abs_path == item.abs_path)?;
    let lasts = item.duration_ms.filter(|lasts| *lasts > 0)?;
    Some(file.size?.saturating_mul(8000) / lasts)
}

fn moments(state: &AppState, item: &MediaItem) -> Option<Vec<f64>> {
    let sheet = state.storyboard.drawn(item)?;
    let asked = Instant::now();
    let previews = state.previews();
    let making = previews.making(item, sheet).ok()?;
    making
        .moments(&|| asked.elapsed() > PATIENCE)
        .inspect_err(|broken| debug!(item = %item.id, %broken, "scenes spread over the film"))
        .ok()
}

impl LiveClips {
    fn held(&self, key: Key) -> Clip {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.retain(|held| held.used.elapsed() < HELD_FOR);
        let known = held.iter().position(|held| held.key == key);
        let clip = known.map(|at| held.remove(at).clip).unwrap_or_default();
        if held.len() == HELD {
            held.remove(0);
        }
        held.push(Held {
            key,
            clip: clip.clone(),
            used: Instant::now(),
        });
        clip
    }
}

#[cfg(test)]
mod tests;
