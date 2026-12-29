//! `/api/art/{kind}/{id}`: the poster, the backdrop and the logo an admin chose
//! for a film (`item`) or a show (`show`), the thumbnail (`still`) of an
//! episode (`item`), the poster of a season (`season`, id `{show}:{number}`) and
//! the `banner` of a show or a season, behind `library.manage`. A change reaches
//! clients through the `ItemUpdated` / `ShowUpdated` event, a season's through
//! its show's.
//!
//! - `GET /api/art/{kind}/{id}` → `{ poster, backdrop, logo, still, banner,
//!   shown }`, the URL of each picture an admin chose, or null, and in `shown`,
//!   under the same five names, the URL of the one the title shows whoever chose
//!   it.
//! - `GET /api/art/{kind}/{id}/offers` → `{ poster, backdrop, logo, still }`, the
//!   pictures TMDB has for each: `[{ file, previewUrl, language, width, height,
//!   current }]`, the reader's language first. Nothing for a title KROMA did not
//!   recognize or without a TMDB key, 502 when TMDB did not answer. TMDB has no
//!   banners.
//! - `POST /api/art/{kind}/{id}/{role}` (raw `image/*` body, `role` is `poster`,
//!   `backdrop`, `logo` or `still`, and `banner` for a show; `poster` or `banner`
//!   for a season) → `{ url }`, where the title's picture is served now.
//! - `POST /api/art/{kind}/{id}/{role}/link` with `{ url }`, an `http` or
//!   `https` URL on the public internet → `{ url }` as for an upload, once the
//!   server fetched the picture. 422 when nothing there can be fetched.
//! - `POST /api/art/{kind}/{id}/{role}/offer` with `{ file }`, the name of a
//!   picture TMDB has → `{ url }` and 422 as for a link.
//! - `DELETE /api/art/{kind}/{id}/{role}` → 204, and the title shows the
//!   picture beside its files again, or its fetched one.

use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, FromRequestParts, State};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::api::error::{json_error, lerr};
use crate::api::managed_title::{not_found, Managed};
use crate::api::util::{blocking, query};
use crate::db;
use crate::db::art_beside::{BACKDROP, BANNER, LOGO, POSTER, SEASON, STILL};
use crate::db::art_chosen::Slot;
use crate::db::metadata_core::{ITEM, SHOW};
use crate::i18n::{self, AskedLocale, ContentLocale};
use crate::model::User;
use crate::services::art_chosen::{self, Choice};
use crate::services::art_offers::{self, Asker, Offers};
use crate::services::art_shown::{self, Shown};
use crate::services::settings;
use crate::state::SharedState;

const MAX_PICTURE_BYTES: usize = 32 * 1024 * 1024;
const MAX_LINK_BYTES: usize = 4 * 1024;
const ROLES: [&str; 5] = [POSTER, BACKDROP, LOGO, STILL, BANNER];
const KINDS: [&str; 3] = [ITEM, SHOW, SEASON];

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/art/{kind}/{id}", get(chosen))
        .route("/art/{kind}/{id}/offers", get(offers))
        .route(
            "/art/{kind}/{id}/{role}",
            post(choose)
                .delete(reset)
                .layer(DefaultBodyLimit::max(MAX_PICTURE_BYTES)),
        )
        .route(
            "/art/{kind}/{id}/{role}/link",
            post(choose_link).layer(DefaultBodyLimit::max(MAX_LINK_BYTES)),
        )
        .route(
            "/art/{kind}/{id}/{role}/offer",
            post(choose_offered).layer(DefaultBodyLimit::max(MAX_LINK_BYTES)),
        )
}

struct Target {
    kind: &'static str,
    id: String,
    role: &'static str,
}

impl Target {
    fn slot(&self) -> Slot<'_> {
        Slot {
            kind: self.kind,
            id: &self.id,
            role: self.role,
        }
    }
}

struct Pictured(Managed);

impl FromRequestParts<SharedState> for Pictured {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &SharedState) -> Result<Self, Response> {
        Managed::among(parts, state, &KINDS).await.map(Self)
    }
}

fn roles_of(kind: &str) -> &'static [&'static str] {
    match kind {
        SEASON => &[POSTER, BANNER],
        SHOW => &ROLES,
        _ => &[POSTER, BACKDROP, LOGO, STILL],
    }
}

#[derive(Serialize)]
struct Pictures {
    #[serde(flatten)]
    chosen: Map<String, Value>,
    shown: Shown,
}

