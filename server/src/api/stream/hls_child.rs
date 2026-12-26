//! What a request for one file of an HLS session names, read and held to the
//! caller's library before any of it is looked for.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, FromRequestParts, Path};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use kroma_media::hls::StreamMode;
use kroma_media::program::{Child, Session};

use crate::api::error::json_error;
use crate::api::google_cast::Watching;
use crate::api::media_ticket::MediaViewer;
use crate::api::visibility::{self, Title};
use crate::infra::metrics::ByteSink;
use crate::state::SharedState;

use super::byte_sink;

pub struct HlsChild {
    pub sink: ByteSink,
    /// The Google Cast TV asking, when one is.
    pub tv: Option<Watching>,
    id: String,
    session: Session,
    name: String,
}

impl HlsChild {
    pub fn child(&self) -> Child<'_> {
        Child {
            id: &self.id,
            session: self.session,
            name: &self.name,
        }
    }

    /// Follows the TV that was just sent this file, without holding it up.
    pub fn sent(self, state: SharedState) {
        if let Some(tv) = self.tv {
            tokio::spawn(tv.follow(state, (self.session, self.name)));
        }
    }
}

impl FromRequestParts<SharedState> for HlsChild {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let MediaViewer(viewer) = MediaViewer::from_request_parts(parts, state).await?;
        let ConnectInfo(addr) = ConnectInfo::<SocketAddr>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        let (id, session, name) = named(parts, state).await?;
        visibility::gate(state, &viewer, Title::Item(&id)).await?;
        let tv = Watching::asked_by((&parts.headers, addr), viewer, &id);
        Ok(Self {
            sink: byte_sink(state, &parts.headers, &addr),
            tv,
            id,
            session,
            name,
        })
    }
}

async fn named(
    parts: &mut Parts,
    state: &SharedState,
) -> Result<(String, Session, String), Response> {
    type Named = Path<(String, String, u64, u32, String)>;
    let Path((id, mode, anchor, audio, name)) = Named::from_request_parts(parts, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let mode =
        StreamMode::parse(&mode).ok_or_else(|| json_error(StatusCode::BAD_REQUEST, "bad mode"))?;
    let session = Session {
        mode,
        anchor,
        audio,
    };
    Ok((id, session, name))
}
