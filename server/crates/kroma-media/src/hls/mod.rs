//! On-demand HLS delivery.
//!
//! Direct-play (raw byte range, [`crate::stream`]) is the default; this
//! covers what a browser can't direct-play: MKV→fMP4 repackaging, audio it
//! can't decode (AC3/EAC3/DTS → AAC), video it can't decode (HEVC → H.264), and
//! language switching. A thin wrapper over a [`session`] registry: one
//! continuous ffmpeg per (item, mode, anchor) produces a complete-program HLS
//! master. The anchor is part of both the session key and the URL path, so two
//! anchors never write each other's segment names; a re-anchor into a second one
//! of them has already produced is answered out of it ([`covered`]) rather than
//! sharing a session.

mod admission;
mod asked;
mod audio_mode;
mod beginning;
pub(crate) mod boxes;
mod carried;
mod covered;
mod cut;
mod delay;
mod early;
mod excerpt;
mod ffmpeg;
mod files;
mod fit;
mod fragment;
mod hwaccel;
mod key;
mod leading;
mod leftover;
mod listing;
mod live;
mod maker;
mod mode;
mod naming;
mod pace;
mod params;
mod part;
mod prelude;
pub(crate) mod process;
mod produced;
pub(crate) mod progress;
mod reclaim;
mod release;
mod rest;
mod restate;
mod retime;
mod room;
mod samples;
mod session;
mod shelf;
mod software;
mod start;
mod switched;
mod variant;
mod window;

pub use admission::Refusal;
pub use asked::Asked;
pub use beginning::{Beginning, File};
pub use fit::declares;
#[cfg(test)]
pub(crate) use hwaccel::devices::{NVENC, VAAPI};
pub use hwaccel::{
    choose as choose_encoder, pinned_by_env as encoder_pinned_by_env,
    usable_labels as usable_encoders, Detection, Light, LightCodec, Pipeline,
};
pub use live::Transcode;
pub use audio_mode::AudioMode;
pub use mode::{Rung, StreamMode, VideoMode};
pub use rest::Resting;
pub use variant::Variant;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use key::session_key;
use listing::Detail;
use pace::Pace;
use rest::Unplayed;
use session::Sessions;

/// Asks this machine's ffmpeg now what every session needs to know of it, how it
/// reads a film and what it re-encodes on, instead of inside the request that
/// starts the first one. It runs ffmpeg several times: call it off the reactor.
pub fn ask_ffmpeg() {
    Pace::of_this_ffmpeg();
    hwaccel::prime();
}

pub struct HlsEngine {
    sessions: Arc<Sessions>,
    durations: std::sync::Mutex<std::collections::HashMap<String, Option<u64>>>,
}

impl HlsEngine {
    /// `root` is the directory the engine writes its sessions in, and it is
    /// emptied on construction. `max_concurrent` hard-caps live sessions;
    /// `cache_budget` is the on-disk byte budget that trims idle / superseded
    /// sessions (0 = unlimited).
    pub fn new(root: PathBuf, max_concurrent: usize, cache_budget: u64) -> Self {
        HlsEngine {
            sessions: Arc::new(Sessions::new(root, max_concurrent, cache_budget)),
            durations: std::sync::Mutex::new(std::collections::HashMap::new()),
        }
    }

    /// True media duration (ms) of the input, ffprobed once (duration-only,
    /// header read) and kept. Lets the player show the real length when the
    /// catalog row was never probed: otherwise the growing EVENT playlist's
    /// duration is all the client can see (it reads the live edge as the total).
    pub async fn input_duration_ms(&self, input: &str) -> Option<u64> {
        if let Some(known) = self.durations.lock().unwrap().get(input).copied() {
            return known;
        }
        let path = input.to_string();
        let read = tokio::task::spawn_blocking(move || {
            crate::probe::probe_duration_ms(Path::new(&path))
        })
        .await
        .ok()
        .flatten();
        self.durations
            .lock()
            .unwrap()
            .insert(input.to_string(), read);
        read
    }

    pub fn spawn_reaper(&self) {
        self.sessions.end_leftovers();
        self.sessions.spawn_reaper();
        self.sessions.keep_resting();
        self.sessions.keep_releasing_films();
    }

    /// Pauses the remuxes of `item_id`, for when its last viewer has left. They
    /// go on from where they are the moment something more is asked of them.
    pub async fn rest(&self, item_id: &str) {
        self.sessions.rest_item(item_id).await;
    }

    /// Ends every remux, for when the server stops: a paused one would never
    /// end by itself.
    pub async fn close(&self) {
        self.sessions.close().await;
    }

    /// The folders, by name, that the films open now are written in. Whoever
    /// empties the engine's root spares them: a film stops where its folder goes.
    pub async fn folders(&self) -> Vec<String> {
        self.sessions.folders().await
    }

    pub fn cache_bytes(&self) -> u64 {
        self.sessions.bytes()
    }

    /// Retune the on-disk cache byte budget at runtime (0 = unlimited).
    pub fn set_cache_budget(&self, bytes: u64) {
        self.sessions.set_budget(bytes);
    }

