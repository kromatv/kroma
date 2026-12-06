//! Profile PIN handlers + brute-force lockout.
//!
//! An optional per-account PIN that locks a remembered profile on a shared TV. It
//! is **not** the credential (the bearer token from Quick Connect already grants
//! access) it only gates the local switch-in UX. Hashed with the same PBKDF2 as
//! passwords (its own random salt); the plaintext is never stored or logged.

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::accounts::AuthMember;
use crate::api::accounts::credentials_body_limit;
use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::api::util::query;
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::services::auth;
use crate::state::SharedState;
use axum::routing::{patch, post};
use axum::Router;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route(
            "/auth/pin/verify",
            post(verify_pin).layer(credentials_body_limit()),
        )
        .route(
            "/auth/me/pin",
            patch(set_pin)
                .delete(delete_pin)
                .layer(credentials_body_limit()),
        )
}

// Every client keypad enforces this length (auto-submit on the last digit).
const PIN_LEN: usize = 4;

// Entropy is intentionally low (a D-pad keypad); `verify_pin` rate-limits below
// to compensate.
fn is_valid_pin(pin: &str) -> bool {
    pin.len() == PIN_LEN && pin.bytes().all(|b| b.is_ascii_digit())
}

const PIN_MAX_FAILS: i64 = 5;
const PIN_COOLDOWN_SECS: i64 = 30;

fn now_secs() -> i64 {
    time::OffsetDateTime::now_utc().unix_timestamp()
}

/// Seconds left on the account's cooldown, read from the row the guesses are
/// counted in rather than from this process's memory.
pub(crate) async fn lock_remaining(
    state: &SharedState,
    uid: &str,
) -> Result<Option<i64>, Response> {
    let uid = uid.to_string();
    let recorded = query(&state.db, move |pool| db::pin_attempts(&pool, &uid)).await?;
    let rem = recorded.locked_until - now_secs();
    Ok((rem > 0).then_some(rem))
}

/// How one guess at a PIN or a password under the cooldown came out.
pub(crate) enum Verdict {
    Right,
    Wrong,
    Locked(i64),
}

impl Verdict {
    /// `Ok` for a right guess, else the answer a caller sends: `wrong` as a
    /// 401, or the cooldown as a 429 with its `retryAfter`.
    pub(crate) fn refusing(self, loc: &str, wrong: &str) -> Result<(), Response> {
        match self {
            Verdict::Right => Ok(()),
            Verdict::Wrong => Err(lerr(loc, StatusCode::UNAUTHORIZED, wrong)),
            Verdict::Locked(secs) => Err(locked_response(loc, secs)),
        }
    }
}

/// Checks one guess for `uid` with `right`, spending its place in the
/// allowance first, so guesses sent together cannot all be checked before the
/// first wrong one is counted. A right guess clears the count; a guess made
/// while a cooldown runs is never checked. A fixed window once the count
/// reaches `PIN_MAX_FAILS`, with no escalating backoff.
pub(crate) async fn guess(
    state: &SharedState,
    uid: &str,
    right: impl FnOnce() -> bool,
) -> Result<Verdict, Response> {
    let now = now_secs();
    let rule = db::PinRule {
        max_fails: PIN_MAX_FAILS,
        now,
        locked_until: now + PIN_COOLDOWN_SECS,
    };
    let owner = uid.to_string();
    let reserved = query(&state.db, move |pool| {
        db::reserve_pin_attempt(&pool, &owner, rule)
    })
    .await?;
    let Some(reserved) = reserved else {
        let secs = lock_remaining(state, uid).await?.unwrap_or(1);
        return Ok(Verdict::Locked(secs));
    };
    if right() {
        reset(state, uid).await;
        return Ok(Verdict::Right);
    }
    match reserved.locked_until - rule.now {
        secs if secs > 0 => Ok(Verdict::Locked(secs)),
        _ => Ok(Verdict::Wrong),
    }
}

pub(crate) async fn reset(state: &SharedState, uid: &str) {
    let uid = uid.to_string();
    let _ = query(&state.db, move |pool| db::clear_pin_attempts(&pool, &uid)).await;
}

pub(crate) fn locked_response(loc: &str, secs: i64) -> Response {
    (
        StatusCode::TOO_MANY_REQUESTS,
        Json(json!({ "error": i18n::t(loc, "auth.pinLocked", &[]), "retryAfter": secs })),
    )
        .into_response()
}

pub(crate) async fn fetch_hash(state: &SharedState, uid: &str) -> Result<Option<String>, Response> {
    let uid = uid.to_string();
    match query(&state.db, move |pool| db::user_pin_hash(&pool, &uid)).await {
        Ok(h) => Ok(h),
        Err(resp) => Err(resp),
    }
}

async fn check_current_pin(
    state: &SharedState,
    uid: &str,
    typed: Option<&str>,
) -> Result<Verdict, Response> {
    let Some(hash) = fetch_hash(state, uid).await? else {
        return Ok(Verdict::Right);
    };
    guess(state, uid, || {
        typed.is_some_and(|c| auth::verify_password(c, &hash))
    })
    .await
}

