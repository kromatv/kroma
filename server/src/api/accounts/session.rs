//! The session lifecycle: minting a device's token pair, exchanging and
//! relocking an access token, and the account's list of signed-in devices.

use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use super::AuthMember;
use crate::api::dto::{AuthResult, SessionInfo, SessionResult};
use crate::api::error::lerr;
use crate::api::extract::{bearer_from_headers, AuthToken, AuthUser};
use crate::api::pin;
use crate::api::util::{query, Answer};
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::model::User;
use crate::services::jobs::now_secs;
use crate::services::{auth, media_ticket};
use crate::state::SharedState;

use super::ThisDevice;

// Tagged `tokenInvalid` so the client can tell a dead token from a retryable
// wrong-PIN 401 and send the user to re-login instead of looping on the PIN screen.
fn token_invalid(loc: &str) -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({ "error": i18n::t(loc, "auth.tokenInvalid", &[]), "tokenInvalid": true })),
    )
        .into_response()
}

#[derive(Debug, Deserialize, Default)]
pub struct LogoutBody {
    #[serde(rename = "accessToken", default)]
    pub access_token: Option<String>,
}

/// `POST /api/auth/logout` → 204. Revokes the bearer session and, when provided, the
/// device's access token; a no-op for missing or unknown tokens.
pub async fn logout(
    State(state): State<SharedState>,
    headers: HeaderMap,
    body: Option<Json<LogoutBody>>,
) -> Response {
    if let Some(token) = bearer_from_headers(&headers) {
        let _ = query(&state.db, move |pool| db::delete_session(&pool, &token)).await;
    }
    if let Some(access) = body
        .and_then(|b| b.0.access_token)
        .filter(|t| !t.is_empty())
    {
        let _ = query(&state.db, move |pool| {
            db::delete_access_token(&pool, &access)
        })
        .await;
    }
    StatusCode::NO_CONTENT.into_response()
}

#[derive(Debug, Deserialize)]
pub struct RelockBody {
    #[serde(rename = "accessToken")]
    pub access_token: String,
}

/// `POST /api/auth/relock` `{ accessToken }` → 204. Clears the access token's
/// PIN-verified flag so the next switch-in re-prompts. Unauthenticated by design:
/// it only ever *reduces* the token's privilege.
pub async fn relock(State(state): State<SharedState>, Json(body): Json<RelockBody>) -> Response {
    let token = body.access_token.trim().to_string();
    if !token.is_empty() {
        let _ = query(&state.db, move |pool| {
            db::set_access_pin_verified(&pool, &token, false)
        })
        .await;
    }
    StatusCode::NO_CONTENT.into_response()
}

#[derive(Debug, Deserialize)]
pub struct ExchangeBody {
    #[serde(rename = "accessToken")]
    pub access_token: String,
    pub pin: Option<String>,
}

/// `POST /api/auth/token` `{ accessToken, pin? }` → `{ token, user }`. A PIN-locked
/// account whose token isn't PIN-verified must supply `pin`; a correct one marks
/// the token verified until the profile is switched away.
pub async fn exchange_token(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ThisDevice(device): ThisDevice,
    Json(body): Json<ExchangeBody>,
) -> Answer<Json<SessionResult>> {
    let access = body.access_token.trim().to_string();
    if access.is_empty() {
        return Err(token_invalid(loc));
    }
    let lookup = access.clone();
    let (user, pin_verified) = query(&state.db, move |pool| db::access_token_user(&pool, &lookup))
        .await?
        .ok_or_else(|| token_invalid(loc))?;
    if user.has_pin && !pin_verified {
        enforce_pin_gate(&state, loc, &user, &access, body.pin.as_deref()).await?;
    }

    // Also refreshes the device's labels: the UA captured at sign-in may be
    // unnameable, and a reader can change the device's language after it.
    let hints = device.clone();
    let token = auth::random_token();
    let expires_at = now_secs() + auth::SESSION_TTL_SECS;
    let token_db = token.clone();
    let uid = user.id.clone();
    let sess_access = access.clone();
    query(&state.db, move |pool| {
        db::renew_session(&pool, &token_db, &uid, expires_at, &sess_access, &hints)
    })
    .await?;
    let user = super::kids::session_user(&state, user).await?;
    Ok(Json(SessionResult {
        media_ticket: media_ticket::for_access_token(&state.media_ticket_key, &access),
        token,
        user,
    }))
}