    /// The media playlist for [`Asked`]. Returns the playlist text + the REAL
    /// stream start (s) - the keyframe at-or-before the anchor - for the
    /// client's `baseSec`. The playlist names its first segment as where to
    /// start, so a player joins at that start even while the remux is still
    /// writing it, rather than at its live edge.
    pub async fn master(&self, asked: Asked<'_>) -> Result<(String, f64), Refusal> {
        self.playlist(&asked, Detail::Pieces).await
    }

    /// [`Self::master`] with the opening of the film listed in parts of half a
    /// second, which do not each begin on a keyframe.
    pub async fn parts(&self, asked: Asked<'_>) -> Result<(String, f64), Refusal> {
        self.playlist(&asked, Detail::Parts).await
    }

    /// [`Self::master`] once it lists the twelve seconds of film past the anchor
    /// that a Google Cast TV wants before its first picture. Told of less, it
    /// shows nothing until it asks again, a segment's length later.
    pub async fn stocked(&self, asked: Asked<'_>) -> Result<(String, f64), Refusal> {
        self.playlist(&asked, Detail::Stocked).await
    }

    /// What [`Self::parts`] lists, along with the first seconds of film in it.
    pub async fn beginning(&self, asked: Asked<'_>) -> Result<Beginning, Refusal> {
        let (playlist, start) = self.playlist(&asked, Detail::Begun).await?;
        let files = self
            .sessions
            .beginning(&asked.key(), &playlist)
            .await
            .ok_or(Refusal::Unavailable)?;
        Ok(Beginning {
            playlist,
            start,
            files,
        })
    }

    /// [`Self::beginning`] for a player nobody has pressed Play in yet. Refused
    /// where it costs more than reading the file or half the sessions are being
    /// played, and what it starts is paused until something more is asked of it,
    /// as soon as this has answered or whoever asked has gone.
    pub async fn ahead(&self, asked: Asked<'_>) -> Result<Beginning, Refusal> {
        let _unplayed = self.unplayed(&asked).await?;
        self.beginning(asked).await
    }

    /// Has [`Self::master`] ready for a player that will ask for it, on the terms
    /// of [`Self::ahead`]. What is running already is left as it is.
    pub async fn get_ready(&self, asked: Asked<'_>) -> Result<(), Refusal> {
        match self.unplayed(&asked).await? {
            Some(_unplayed) => self.master(asked).await.map(drop),
            None => Ok(()),
        }
    }

    // `None` for a remux that runs already.
    async fn unplayed(&self, asked: &Asked<'_>) -> Result<Option<Unplayed>, Refusal> {
        let key = asked.key();
        if self.sessions.serving_session(&key).await.is_some() {
            return Ok(None);
        }
        let is_cheap = asked.mode.video == VideoMode::Copy;
        if !(is_cheap && self.sessions.has_room_ahead().await) {
            return Err(Refusal::Busy);
        }
        Ok(Some(Unplayed::new(&self.sessions, key)))
    }

    async fn playlist(&self, asked: &Asked<'_>, detail: Detail) -> Result<(String, f64), Refusal> {
        let (playlist, start) = self.sessions.master(asked, detail).await?;
        Ok((cut::from_its_first_segment(playlist), start))
    }

    /// Whether a player can go to any second of the film after the start of what
    /// [`Asked`] opened, none being left for ffmpeg to write.
    pub async fn is_whole(&self, asked: &Asked<'_>) -> bool {
        match self.sessions.serving_session(&asked.key()).await {
            Some((session, _)) => session.shelf.is_whole().await,
            None => false,
        }
    }

    /// Every remux running right now, newest first: what it is producing, on
    /// what silicon, and whether it is keeping ahead of the player.
    pub async fn live(&self) -> Vec<Transcode> {
        self.sessions.live().await
    }

    /// The pipeline this host settled on for re-encodes, and the sentence that
    /// explains it. A device that is present, listed and unusable looks exactly
    /// like no device at all, and the reason is the only thing that separates them.
    pub fn hardware() -> Detection {
        hwaccel::detected()
    }

    /// A child file (init or segment) of the `(mode, anchor, audio)` session.
    pub async fn file(
        &self,
        item_id: &str,
        mode: StreamMode,
        anchor: u64,
        audio: u32,
        name: &str,
    ) -> Option<(Vec<u8>, &'static str)> {
        let key = session_key(item_id, mode, anchor, audio);
        self.sessions.file(&key, name).await
    }

    pub(crate) async fn pieces(
        &self,
        item_id: &str,
        (mode, anchor, audio): (StreamMode, u64, u32),
        name: &str,
    ) -> Option<(Vec<Vec<u8>>, &'static str)> {
        let key = session_key(item_id, mode, anchor, audio);
        self.sessions.pieces(&key, name).await
    }

    /// The second of the film the media segment `name` of a session starts at,
    /// or `None` for a file that is none.
    pub async fn starts_at(
        &self,
        item_id: &str,
        (mode, anchor, audio): (StreamMode, u64, u32),
        name: &str,
    ) -> Option<f64> {
        let key = session_key(item_id, mode, anchor, audio);
        self.sessions.starts_at(&key, name).await
    }
}

#[cfg(test)]
mod tests;