#[derive(Debug, Deserialize)]
pub struct VerifyPinBody {
    pub pin: String,
}

/// `POST /api/auth/pin/verify` (Bearer) `{ pin }` → 204 on match, 401 on
/// mismatch, 429 while locked out. The TV holds the paired token and posts the
/// typed PIN before switching into a locked profile.
pub async fn verify_pin(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthUser(user): AuthUser,
    Json(body): Json<VerifyPinBody>,
) -> Response {
    match lock_remaining(&state, &user.id).await {
        Ok(Some(secs)) => return locked_response(loc, secs),
        Ok(None) => {}
        Err(resp) => return resp,
    }
    let stored = match fetch_hash(&state, &user.id).await {
        Ok(h) => h,
        Err(resp) => return resp,
    };
    // No PIN set → nothing to gate; succeed so a PIN cleared elsewhere never
    // strands a profile the TV still thinks is locked.
    let Some(hash) = stored else {
        reset(&state, &user.id).await;
        return StatusCode::NO_CONTENT.into_response();
    };
    let checked = guess(&state, &user.id, || auth::verify_password(&body.pin, &hash)).await;
    match checked.and_then(|verdict| verdict.refusing(loc, "auth.pinIncorrect")) {
        Ok(()) => StatusCode::NO_CONTENT.into_response(),
        Err(resp) => resp,
    }
}

#[derive(Debug, Deserialize)]
pub struct SetPinBody {
    pub pin: String,
    #[serde(default)]
    pub current: Option<String>,
}

/// `PATCH /api/auth/me/pin` (Bearer) `{ pin, current? }` → `{ user }`. Sets or
/// rotates the caller's own PIN. Self-service, so web/mobile can manage it.
pub async fn set_pin(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(mut user): AuthMember,
    Json(body): Json<SetPinBody>,
) -> Response {
    if !is_valid_pin(&body.pin) {
        return lerr(loc, StatusCode::BAD_REQUEST, "auth.pinInvalid");
    }
    let proven = check_current_pin(&state, &user.id, body.current.as_deref()).await;
    if let Err(resp) = proven.and_then(|verdict| verdict.refusing(loc, "auth.pinCurrentWrong")) {
        return resp;
    }
    let hash = auth::hash_password(&body.pin);
    let uid = user.id.clone();
    if let Err(resp) = query(&state.db, move |pool| {
        db::set_user_pin(&pool, &uid, Some(&hash))
    })
    .await
    {
        return resp;
    }
    // Re-lock every remembered device: the new PIN must be re-confirmed on the
    // next switch-in (their access tokens lose their pin-verified flag).
    let uid = user.id.clone();
    let _ = query(&state.db, move |pool| {
        db::reset_access_pin_verified(&pool, &uid)
    })
    .await;
    reset(&state, &user.id).await;
    user.has_pin = true;
    Json(json!({ "user": user })).into_response()
}

#[derive(Debug, Deserialize)]
pub struct DeletePinBody {
    #[serde(default)]
    pub current: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
}

/// Refuse unless `password` is `uid`'s own, under the same cooldown a wrong
/// PIN earns.
pub(crate) async fn check_password(
    state: &SharedState,
    uid: &str,
    password: &str,
    loc: &str,
) -> Result<(), Response> {
    if let Some(secs) = lock_remaining(state, uid).await? {
        return Err(locked_response(loc, secs));
    }
    let owner = uid.to_string();
    let stored = query(&state.db, move |pool| db::user_password_hash(&pool, &owner)).await?;
    let right = || stored.is_some_and(|hash| auth::verify_password(password, &hash));
    guess(state, uid, right)
        .await?
        .refusing(loc, "auth.passwordCurrentWrong")
}

/// `DELETE /api/auth/me/pin` (Bearer) `{ current }` or `{ password }` →
/// `{ user }`. Clears the caller's PIN after verifying the current one, or the
/// account's password when the PIN is forgotten (idempotent when none is set).
pub async fn delete_pin(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(mut user): AuthMember,
    Json(body): Json<DeletePinBody>,
) -> Response {
    let existing = match fetch_hash(&state, &user.id).await {
        Ok(h) => h,
        Err(resp) => return resp,
    };
    let proven = match body.password.as_deref() {
        Some(password) if existing.is_some() => {
            check_password(&state, &user.id, password, loc).await
        }
        _ => check_current_pin(&state, &user.id, body.current.as_deref())
            .await
            .and_then(|verdict| verdict.refusing(loc, "auth.pinCurrentWrong")),
    };
    if let Err(resp) = proven {
        return resp;
    }
    if existing.is_some() {
        let uid = user.id.clone();
        if let Err(resp) = query(&state.db, move |pool| db::set_user_pin(&pool, &uid, None)).await {
            return resp;
        }
    }
    user.has_pin = false;
    Json(json!({ "user": user })).into_response()
}
