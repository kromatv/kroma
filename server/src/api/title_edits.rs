//! `/api/edits/{kind}/{id}`: what a person who manages the library wrote by
//! hand about a film (`item`), a show (`show`) or a show's season (`season`,
//! `{show id}:{number}`, which keeps only its `title` and `overview`), behind
//! `library.manage` (LIB-83, LIB-103). A change reaches clients through the
//! `ItemUpdated` / `ShowUpdated` event.
//!
//! - `GET` → `{ title, originalTitle, sortTitle, tagline, overview, year,
//!   released, genres, directors, contentRating, cast, crew, studios,
//!   countries, originalLanguage, runtime, tags }`, each null where the title
//!   follows the provider. `released` is a day, `yyyy-mm-dd`; `contentRating`
//!   is an age rating, with its country or not ("FR-12", "12", "Rated PG-13");
//!   `cast` is `[{ name, role }]`, in credit order; `crew` is who else made it,
//!   its directors aside, `[{ name, job }]`, with TMDB's name for the job
//!   ("Writer"); `countries` are ISO 3166 codes or names; `originalLanguage` is
//!   a language tag ("ja"); `runtime` is minutes; `tags` are free words
//!   (LIB-104).
//! - `PUT` with the same body → the edit as kept: trimmed, with each empty
//!   field handed back to the provider, each tag once and the year taken from
//!   `released`.
//!   400 when a field is longer than a title holds, the year or the runtime is
//!   out of range, `released` is no day, `originalLanguage` is no language tag
//!   or no country's system has `contentRating`.

use axum::extract::{DefaultBodyLimit, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};

use crate::api::error::lerr;
use crate::api::managed_title::{not_found, Managed};
use crate::api::title_edit_suggestions;
use crate::api::util::{blocking, query};
use crate::db;
use crate::db::title_edits::Title;
use crate::i18n;
use crate::model::User;
use crate::model::title_edit::TitleEdit;
use crate::services::title_edits::{self, Edit};
use crate::state::SharedState;

const MAX_EDIT_BYTES: usize = 64 * 1024;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route(
            "/edits/{kind}/{id}",
            get(written)
                .put(write)
                .layer(DefaultBodyLimit::max(MAX_EDIT_BYTES)),
        )
        .route("/edits/people", get(title_edit_suggestions::people))
        .route("/edits/studios", get(title_edit_suggestions::studios))
}

async fn written(
    State(state): State<SharedState>,
    title: Managed,
) -> Result<Json<TitleEdit>, Response> {
    query(&state.db, move |pool| {
        let title = Title {
            kind: title.kind,
            id: &title.id,
        };
        db::title_edits::written(&pool, title)
    })
    .await
    .map(Json)
}

async fn write(
    State(state): State<SharedState>,
    Managed { user, kind, id, .. }: Managed,
    Json(edit): Json<TitleEdit>,
) -> Result<Json<TitleEdit>, Response> {
    let title = move || title_edits::write(&state, Title { kind, id: &id }, edit);
    match blocking(title).await? {
        Edit::Kept(edit) => Ok(Json(*edit)),
        Edit::DoesNotFit => Err(refused(&user, "error.titleEditTooLong")),
        Edit::UnknownRating => Err(refused(&user, "error.ageRatingUnknown")),
        Edit::NoSuchTitle => Err(not_found(&user)),
    }
}

fn refused(user: &User, code: &str) -> Response {
    lerr(i18n::user_locale(user), StatusCode::BAD_REQUEST, code)
}
