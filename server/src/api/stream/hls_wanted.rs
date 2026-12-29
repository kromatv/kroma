//! What an HLS playlist request asks for, read before any ffmpeg is started:
//! the title, the file it plays and the session its address names.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, FromRequestParts, Path};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use kroma_media::hls::StreamMode;
use kroma_media::program::{Program, Session, Wanted};
use kroma_media::{Credential, VideoEngine};

use crate::api::error::json_error;
use crate::api::google_cast::Watching;
use crate::api::media_ticket::{opener, MediaViewer};
use crate::api::visibility::item_in_scope;
use crate::infra::metrics::ByteSink;
use crate::model::{AudioAnalysis, MediaItem};
use crate::services::video_engine;
use crate::state::SharedState;

use super::hls_query::HlsQuery;
use super::{byte_sink, native_subtitles};

pub struct HlsWanted {
    pub item: MediaItem,
    pub query: HlsQuery,
    pub credential: Credential,
    pub sink: ByteSink,
    /// The Google Cast TV asking, when one is.
    pub tv: Option<Watching>,
    asked: Session,
    opener: Option<String>,
    engine: VideoEngine,
}

impl HlsWanted {
    pub fn program(&self) -> Program<'_> {
        Program {
            id: &self.item.id,
            video: self.item.video.as_ref(),
            audio_tracks: &self.item.audio_tracks,
            duration_ms: self.item.duration_ms,
            engine: self.engine,
            speech: self.item.audio_analysis.as_ref().and_then(AudioAnalysis::speech),
        }
    }

    /// The session asked for, in the mode the program is played in for this
    /// client.
    pub fn session(&self) -> Session {
        let Session { mode, audio, .. } = self.asked;
        let mode = if self.query.louder { mode.louder() } else { mode };
        Session {
            mode: self
                .program()
                .effective_mode(mode, audio, &self.query.decoders),
            ..self.asked
        }
    }

    pub fn is_elsewhere(&self) -> bool {
        self.session().mode != self.asked.mode
    }

    pub fn over<'a>(&'a self, file: &'a str) -> Wanted<'a> {
        Wanted {
            input: file,
            session: self.session(),
            // Before Play nothing the same player still plays may be taken back.
            opener: self.opener.as_deref().filter(|_| !self.query.ahead),
            credential: &self.credential,
        }
    }
}

impl FromRequestParts<SharedState> for HlsWanted {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let MediaViewer(viewer) = MediaViewer::from_request_parts(parts, state).await?;
        let Path((id, mode, anchor, audio)) =
            Path::<(String, String, u64, u32)>::from_request_parts(parts, state)
                .await
                .map_err(IntoResponse::into_response)?;
        let query = HlsQuery::from_request_parts(parts, state).await?;
        let ConnectInfo(addr) = ConnectInfo::<SocketAddr>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        let asked = session_of(&mode, (anchor, audio), query.subtitle.as_deref())?;
        let item = item_in_scope(state, &viewer, id).await?;
        let engine = video_engine::given_to(state, &viewer.user);
        let tv = Watching::asked_by((&parts.headers, addr), viewer, &item.id);
        Ok(Self {
            item,
            credential: query.ticket.credential(),
            sink: byte_sink(state, &parts.headers, &addr),
            tv,
            asked,
            engine,
            opener: opener(&state.media_ticket_key, &parts.headers, &query.ticket)
                .map(|device| player_of(device, query.cast)),
            query,
        })
    }
}

fn player_of(device: String, cast: bool) -> String {
    match cast {
        true => format!("{device}:google-cast"),
        false => device,
    }
}

fn session_of(
    mode: &str,
    (anchor, audio): (u64, u32),
    subtitle: Option<&str>,
) -> Result<Session, Response> {
    let bad = |message| json_error(StatusCode::BAD_REQUEST, message);
    if subtitle.is_some_and(|source| !native_subtitles::valid_source(source)) {
        return Err(bad("invalid subtitle source"));
    }
    let mode = StreamMode::parse(mode).ok_or_else(|| bad("bad mode"))?;
    Ok(Session {
        mode,
        anchor,
        audio,
    })
}