async fn enforce_pin_gate(
    state: &SharedState,
    loc: &str,
    user: &User,
    access: &str,
    supplied_pin: Option<&str>,
) -> Result<(), Response> {
    if let Some(secs) = pin::lock_remaining(state, &user.id).await? {
        return Err(pin::locked_response(loc, secs));
    }
    match (supplied_pin, pin::fetch_hash(state, &user.id).await?) {
        // No PIN hash on record → nothing to gate (treat as verified).
        (_, None) => {}
        // No PIN supplied is a silent refresh, not a wrong attempt: ask for it
        // without counting a failure, so background refreshes can't trip the
        // brute-force lockout.
        (None, Some(_)) => {
            let error = i18n::t(loc, "auth.pinRequired", &[]);
            let asked = json!({ "error": error, "pinRequired": true });
            return Err((StatusCode::UNAUTHORIZED, Json(asked)).into_response());
        }
        (Some(pin), Some(hash)) => {
            pin::guess(state, &user.id, || auth::verify_password(pin, &hash))
                .await?
                .refusing(loc, "auth.pinIncorrect")?;
        }
    }
    pin::reset(state, &user.id).await;
    let tok = access.to_string();
    let _ = query(&state.db, move |pool| {
        db::set_access_pin_verified(&pool, &tok, true)
    })
    .await;
    Ok(())
}

/// `GET /api/auth/me/sessions` (Bearer) → `SessionInfo[]`. The account's live
/// signed-in devices, newest first, with the calling device flagged `current`.
pub async fn list_sessions(
    State(state): State<SharedState>,
    AuthToken(bearer): AuthToken,
    AuthUser(user): AuthUser,
) -> Answer<Json<Vec<SessionInfo>>> {
    let uid = user.id.clone();
    let rows = query(&state.db, move |pool| db::list_access_tokens(&pool, &uid)).await?;
    let current_id = query(&state.db, move |pool| db::session_device_id(&pool, &bearer)).await?;
    let mut out: Vec<SessionInfo> = rows
        .into_iter()
        .map(|r| SessionInfo {
            current: current_id.as_deref() == Some(r.id.as_str()),
            outdated: r.app.as_ref().is_some_and(|app| app.outdated()),
            id: r.id,
            user_agent: r.user_agent,
            created_at: r.created_at,
            last_seen: r.last_seen,
            app: r.app,
            address: r.address,
            via: r.via,
        })
        .collect();
    out.sort_by_key(|device| !device.current);
    Ok(Json(out))
}

/// `DELETE /api/auth/me/sessions` (Bearer) → 204. Signs every other device out
/// at once: each one's credential and sessions go, and the calling device keeps
/// its own.
pub async fn revoke_other_sessions(
    State(state): State<SharedState>,
    AuthToken(bearer): AuthToken,
    AuthMember(user): AuthMember,
) -> Answer<StatusCode> {
    query(&state.db, move |pool| {
        db::revoke_other_sessions(&pool, &user.id, &bearer)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/auth/me/sessions/:id` (Bearer) → 204. Revokes one of the account's
/// own devices by its non-secret id. `404` if the id isn't one of the caller's.
pub async fn revoke_session(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(user): AuthMember,
    Path(id): Path<String>,
) -> Answer<StatusCode> {
    let revoked = query(&state.db, move |pool| {
        db::delete_access_token_by_id(&pool, &user.id, &id)
    })
    .await?;
    if !revoked {
        return Err(lerr(loc, StatusCode::NOT_FOUND, "auth.sessionNotFound"));
    }
    Ok(StatusCode::NO_CONTENT)
}

pub(in crate::api) async fn mint_device_tokens(
    state: &SharedState,
    user_id: &str,
    hints: db::DeviceHints,
) -> Result<(String, String), Response> {
    let now = now_secs();

    let access = auth::random_token();
    let access_db = access.clone();
    let uid = user_id.to_string();
    let access_exp = now + auth::ACCESS_TTL_SECS;
    query(&state.db, move |pool| {
        db::create_access_token(&pool, &access_db, &uid, access_exp, true, &hints)
    })
    .await?;

    let token = auth::random_token();
    let token_db = token.clone();
    let uid = user_id.to_string();
    let session_exp = now + auth::SESSION_TTL_SECS;
    let sess_access = access.clone();
    query(&state.db, move |pool| {
        db::create_session(&pool, &token_db, &uid, session_exp, Some(&sess_access))
    })
    .await?;

    Ok((token, access))
}

/// Mints the token pair for a freshly authenticated `user`. The access token is
/// PIN-verified at birth: the sign-in already proved identity, so silent
/// refreshes work until the profile is switched away and re-locked.
pub(crate) async fn auth_result(
    state: &SharedState,
    user: User,
    hints: db::DeviceHints,
) -> Answer<AuthResult> {
    let (token, access) = mint_device_tokens(state, &user.id, hints).await?;

    let uid = user.id.clone();
    let _ = query(&state.db, move |pool| {
        let _ = db::touch_last_seen(&pool, &uid);
        Ok(())
    })
    .await;
    let user = super::kids::session_user(state, user).await?;
    Ok(AuthResult {
        media_ticket: media_ticket::for_access_token(&state.media_ticket_key, &access),
        token,
        access_token: access,
        user,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::test_app;

    #[tokio::test]
    async fn an_account_whose_pin_has_just_been_taken_off_passes_without_one() {
        let t = test_app();
        let user = db::user_by_id(&t.state.db, &t.user_id).unwrap().unwrap();

        let passed = enforce_pin_gate(&t.state, "en", &user, "its session", None).await;

        assert!(passed.is_ok());
    }
}
