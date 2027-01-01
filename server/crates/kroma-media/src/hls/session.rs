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
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

use tokio::process::Child;
use tokio::sync::Mutex;
use tracing::{debug, info, warn};

use super::admission::{max_live_transcodes, Refusal};
use super::Asked;
use super::carried::Carried;
use super::covered::{Answer, Serving};
use super::ffmpeg::Remux;
use super::hwaccel::Pipeline;
use super::live::Plan;
use super::listing::{listed, Detail};
use super::maker::{Made, Maker};
use super::naming::session_dir;
use super::pace::Pace;
use super::prelude::Prelude;
use super::rest::Rest;
use super::room::Places;
use super::shelf::Shelf;
use super::start::{likely_seek, Start};
use super::window::Window;
use super::{StreamMode, VideoMode};
use crate::{VideoEngine, ffmpeg_gate};

pub(super) struct Session {
    pub(super) input: PathBuf,
    pub(super) shelf: Shelf,
    // `None` where the film is cut up here, without ffmpeg.
    pub(super) child: Option<Mutex<Child>>,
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

impl Session {
    fn of(asked: &Asked<'_>, remux: Remux<'_>, made: Made) -> Self {
        let Made { start, child, shelf } = made;
        let Remux { input, audio, mode, pipeline, prelude, .. } = remux;
        let (key, anchor, opened_at) = (asked.key(), asked.anchor as f64, Instant::now());
        info!(session = %key, audio, mode = ?mode, anchor, start = start.secs(), here = child.is_none(), accel = pipeline.accel.label(), effort = pipeline.effort.label(), "started HLS remux");
        // The one case worth taking the box away from background work: no device,
        // and a picture that has to be rebuilt frame by frame while someone waits.
        let on_the_cpu = pipeline.on_the_cpu() && !remux.copies_the_picture();
        Session {
            plan: Plan::new(&key, audio, mode, pipeline, asked.source, child.as_ref().and_then(Child::id), anchor),
            input: input.to_path_buf(),
            carried: Carried::on(shelf.clone()),
            prelude: prelude.then(|| Prelude::beside(&shelf)),
            shelf,
            child: child.map(Mutex::new),
            opened_at,
            last_access: Mutex::new(opened_at),
            rest: Rest::default(),
            window: Window::new(),
            start,
            opener: asked.opener.map(str::to_owned),
            superseded: AtomicBool::default(),
            _cpu: on_the_cpu.then(ffmpeg_gate::reserve),
        }
    }

    /// The folder its first segment is written in first.
    async fn begins_in(&self) -> &Shelf {
        self.prelude().await.map_or(&self.shelf, |prelude| &prelude.written.shelf)
    }

    pub(super) async fn finished(&self) -> bool {
        match self.child().await {
            Some(mut child) => matches!(child.try_wait(), Ok(Some(_))),
            None => true,
        }
    }

    pub(super) fn transcodes_video(&self) -> bool {
        self.plan.transcodes_video()
    }

    pub(super) fn is_superseded_transcode(&self) -> bool {
        self.superseded.load(Ordering::Relaxed) && self.transcodes_video()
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
    pub(super) inner: Mutex<HashMap<String, Arc<Session>>>,
    pub(super) serving: Serving,
}

impl Sessions {
    pub fn new(root: PathBuf, cap: usize, budget: u64) -> Self {
        super::reclaim::empty(&root);
        let cap = cap.max(1);
        Sessions {
            root,
            cap,
            transcode_cap: max_live_transcodes().min(cap),
            budget: AtomicU64::new(budget),
            inner: Mutex::new(HashMap::new()),
            serving: Serving::default(),
        }
    }

    /// Retune the disk budget at runtime; 0 = unlimited.
    pub fn set_budget(&self, bytes: u64) {
        self.budget.store(bytes, Ordering::Relaxed);
    }

    pub fn bytes(&self) -> u64 {
        super::reclaim::dir_bytes(&self.root)
    }

    pub(super) async fn folders(&self) -> Vec<String> {
        self.inner.lock().await.keys().map(|key| session_dir(key)).collect()
    }

    /// Returns the media playlist plus the real stream start (s) for `baseSec`.
    pub async fn master(
        self: &Arc<Self>,
        asked: &Asked<'_>,
        detail: Detail,
    ) -> Result<(String, f64), Refusal> {
        let key = &asked.key();
        let start_secs = asked.anchor as f64;
        self.leave_kv1(asked).await;
        if let Some(reused) = self.reuse(key, start_secs, asked.engine).await {
            reused.session.touch().await;
            reused.session.read_as(detail).await;
            self.serving.note(key, reused.answer.clone()).await;
            debug!(session = %key, serving = %reused.answer.key, "answered a re-anchor out of a running session");
            let written = reused.session.closed(reused.playlist).await;
            return Ok((listed(&written, detail), reused.start));
        }
        self.serving.forget(key).await;
        let session = self.ensure(asked, detail).await?;
        session.read_as(detail).await;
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
        let maker = self.maker(asked, &remux).await;

        let mut map = self.inner.lock().await;
        if let Some(open) = map.get(key) {
            open.touch().await; // another task created it while we probed
            return Ok(open.clone());
        }
        self.admit(key, (asked.mode, maker.places()), &mut map).await?;
        let made = maker.begin(key, &mut remux, anchor).await?;
        let session = Arc::new(Session::of(asked, remux, made));
        map.insert(key.to_string(), session.clone());
        Ok(session)
    }

    async fn maker(&self, asked: &Asked<'_>, remux: &Remux<'_>) -> Maker {
        let anchor = asked.anchor as f64;
        if asked.engine == VideoEngine::Kv1 {
            if let Some(here) = Maker::here(remux, anchor).await {
                return here;
            }
        }
        Maker::ffmpeg(remux, anchor, self.root.join(session_dir(&asked.key()))).await
    }

    async fn remux<'a>(&self, asked: &Asked<'a>, start_secs: f64) -> Remux<'a> {
        let mode = asked.mode;
        Remux {
            input: Path::new(asked.input),
            audio: asked.audio,
            mode,
            speech: asked.speech,
            start_secs,
            pace: Pace::off_the_reactor().await,
            pipeline: Pipeline::choose_off_the_reactor(asked.source, mode.video.box_size()).await,
            prelude: false,
        }
    }

    async fn admit(
        &self,
        key: &str,
        (mode, places): (StreamMode, Places),
        map: &mut HashMap<String, Arc<Session>>,
    ) -> Result<(), Refusal> {
        if !self.make_room(map, places).await {
            warn!(session = %key, cap = self.places(places), "refused a session: every slot is being read");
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

#[cfg(test)]
pub(super) mod testing;