async fn chosen(
    State(state): State<SharedState>,
    ContentLocale(locale): ContentLocale,
    Pictured(Managed { kind, id, .. }): Pictured,
) -> Result<Json<Pictures>, Response> {
    let (mut urls, shown) = query(&state.db, move |pool| {
        let urls = db::art_chosen::chosen(&pool, kind, &id)?;
        Ok((urls, art_shown::shown(&pool, (kind, &id), locale)?))
    })
    .await?;
    let chosen = ROLES
        .into_iter()
        .map(|role| (role.to_string(), urls.remove(role).into()))
        .collect();
    Ok(Json(Pictures { chosen, shown }))
}

struct ReadIn {
    language: String,
    locale: &'static str,
}

impl FromRequestParts<SharedState> for ReadIn {
    type Rejection = !;

    async fn from_request_parts(parts: &mut Parts, state: &SharedState) -> Result<Self, !> {
        let AskedLocale(asked) = AskedLocale::from_request_parts(parts, state).await?;
        let ContentLocale(locale) = ContentLocale::from_request_parts(parts, state).await?;
        let language = settings::metadata_language_for(&state.settings, &state.config, asked);
        Ok(Self { language, locale })
    }
}

async fn offers(
    State(state): State<SharedState>,
    ReadIn { language, locale }: ReadIn,
    Pictured(Managed { kind, id, .. }): Pictured,
) -> Result<Json<Offers>, Response> {
    let Some(api_key) = state.config.tmdb_api_key.clone() else {
        return Ok(Json(Offers::default()));
    };
    let offered = blocking(move || {
        let asker = Asker {
            api_key: &api_key,
            language: &language,
            locale,
        };
        Ok(art_offers::offers(&state.db, (kind, &id), asker))
    })
    .await?;
    offered
        .map(Json)
        .map_err(|unanswered| json_error(StatusCode::BAD_GATEWAY, &format!("{unanswered:#}")))
}

struct Asked {
    user: User,
    target: Target,
}

impl FromRequestParts<SharedState> for Asked {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &SharedState) -> Result<Self, Response> {
        let Pictured(Managed {
            user,
            kind,
            id,
            path,
        }) = Pictured::from_request_parts(parts, state).await?;
        let role = roles_of(kind)
            .iter()
            .copied()
            .find(|role| path.get("role").is_some_and(|asked| asked == role));
        let Some(role) = role else {
            return Err(not_found(&user));
        };
        Ok(Self {
            user,
            target: Target { kind, id, role },
        })
    }
}

async fn choose(
    State(state): State<SharedState>,
    Asked { user, target }: Asked,
    body: Bytes,
) -> Result<Response, Response> {
    if body.is_empty() {
        let locale = i18n::user_locale(&user);
        return Err(lerr(locale, StatusCode::BAD_REQUEST, "error.emptyBody"));
    }
    let choice = blocking(move || art_chosen::choose(&state, target.slot(), &body)).await?;
    answer(&user, choice)
}

#[derive(Deserialize)]
struct Linked {
    url: String,
}

async fn choose_link(
    State(state): State<SharedState>,
    Asked { user, target }: Asked,
    Json(Linked { url }): Json<Linked>,
) -> Result<Response, Response> {
    let choice = blocking(move || art_chosen::choose_link(&state, target.slot(), &url)).await?;
    answer(&user, choice)
}

#[derive(Deserialize)]
struct Offered {
    file: String,
}

async fn choose_offered(
    State(state): State<SharedState>,
    Asked { user, target }: Asked,
    Json(Offered { file }): Json<Offered>,
) -> Result<Response, Response> {
    let choice = blocking(move || art_chosen::choose_offered(&state, target.slot(), &file)).await?;
    answer(&user, choice)
}

fn answer(user: &User, choice: Choice) -> Result<Response, Response> {
    let locale = i18n::user_locale(user);
    match choice {
        Choice::Shown(url) => Ok(Json(json!({ "url": url })).into_response()),
        Choice::Unreadable => Err(lerr(
            locale,
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "error.imageUnreadable",
        )),
        Choice::Unreachable => Err(lerr(
            locale,
            StatusCode::UNPROCESSABLE_ENTITY,
            "error.imageUnreachable",
        )),
        Choice::NoSuchTitle => Err(not_found(user)),
    }
}

async fn reset(
    State(state): State<SharedState>,
    Asked { user, target }: Asked,
) -> Result<Response, Response> {
    let was_reset = blocking(move || art_chosen::reset(&state, target.slot())).await?;
    was_reset.then(|| StatusCode::NO_CONTENT.into_response()).ok_or_else(|| not_found(&user))
}
