//! Credential reset: the public check and redeem handlers, plus the sign-in
//! screen's "forgot password" request.

use std::net::SocketAddr;
use std::sync::LazyLock;

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::dto::ResetCheck;
use crate::api::error::lerr;
use crate::api::util::{client_ip, query};
use crate::db;
use crate::i18n::ReqLocale;
use crate::services::auth;
use crate::services::pairing::throttle::Throttle;
use crate::state::SharedState;

use super::credentials::MIN_PASSWORD_LEN;

/// Reset requests from one source IP per window: enough for a mistyped
/// identifier, not enough to spam the owner's member list.
static REQUEST_THROTTLE: LazyLock<Throttle> = LazyLock::new(|| Throttle::new(5, 600));

#[derive(Debug, Deserialize)]
pub struct ResetRequestBody {
    pub identifier: String,
}

/// `POST /api/auth/reset-request` `{ identifier }` → 204, always. The answer is
/// uniform whether or not the identifier names an account, so the sign-in
/// screen never reveals who is registered; a matching account is marked for the
/// owner, who mints the reset by hand.
pub async fn request_reset(
    State(state): State<SharedState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(body): Json<ResetRequestBody>,
) -> Response {
    let ip = client_ip(&headers, &addr, &state.config.trusted_proxies);
    if !REQUEST_THROTTLE.admit(&ip) {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }
    let identifier = body.identifier.trim().to_string();
    if identifier.is_empty() {
        return StatusCode::NO_CONTENT.into_response();
    }
    let _ = query(&state.db, move |pool| {
        db::request_reset_for_login(&pool, &identifier)
    })
    .await;
    StatusCode::NO_CONTENT.into_response()
}

#[derive(Debug, Deserialize)]
pub struct ResetBody {
    pub token: String,
    pub code: String,
    pub password: String,
}

fn is_open(reset: &db::CredentialReset) -> bool {
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    reset.used_at.is_none() && reset.expires_at > now
}

/// `GET /api/auth/reset/:token` → `{ valid, username? }`. Public, so the reset
/// page can greet the user without leaking their email.
pub async fn check_reset(
    State(state): State<SharedState>,
    Path(token): Path<String>,
) -> Result<Json<ResetCheck>, Response> {
    let reset = query(&state.db, move |pool| db::get_reset(&pool, &token)).await?;
    let usable = reset.filter(|r| is_open(r) && r.attempts < db::MAX_RESET_ATTEMPTS);
    let Some(reset) = usable else {
        return Ok(Json(ResetCheck {
            valid: false,
            username: None,
        }));
    };
    let user = query(&state.db, move |pool| db::user_by_id(&pool, &reset.user_id)).await;
    Ok(Json(ResetCheck {
        valid: true,
        username: user.ok().flatten().map(|user| user.username),
    }))
}

/// `POST /api/auth/reset` `{ token, code, password }` → 204. The link alone is
/// not enough; the user must also enter the code the owner read to them.
pub async fn redeem_reset(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    Json(body): Json<ResetBody>,
) -> Result<Response, Response> {
    let refused = |key| lerr(loc, StatusCode::BAD_REQUEST, key);
    if body.password.len() < MIN_PASSWORD_LEN {
        return Err(refused("auth.passwordTooShort"));
    }
    let token = body.token.trim().to_string();
    let user_id = redeemed(&state, token, &body.code)
        .await?
        .map_err(refused)?;
    replace_password(&state, user_id, &body.password).await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

type Redeemed = Result<String, &'static str>;

async fn redeemed(state: &SharedState, token: String, code: &str) -> Result<Redeemed, Response> {
    let asked = token.clone();
    let reset = query(&state.db, move |pool| db::get_reset(&pool, &asked)).await?;
    let Some(reset) = reset.filter(is_open) else {
        return Ok(Err("auth.resetInvalid"));
    };
    // Claim the attempt before the expensive verify, so a burst of concurrent
    // guesses cannot all read the same sub-cap count and slip past together.
    let guessed = token.clone();
    let attempt = query(&state.db, move |pool| {
        db::reserve_reset_attempt(&pool, &guessed)
    })
    .await?;
    if attempt.is_none() {
        return Ok(Err("auth.resetLocked"));
    }
    if !auth::verify_password(code, &reset.code_hash) {
        return Ok(Err("auth.resetInvalid"));
    }
    let user_id = query(&state.db, move |pool| db::consume_reset(&pool, &token)).await?;
    Ok(user_id.ok_or("auth.resetInvalid"))
}

async fn replace_password(
    state: &SharedState,
    user_id: String,
    password: &str,
) -> Result<(), Response> {
    let hash = auth::hash_password(password);
    let owner = user_id.clone();
    query(&state.db, move |pool| {
        db::set_user_password(&pool, &owner, &hash)
    })
    .await?;
    let _ = query(&state.db, move |pool| {
        db::revoke_all_sessions(&pool, &user_id)
    })
    .await;
    Ok(())
}
