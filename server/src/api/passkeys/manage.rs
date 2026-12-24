use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;

use crate::api::dto::PasskeyInfo;
use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::api::util::{query, Answer};
use crate::db;
use crate::i18n::ReqLocale;
use crate::state::SharedState;

/// `GET /api/auth/me/passkeys` (Bearer) → `PasskeyInfo[]`, newest first.
pub async fn list(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Answer<Json<Vec<PasskeyInfo>>> {
    let rows = query(&state.db, move |pool| db::list_passkeys(&pool, &user.id)).await?;
    let known = rows.into_iter().map(|r| PasskeyInfo {
        id: r.id,
        name: r.name,
        created_at: r.created_at,
        last_used: r.last_used,
    });
    Ok(Json(known.collect()))
}

/// `DELETE /api/auth/me/passkeys/:id` (Bearer) → 204, `404` if the id does not
/// belong to the caller, `409` if it is the account's last way in.
pub async fn remove(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Answer<StatusCode> {
    let config = crate::api::sso::sign_in_config(&state);
    let removed = query(&state.db, move |pool| {
        let mut means = db::sign_in_means(&pool, &user.id)?;
        means.passkeys -= 1;
        if !crate::api::sso::has_a_way_in(&config, &user, &means) {
            return Ok(None);
        }
        db::delete_passkey(&pool, &user.id, &id).map(Some)
    })
    .await?;
    match removed {
        Some(true) => Ok(StatusCode::NO_CONTENT),
        Some(false) => Err(lerr(loc, StatusCode::NOT_FOUND, "passkey.notFound")),
        None => Err(lerr(loc, StatusCode::CONFLICT, "sso.lastWayIn")),
    }
}
