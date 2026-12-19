//! `GET /api/movies?view=card`: the whole list as it is held and sent, or the
//! cards of it a caller may see.

use axum::Json;
use axum::response::{IntoResponse, Response};

use crate::api::sent::Sent;
use crate::api::visibility::{self, Viewer};
use crate::db::Pool;
use crate::services::listings::ListedFor;
use crate::state::SharedState;

pub(super) struct CardView {
    pub locale: &'static str,
    pub library: Option<String>,
}

impl CardView {
    pub(super) fn answer(
        self,
        state: &SharedState,
        pool: &Pool,
        viewer: &Viewer,
    ) -> anyhow::Result<Response> {
        let whole = ListedFor::of(viewer, self.locale).filter(|_| self.library.is_none());
        if let Some(listed) = whole {
            return Ok(Sent(state.listings.movie_list(pool, &listed)?).into_response());
        }
        let held = state.listings.movie_cards(pool, self.locale)?;
        let library = self.library.as_deref();
        let listed = held
            .iter()
            .filter(|card| library.is_none_or(|wanted| card.library == wanted));
        Ok(Json(visibility::kept_cards(viewer, listed)).into_response())
    }
}
