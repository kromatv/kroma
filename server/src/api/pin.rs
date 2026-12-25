//! Profile PIN handlers + brute-force lockout.
//!
//! An optional per-account PIN that locks a remembered profile on a shared TV. It
//! is **not** the credential (the bearer token from Quick Connect already grants
//! access) it only gates the local switch-in UX. Hashed with the same PBKDF2 as
//! passwords (its own random salt); the plaintext is never stored or logged.

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::api::accounts::credentials_body_limit;
use crate::api::accounts::AuthMember;
use crate::api::error::{cooldown, lerr};
use crate::api::extract::AuthUser;
use crate::api::util::{query, Answer};
use crate::db;
use crate::i18n::ReqLocale;
use crate::services::auth;
use crate::services::jobs::now_secs;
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

/// Seconds left on the account's cooldown, read from the row the guesses are
/// counted in rather than from this process's memory.
pub(crate) async fn lock_remaining(
    state: &SharedState,
    uid: &str,
) -> Result<Option<i64>, Response> {
    let uid = uid.to_string();
    let recorded = query(&state.db, move |pool| db::pin_attempts(&pool, &uid)).await?;
    Ok(left_of(recorded.locked_until, now_secs()))
}

fn left_of(locked_until: i64, now: i64) -> Option<i64> {
    (locked_until > now).then(|| locked_until - now)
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
    Ok(left_of(reserved.locked_until, rule.now).map_or(Verdict::Wrong, Verdict::Locked))
}

pub(crate) async fn reset(state: &SharedState, uid: &str) {
    let uid = uid.to_string();
    let _ = query(&state.db, move |pool| db::clear_pin_attempts(&pool, &uid)).await;
}

pub(crate) fn locked_response(loc: &str, secs: i64) -> Response {
    cooldown(loc, "auth.pinLocked", secs)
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
) -> Answer<StatusCode> {
    if let Some(secs) = lock_remaining(&state, &user.id).await? {
        return Err(locked_response(loc, secs));
    }
    // No PIN set → nothing to gate; succeed so a PIN cleared elsewhere never
    // strands a profile the TV still thinks is locked.
    let Some(hash) = fetch_hash(&state, &user.id).await? else {
        reset(&state, &user.id).await;
        return Ok(StatusCode::NO_CONTENT);
    };
    guess(&state, &user.id, || auth::verify_password(&body.pin, &hash))
        .await?
        .refusing(loc, "auth.pinIncorrect")?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
pub struct SetPinBody {
    pub pin: String,
    pub current: Option<String>,
}

/// `PATCH /api/auth/me/pin` (Bearer) `{ pin, current? }` → `{ user }`. Sets or
/// rotates the caller's own PIN. Self-service, so web/mobile can manage it.
pub async fn set_pin(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(mut user): AuthMember,
    Json(body): Json<SetPinBody>,
) -> Answer<Json<Value>> {
    if !is_valid_pin(&body.pin) {
        return Err(lerr(loc, StatusCode::BAD_REQUEST, "auth.pinInvalid"));
    }
    check_current_pin(&state, &user.id, body.current.as_deref())
        .await?
        .refusing(loc, "auth.pinCurrentWrong")?;
    let hash = auth::hash_password(&body.pin);
    let uid = user.id.clone();
    query(&state.db, move |pool| {
        db::set_user_pin(&pool, &uid, Some(&hash))
    })
    .await?;
    // Re-lock every remembered device: the new PIN must be re-confirmed on the
    // next switch-in (their access tokens lose their pin-verified flag).
    let uid = user.id.clone();
    let _ = query(&state.db, move |pool| {
        db::reset_access_pin_verified(&pool, &uid)
    })
    .await;
    reset(&state, &user.id).await;
    user.has_pin = true;
    Ok(Json(json!({ "user": user })))
}

#[derive(Debug, Deserialize)]
pub struct DeletePinBody {
    pub current: Option<String>,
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
) -> Answer<Json<Value>> {
    let has_pin = fetch_hash(&state, &user.id).await?.is_some();
    match body.password.as_deref().filter(|_| has_pin) {
        Some(password) => check_password(&state, &user.id, password, loc).await?,
        None => check_current_pin(&state, &user.id, body.current.as_deref())
            .await?
            .refusing(loc, "auth.pinCurrentWrong")?,
    }
    if has_pin {
        let uid = user.id.clone();
        query(&state.db, move |pool| db::set_user_pin(&pool, &uid, None)).await?;
    }
    user.has_pin = false;
    Ok(Json(json!({ "user": user })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cooldown_is_over_the_second_it_ends() {
        assert_eq!(left_of(11, 10), Some(1));
        assert_eq!(left_of(10, 10), None);
    }
}
