//! One continuous ffmpeg per (item, audio-mode), writing fMP4 segments served as
//! it produces them. Per-segment `-ss … -c:v copy -t <dur>` cuts are unreliable on
//! MKV (the cue index is only a keyframe subset, so the copy over-runs and desyncs
//! A/V); one process splits at real keyframes and owns the playlist. A seek the
//! client cannot reach re-anchors by reloading the master at `?t=<secs>`.
//!
//! This half starts sessions and serves out of them; [`super::reclaim`] is what
//! takes them away again, and [`super::live`] is what the admin sees of them.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::Arc;
use std::time::Instant;

use tokio::process::Child;
use tokio::sync::Mutex;
use tracing::{debug, info, warn};

use super::admission::{max_live_transcodes, Refusal};
use super::Asked;
use super::carried::Carried;
use super::covered::{Answer, Serving};
use super::early::Early;
use super::ffmpeg::Remux;
use super::hwaccel::Pipeline;
use super::live::Plan;
use super::listing::{listed, Detail};
use super::naming::session_dir;
use super::pace::Pace;
use super::prelude::Prelude;
use super::rest::Rest;
use super::start::{entry_before, likely_seek, Start};
use super::window::Window;
use super::{StreamMode, VideoMode};
use crate::ffmpeg_gate;

pub(super) struct Session {
    pub(super) input: PathBuf,
    pub(super) dir: PathBuf,
    pub(super) child: Mutex<Child>,
    pub(super) opened_at: Instant,
    pub(super) last_access: Mutex<Instant>,
    pub(super) rest: Rest,
    pub(super) window: Window,
    // How this session was started, so the admin can be told what the box is
    // spending its cycles on without re-deriving it from the key.
    pub(super) plan: Plan,
    pub(super) start: Start,
    pub(super) opener: Option<String>,
    pub(super) superseded: AtomicBool,
    pub(super) carried: Carried,
    pub(super) prelude: Option<Prelude>,
    // Held only where the picture is re-encoded on the CPU, and dropped with the
    // session: for as long as it lives, background media passes are held to one
    // at a time (see [`crate::ffmpeg_gate`]).
    _cpu: Option<ffmpeg_gate::Reservation>,
}

struct Begun<'a> {
    remux: Remux<'a>,
    start: f64,
    child: Child,
    dir: PathBuf,
}

impl Session {
    fn of(asked: &Asked<'_>, begun: Begun<'_>) -> Self {
        let Begun { remux, start, child, dir } = begun;
        let Remux { input, audio, mode, pipeline, prelude, .. } = remux;
        let (key, anchor, opened_at) = (asked.key(), asked.anchor as f64, Instant::now());
        info!(session = %key, audio, mode = ?mode, anchor, start, accel = pipeline.accel.label(), effort = pipeline.effort.label(), "started HLS remux");
        // The one case worth taking the box away from background work: no device,
        // and a picture that has to be rebuilt frame by frame while someone waits.
        let on_the_cpu = pipeline.on_the_cpu() && !remux.copies_the_picture();
        Session {
            plan: Plan::new(&key, audio, mode, pipeline, asked.source, child.id(), anchor),
            input: input.to_path_buf(),
            carried: Carried::in_dir(dir.clone()),
            prelude: prelude.then(|| Prelude::beside(&dir)),
            dir,
            child: Mutex::new(child),
            opened_at,
            last_access: Mutex::new(opened_at),
            rest: Rest::default(),
            window: Window::new(),
            start: Start::for_anchor(anchor, start),
            opener: asked.opener.map(str::to_owned),
            superseded: AtomicBool::default(),
            _cpu: on_the_cpu.then(ffmpeg_gate::reserve),
        }
    }

    /// The folder its first segment is written in first.
    async fn begins_in(&self) -> &Path {
        self.prelude().await.map_or(&self.dir, |prelude| &prelude.written.dir)
    }

    pub(super) async fn finished(&self) -> bool {
        matches!(self.child.lock().await.try_wait(), Ok(Some(_)))
    }

    pub(super) fn transcodes_video(&self) -> bool {
        self.plan.transcodes_video()
    }

    pub(super) fn is_superseded_transcode(&self) -> bool {
        self.superseded.load(std::sync::atomic::Ordering::Relaxed) && self.transcodes_video()
    }

    pub(super) fn opened_by(&self, opener: Option<&str>) -> bool {
        match (self.opener.as_deref(), opener) {
            (Some(mine), Some(asking)) => mine == asking,
            _ => false,
        }
    }
}

/// Remux sessions keyed per program + anchor (see `session_key`).
pub struct Sessions {
    pub(super) root: PathBuf,
    pub(super) cap: usize,
    pub(super) transcode_cap: usize,
    // On-disk byte budget for the whole cache; 0 = unlimited.
    pub(super) budget: AtomicU64,
    pace: Pace,
    pub(super) inner: Mutex<HashMap<String, Arc<Session>>>,
    pub(super) serving: Serving,
}

