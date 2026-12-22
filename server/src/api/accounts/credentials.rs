//! Password credentials: registration, sign-in and the password change.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use super::AuthMember;
use crate::api::error::{cooldown, lerr};
use crate::api::extract::AuthToken;
use crate::api::util::{client_ip, query};
use crate::db;
use crate::i18n::ReqLocale;
use crate::services::auth;
use crate::services::loginguard;
use crate::state::SharedState;

use super::registration::{from_lan, open_account, registrant, Arrival};
use super::{issue_tokens, ThisDevice};

pub(crate) const MIN_PASSWORD_LEN: usize = 8;

#[derive(Debug, Deserialize)]
pub struct RegisterBody {
    pub email: String,
    pub username: String,
    pub password: String,
    #[serde(rename = "inviteToken", default)]
    pub invite_token: Option<String>,
}

/// `POST /api/auth/register` → `{ token, user }`. The first account ever created is
/// the owner, granted in the insert itself so that two registrations in flight
/// against an empty server cannot both claim it; after that a valid `inviteToken`
/// is required and grants its permissions. The invitation of an account that
/// waits creates nobody: that account takes the password, the name and the
/// address sent here, and keeps its id (ACCT-96 to ACCT-98). The owner can only
/// be claimed from a loopback or private address, so a server exposed before
/// first run is not handed to whoever reaches it first.
pub async fn register(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    ThisDevice(device): ThisDevice,
    headers: HeaderMap,
    Json(body): Json<RegisterBody>,
) -> Result<Response, Response> {
    let who = registrant(&body)
        .ok_or_else(|| lerr(loc, StatusCode::BAD_REQUEST, "auth.registerInvalid"))?;
    let arrival = Arrival {
        who,
        invite: body.invite_token,
        is_local: from_lan(&state, &headers, &addr),
    };
    let user = open_account(&state, loc, arrival).await?;
    Ok(issue_tokens(state, user, device).await)
}

#[derive(Debug, Deserialize)]
pub struct LoginBody {
    pub email: String,
    pub password: String,
}

fn dummy_hash() -> &'static str {
    static DUMMY: std::sync::LazyLock<String> =
        std::sync::LazyLock::new(|| auth::hash_password("timing-equaliser-not-a-real-secret"));
    &DUMMY
}

/// `POST /api/auth/login` → `{ token, user }`. Accepts email or username.
/// Brute-force guarded per source IP (see [`loginguard`]): consecutive failures
/// lock the IP out for an escalating cooldown, answered `429` with a `retryAfter`.
pub async fn login(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    ThisDevice(device): ThisDevice,
    headers: HeaderMap,
    Json(body): Json<LoginBody>,
) -> Response {
    let ip = client_ip(&headers, &addr, &state.config.trusted_proxies);
    let armed = match loginguard::reserve(&ip) {
        Ok(armed) => armed,
        Err(secs) => return cooldown(loc, "auth.loginLocked", secs),
    };

    let user = match account_for(&state, &body).await {
        Ok(Some(user)) => user,
        Ok(None) => return login_failed(armed, loc),
        Err(resp) => return resp,
    };
    loginguard::reset(&ip);
    if !password_admits(&state, &user) {
        return lerr(loc, StatusCode::FORBIDDEN, "sso.passwordOff");
    }
    issue_tokens(state, user, device.clone()).await
}

// Same response, and the same cost, whether the account is unknown or the
// password is wrong: verify against a fixed hash on the miss path so the
// reply time does not say which accounts exist.
async fn account_for(
    state: &SharedState,
    body: &LoginBody,
) -> Result<Option<crate::model::User>, Response> {
    let identifier = body.email.trim().to_string();
    let found = query(&state.db, move |pool| {
        db::find_user_by_login(&pool, &identifier)
    })
    .await?;
    let stored = found
        .as_ref()
        .map_or(dummy_hash(), |(_, hash)| hash.as_str());
    let right = auth::verify_password(&body.password, stored);
    Ok(found.filter(|_| right).map(|(user, _)| user))
}

// Whoever can change the sign-in settings keeps their password whatever those
// settings say, so a provider that is down never locks the server.
fn password_admits(state: &SharedState, user: &crate::model::User) -> bool {
    crate::api::sso::sign_in_config(state).password()
        || user
            .permissions
            .contains(&crate::model::Permission::SettingsManage)
}

fn login_failed(armed: i64, loc: &str) -> Response {
    if armed > 0 {
        cooldown(loc, "auth.loginLocked", armed)
    } else {
        lerr(loc, StatusCode::UNAUTHORIZED, "auth.invalidCredentials")
    }
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordBody {
    pub current: String,
    pub next: String,
}

/// `PATCH /api/auth/me/password` (Bearer) `{ current, next }` → 204. Every other
/// session and device token is revoked (a rotation is how a user evicts a stolen
/// credential) while the caller's own session keeps working.
pub async fn change_password(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthToken(keep): AuthToken,
    AuthMember(user): AuthMember,
    Json(body): Json<ChangePasswordBody>,
) -> Response {
    if body.next.len() < MIN_PASSWORD_LEN {
        return lerr(loc, StatusCode::BAD_REQUEST, "auth.passwordTooShort");
    }
    let uid = user.id.clone();
    let stored = match query(&state.db, move |pool| db::user_password_hash(&pool, &uid)).await {
        Ok(Some(h)) => h,
        Ok(None) => return lerr(loc, StatusCode::NOT_FOUND, "auth.invalidCredentials"),
        Err(resp) => return resp,
    };
    if !auth::verify_password(&body.current, &stored) {
        return lerr(loc, StatusCode::UNAUTHORIZED, "auth.passwordCurrentWrong");
    }
    let hash = auth::hash_password(&body.next);
    let uid = user.id.clone();
    if let Err(resp) = query(&state.db, move |pool| {
        db::set_user_password(&pool, &uid, &hash)
    })
    .await
    {
        return resp;
    }
    // Best-effort: failing to evict the other credentials must not fail the change.
    let uid = user.id.clone();
    let _ = query(&state.db, move |pool| {
        db::revoke_other_sessions(&pool, &uid, &keep)
    })
    .await;
    StatusCode::NO_CONTENT.into_response()
}
