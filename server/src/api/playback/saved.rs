//! The title a request saves or marks, named by its path.

use axum::extract::{FromRequestParts, Path};
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response};

use crate::api::visibility::{self, AuthViewer};
use crate::state::SharedState;

/// The caller's account and the title its path names, which the caller may
/// see or keep a place for (`visibility::gate_saved`).
pub(super) struct Saved(pub(super) (String, String));

impl FromRequestParts<SharedState> for Saved {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthViewer(viewer) = AuthViewer::from_request_parts(parts, state).await?;
        let Path(title_id) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        visibility::gate_saved(state, &viewer, &title_id).await?;
        Ok(Self((viewer.user.id, title_id)))
    }
}
