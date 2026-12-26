//! What a Google Cast TV plays, told from the film it asks for: such a TV
//! reports nothing to the server, and the phone that started it may be asleep
//! or closed long before the end.

use std::net::SocketAddr;
use std::time::Duration;

use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use kroma_media::hls::{AudioMode, StreamMode, VideoMode};
use kroma_media::program::{self, Child, Session};

use crate::api::playback::heartbeat::{self, PingBody, Player};
use crate::api::playback::progress;
use crate::api::visibility::Viewer;
use crate::services::progress::Reported;
use crate::state::SharedState;

const PLAYER: &str = "Google Cast";
const DEVICE: &str = "TV";
const PLAYING: &str = "playing";
const PAUSED: &str = "paused";

// A TV asks for film when it holds ten to seventeen seconds of it, depending on
// which of its players runs.
const ASKS_AHEAD_SECS: f64 = 15.0;
const LONGEST_BETWEEN_SEGMENTS: Duration = Duration::from_secs(20);

/// A title an account watches on a Google Cast TV.
#[derive(Clone)]
pub struct Watching {
    viewer: Viewer,
    item_id: String,
    headers: HeaderMap,
    addr: SocketAddr,
}

struct Seen {
    position_ms: i64,
    duration_ms: Option<i64>,
    mode: String,
    state: &'static str,
}

impl Watching {
    /// What `viewer` watches of `item_id`, when a Google Cast TV sent the
    /// request.
    pub fn asked_by(
        (headers, addr): (&HeaderMap, SocketAddr),
        viewer: Viewer,
        item_id: &str,
    ) -> Option<Self> {
        super::is_asking(headers).then(|| Self {
            viewer,
            item_id: item_id.to_string(),
            headers: headers.clone(),
            addr,
        })
    }

    /// The TV was given the title anew, whether or not an admin ended it before.
    pub fn open(&self, state: &SharedState) {
        state.playback.readmit(&self.session_id());
    }

    /// Refuses a TV whose viewing an admin ended, until it asks for nothing
    /// more. A `410` is one a browser keeps for good unless told not to.
    pub fn admitted(&self, state: &SharedState) -> Result<(), Response> {
        if state.playback.keep_out(&self.session_id()) {
            let never_kept = [(header::CACHE_CONTROL, "no-store")];
            return Err((StatusCode::GONE, never_kept).into_response());
        }
        Ok(())
    }

    /// Saves where the TV is now that it was sent the file `name` of `session`,
    /// and keeps its live session. A file that is no film says nothing.
    pub async fn follow(
        self,
        state: SharedState,
        (session, name): (Session, String),
    ) -> Result<(), Response> {
        let sent = Child {
            id: &self.item_id,
            session,
            name: &name,
        };
        let Some(sent_from) = program::starts_at(&state.hls, sent).await else {
            return Ok(());
        };
        let marks = progress::item_marks(&state, &self.item_id).await?;
        let seen = Seen {
            position_ms: shown_ms(sent_from, session.anchor),
            duration_ms: marks.runtime_ms,
            mode: mode_name(session.mode).into(),
            state: PLAYING,
        };
        let reached = Reported {
            user_id: self.viewer.user.id.clone(),
            item_id: self.item_id.clone(),
            position_ms: seen.position_ms,
            duration_ms: seen.duration_ms,
        };
        progress::keep(&state, reached).await?;
        self.beat(&state, seen).await
    }

    /// Keeps the live session of a TV that asks whether there is more film to
    /// come, as it goes on doing while it is paused.
    pub async fn wait(self, state: SharedState) -> Result<(), Response> {
        let Some(live) = state.playback.get(&self.session_id()) else {
            return Ok(());
        };
        let seen = Seen {
            position_ms: live.position_ms,
            duration_ms: live.duration_ms,
            state: state_after(live.stood_still()),
            mode: live.mode,
        };
        self.beat(&state, seen).await
    }

    fn session_id(&self) -> String {
        format!("google-cast-{}-{}", self.viewer.user.id, self.item_id)
    }

    async fn beat(&self, state: &SharedState, seen: Seen) -> Result<(), Response> {
        let player = Player {
            viewer: &self.viewer,
            addr: self.addr,
            headers: &self.headers,
        };
        let body = PingBody {
            session_id: self.session_id(),
            item_id: self.item_id.clone(),
            position_ms: seen.position_ms,
            duration_ms: seen.duration_ms,
            state: seen.state.into(),
            mode: seen.mode,
            player: Some(PLAYER.into()),
            device: Some(DEVICE.into()),
            audio: None,
            subtitle: None,
        };
        heartbeat::beat(state, player, body).await.map(|_| ())
    }
}

fn state_after(without_film: Duration) -> &'static str {
    if without_film > LONGEST_BETWEEN_SEGMENTS {
        PAUSED
    } else {
        PLAYING
    }
}

fn mode_name(mode: StreamMode) -> &'static str {
    if mode == StreamMode::new(VideoMode::Copy, AudioMode::Copy) {
        "remux"
    } else {
        "transcode"
    }
}

fn shown_ms(sent_from: f64, began_at: u64) -> i64 {
    let shown = (sent_from - ASKS_AHEAD_SECS).max(began_at as f64);
    (shown * 1000.0) as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tv_shows_what_it_was_sent_fifteen_seconds_of_film_ago() {
        assert_eq!(shown_ms(618.5, 0), 603_500);
        assert_eq!(shown_ms(618.5, 600), 603_500);
    }

    #[test]
    fn a_picture_or_a_sound_made_again_for_the_tv_is_a_transcode() {
        let named = |video, audio| mode_name(StreamMode::new(video, audio));

        assert_eq!(named(VideoMode::Copy, AudioMode::Copy), "remux");
        assert_eq!(named(VideoMode::Copy, AudioMode::Aac), "transcode");
        assert_eq!(named(VideoMode::H264, AudioMode::Copy), "transcode");
    }

    #[test]
    fn a_tv_that_asks_for_no_film_in_a_while_is_paused() {
        assert_eq!(state_after(Duration::from_secs(12)), "playing");
        assert_eq!(state_after(Duration::from_secs(21)), "paused");
    }

    #[test]
    fn a_tv_filling_up_shows_where_it_was_started() {
        assert_eq!(shown_ms(0.0, 0), 0);
        assert_eq!(shown_ms(12.0, 0), 0);
        assert_eq!(shown_ms(1431.0, 1427), 1_427_000);
    }
}