impl Sessions {
    pub fn new(root: PathBuf, cap: usize, budget: u64) -> Self {
        let _ = std::fs::remove_dir_all(&root);
        let _ = std::fs::create_dir_all(&root);
        let cap = cap.max(1);
        Sessions {
            root,
            cap,
            transcode_cap: max_live_transcodes().min(cap),
            budget: AtomicU64::new(budget),
            pace: Pace::of_this_ffmpeg(),
            inner: Mutex::new(HashMap::new()),
            serving: Serving::default(),
        }
    }

    /// Retune the disk budget at runtime; 0 = unlimited.
    pub fn set_budget(&self, bytes: u64) {
        self.budget
            .store(bytes, std::sync::atomic::Ordering::Relaxed);
    }

    pub fn bytes(&self) -> u64 {
        super::reclaim::dir_bytes(&self.root)
    }

    /// Returns the media playlist plus the real stream start (s) for `baseSec`.
    pub async fn master(
        self: &Arc<Self>,
        asked: &Asked<'_>,
        detail: Detail,
    ) -> Result<(String, f64), Refusal> {
        let key = &asked.key();
        let start_secs = asked.anchor as f64;
        if let Some(reused) = self.reuse(key, start_secs).await {
            reused.session.touch().await;
            self.serving.note(key, reused.answer.clone()).await;
            debug!(session = %key, serving = %reused.answer.key, "answered a re-anchor out of a running session");
            let written = reused.session.closed(reused.playlist).await;
            return Ok((listed(&written, detail), reused.start));
        }
        self.serving.forget(key).await;
        let session = self.ensure(asked, detail).await?;
        let written = session.written(detail, start_secs).await.ok_or(Refusal::Unavailable)?;
        let start = session.start.settle(key, session.begins_in().await).await;
        Ok((session.listing(written, detail).await, start))
    }

    // The anchor is part of the key, so a session found under it is always the right one.
    async fn ensure(self: &Arc<Self>, asked: &Asked<'_>, detail: Detail) -> Result<Arc<Session>, Refusal> {
        let key = &asked.key();
        if let Some(open) = self.inner.lock().await.get(key) {
            open.touch().await;
            return Ok(open.clone());
        }
        if self.retire_superseded(key, asked.opener).await {
            self.reclaim_superseded_later();
        }
        // Shell out on their first call: must not run under the lock.
        let (input, anchor) = (Path::new(asked.input), asked.anchor as f64);
        let mut remux = self.remux(asked, likely_seek(input, anchor)).await;
        remux.prelude = detail.is_in_parts() && remux.copies_the_picture();
        let dir = self.root.join(session_dir(key));
        let (entry, early) = tokio::join!(entry_before(input, anchor), Early::start(&remux, &dir));
        remux.start_secs = entry.seek;

        let mut map = self.inner.lock().await;
        if let Some(open) = map.get(key) {
            open.touch().await; // another task created it while we probed
            return Ok(open.clone());
        }
        self.admit(key, asked.mode, &mut map).await?;
        let (child, dir) = match early.and_then(|early| early.from(entry.seek)) {
            Some(running) => running,
            None => (launch(key, &remux, &dir).await?, dir),
        };
        let begun = Begun { remux, start: entry.start, child, dir };
        let session = Arc::new(Session::of(asked, begun));
        map.insert(key.to_string(), session.clone());
        Ok(session)
    }

    async fn remux<'a>(&self, asked: &Asked<'a>, start_secs: f64) -> Remux<'a> {
        let mode = asked.mode;
        Remux {
            input: Path::new(asked.input),
            audio: asked.audio,
            mode,
            start_secs,
            pace: self.pace,
            pipeline: Pipeline::choose_off_the_reactor(asked.source, mode.video.box_size()).await,
            prelude: false,
        }
    }

    async fn admit(
        &self,
        key: &str,
        mode: StreamMode,
        map: &mut HashMap<String, Arc<Session>>,
    ) -> Result<(), Refusal> {
        if !self.make_room(map).await {
            warn!(session = %key, cap = self.cap, "refused a session: every slot is being read");
            return Err(Refusal::Busy);
        }
        if !matches!(mode.video, VideoMode::Copy) && !self.admits_transcode(map).await {
            warn!(session = %key, cap = self.transcode_cap, "refused a re-encode: every slot is taken");
            return Err(Refusal::Busy);
        }
        Ok(())
    }

    async fn retire_superseded(&self, key: &str, opener: Option<&str>) -> bool {
        let mut map = self.inner.lock().await;
        self.reap_superseded(&mut map, key, opener).await
    }

    pub(super) async fn serving_session(&self, key: &str) -> Option<(Arc<Session>, Option<Answer>)> {
        if let Some(session) = self.inner.lock().await.get(key).cloned() {
            return Some((session, None));
        }
        let answer = self.serving.answering(key).await?;
        let session = self.inner.lock().await.get(&answer.key).cloned()?;
        Some((session, Some(answer)))
    }
}

async fn launch(key: &str, remux: &Remux<'_>, dir: &Path) -> Result<Child, Refusal> {
    super::reclaim::discard_dir(dir);
    let started = remux.spawn_into(dir).await;
    started.map_err(|error| {
        warn!(%error, session = %key, "failed to start HLS remux");
        Refusal::Unavailable
    })
}

#[cfg(test)]
pub(super) mod testing;
