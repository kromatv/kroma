use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;

use super::flags::flag_hits;
use crate::api::error::lerr;
use crate::api::permission::require;
use crate::api::util::blocking;
use crate::api::visibility::{self, AuthViewer, Viewer};
use crate::i18n::{self, AskedLocale};
use crate::infra::metadata::discover::{DiscoverPage, DiscoverScope};
use crate::infra::metadata::title_detail::TitleAsk;
use crate::model::{DiscoverResponse, Permission, RequestKind, User};
use crate::services::settings;
use crate::services::trending_lists::Source;
use crate::state::SharedState;

/// Who asks TMDB something, in which language, and with which key.
pub struct Asked {
    pub state: SharedState,
    pub viewer: Viewer,
    key: String,
    language: String,
}

impl FromRequestParts<SharedState> for Asked {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &SharedState) -> Result<Self, Response> {
        let Ok(AskedLocale(reader)) = AskedLocale::from_request_parts(parts, state).await;
        let AuthViewer(viewer) = AuthViewer::from_request_parts(parts, state).await?;
        require(&viewer.user, Permission::RequestsCreate)?;
        Ok(Self {
            key: tmdb_key(state, &viewer.user)?,
            language: settings::metadata_language_for(&state.settings, &state.config, reader),
            state: state.clone(),
            viewer,
        })
    }
}

impl Asked {
    pub fn source(&self, scope: DiscoverScope) -> Source {
        Source {
            key: self.key.clone(),
            language: self.language.clone(),
            scope,
        }
    }

    pub fn title(&self, kind: RequestKind, tmdb_id: u64) -> TitleAsk {
        TitleAsk {
            api_key: self.key.clone(),
            language: self.language.clone(),
            kind,
            tmdb_id,
        }
    }

    /// The page `fetch` reads, each title flagged for the viewer.
    pub async fn flagged<F>(self, fetch: F) -> Result<Response, Response>
    where
        F: FnOnce() -> anyhow::Result<DiscoverPage> + Send + 'static,
    {
        let user = self.viewer.user.clone();
        let engine = self.state.clone();
        let mut out = blocking(move || {
            let found = fetch()?;
            let conn = engine.db.get()?;
            Ok(DiscoverResponse {
                results: flag_hits(&conn, found.hits, &user)?,
                page: found.page,
                total_pages: found.total_pages,
            })
        })
        .await?;
        visibility::keep_discovered(&self.state, &self.viewer, &mut out.results).await?;
        Ok(Json(out).into_response())
    }
}

// TMDB works zero-config via the built-in key, so absence means the operator
// explicitly blanked it: surface that rather than a silent empty page.
fn tmdb_key(state: &SharedState, user: &User) -> Result<String, Response> {
    state.config.tmdb_api_key.clone().ok_or_else(|| {
        lerr(
            i18n::user_locale(user),
            StatusCode::SERVICE_UNAVAILABLE,
            "error.tmdbUnavailable",
        )
    })
}
