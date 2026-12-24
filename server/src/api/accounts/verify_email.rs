//! Email verification: the public check and confirm handlers. No code here:
//! reaching the mailbox is itself the proof, so the link alone suffices. The
//! link verifies nothing once the account's address no longer matches the one
//! it was minted for (ADMIN-87).

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::dto::ResetCheck;
use crate::api::error::lerr;
use crate::api::util::{query, Answer};
use crate::db;
use crate::i18n::ReqLocale;
use crate::state::SharedState;

/// A token is usable only while unused, unexpired, and still naming the
/// account's current address.
async fn usable(state: &SharedState, token: &str) -> Answer<Option<(String, String)>> {
    let token = token.trim().to_string();
    let Some(v) = query(&state.db, move |pool| db::get_verification(&pool, &token)).await? else {
        return Ok(None);
    };
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    if v.used_at.is_some() || v.expires_at <= now {
        return Ok(None);
    }
    let uid = v.user_id.clone();
    let Some(user) = query(&state.db, move |pool| db::user_by_id(&pool, &uid)).await? else {
        return Ok(None);
    };
    if !user.email.eq_ignore_ascii_case(&v.email) {
        return Ok(None);
    }
    Ok(Some((v.user_id, user.username)))
}

/// `GET /api/auth/verify-email/:token` → `{ valid, username? }`, so the page can
/// greet the user without leaking their email.
pub async fn check_verification(
    State(state): State<SharedState>,
    Path(token): Path<String>,
) -> Answer<Json<ResetCheck>> {
    let username = usable(&state, &token).await?.map(|(_, username)| username);
    Ok(Json(ResetCheck {
        valid: username.is_some(),
        username,
    }))
}

#[derive(Debug, Deserialize)]
pub struct VerifyEmailBody {
    pub token: String,
}

/// `POST /api/auth/verify-email` `{ token }` → 204. A bare GET never consumes:
/// mail scanners prefetch links, and a prefetch must not verify anything.
pub async fn confirm_verification(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    Json(body): Json<VerifyEmailBody>,
) -> Answer<StatusCode> {
    let token = body.token.trim().to_string();
    query(&state.db, move |pool| {
        db::confirm_verification(&pool, &token)
    })
    .await?
    .ok_or_else(|| lerr(loc, StatusCode::BAD_REQUEST, "auth.verificationInvalid"))?;
    Ok(StatusCode::NO_CONTENT)
}
