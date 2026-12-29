//! The features an owner can turn on and off, and who has each one.

use std::collections::BTreeSet;

use axum::extract::{FromRequest, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, put};
use axum::{Json, Router};

use crate::api::dto::{FlagView, FlagsView};
use crate::api::error::{json_error, lerr_for};
use crate::api::permission::SettingsManager;
use crate::api::util::query;
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::model::flags::{Audience, Flag};
use crate::model::{PublicUser, User};
use crate::services::flags;
use crate::state::SharedState;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/flags", get(list))
        .route("/flags/{key}", put(choose))
}

/// `GET /api/admin/flags` → every flag in the caller's language with who has
/// it, and the accounts one can be given to, Kids profiles included.
pub async fn list(
    State(state): State<SharedState>,
    SettingsManager(user): SettingsManager,
    ReqLocale(requested): ReqLocale,
) -> Result<Json<FlagsView>, Response> {
    let spoken = user.language.as_deref().and_then(i18n::normalize);
    let locale = spoken.unwrap_or(requested);
    let people = people(&state).await?;
    let view = |flag: &Flag| FlagView {
        key: flag.key(),
        stage: flag.stage(),
        name: i18n::t(locale, &format!("flags.{}", flag.key()), &[]),
        hint: i18n::t(locale, &format!("flags.{}Hint", flag.key()), &[]),
        audience: flags::audience(&state, *flag),
    };
    Ok(Json(FlagsView {
        flags: Flag::ALL.iter().map(view).collect(),
        people,
    }))
}

#[derive(FromRequest)]
#[from_request(state(SharedState))]
struct Choice {
    state: State<SharedState>,
    user: SettingsManager,
    key: Path<String>,
    audience: Json<Audience>,
}

/// `PUT /api/admin/flags/:key`, the body being who has the feature from now on
/// → 204, and `flags.updated` to every signed-in app. An id that names no
/// account is left out. `404` for a flag this server does not have, and `400`
/// for a list that names nobody.
async fn choose(request: Choice) -> Result<StatusCode, Response> {
    let (State(state), Path(key)) = (request.state, request.key);
    let flag = Flag::named(&key)
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no such feature flag"))?;
    let audience = match request.audience.0 {
        Audience::Accounts { accounts } => Audience::Accounts {
            accounts: known_among(&state, &request.user.0, accounts).await?,
        },
        whole => whole,
    };
    flags::choose(&state, flag, &audience);
    Ok(StatusCode::NO_CONTENT)
}

async fn known_among(
    state: &SharedState,
    owner: &User,
    accounts: BTreeSet<String>,
) -> Result<BTreeSet<String>, Response> {
    let ids = people(state).await?.into_iter().map(|person| person.id);
    let known: BTreeSet<String> = ids.filter(|id| accounts.contains(id)).collect();
    if known.is_empty() {
        let refused = StatusCode::BAD_REQUEST;
        return Err(lerr_for(owner, refused, "admin.featureForNobody"));
    }
    Ok(known)
}

async fn people(state: &SharedState) -> Result<Vec<PublicUser>, Response> {
    let household = query(&state.db, |pool| db::household(&pool)).await?;
    let public = |user: User| PublicUser {
        id: user.id,
        username: user.username,
        avatar_url: user.avatar_url,
        has_pin: user.has_pin,
    };
    Ok(household.into_iter().map(public).collect())
}
