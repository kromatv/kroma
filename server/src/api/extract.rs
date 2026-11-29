//! HTTP request extractors. The `Authorization: Bearer <token>` reader lives
//! in `kroma-module-host`; re-exported here so existing call sites are unchanged.

use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::Response;
use kroma_module_host::json_error;

pub use kroma_module_host::bearer_from_headers;

use crate::api::util::blocking;
use crate::model::User;
use crate::services::account_cache::{AccountCache, Profile};
use crate::state::SharedState;

/// An authenticated user, from an `Authorization: Bearer <token>` header. A
/// missing, expired or unknown token yields `401`.
pub struct AuthUser(pub User);

/// The user the session gate resolved for this request, so the handler's
/// [`AuthUser`] does not resolve it a second time.
#[derive(Clone)]
pub(crate) struct Authenticated(pub User);

impl FromRequestParts<SharedState> for AuthUser {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        if let Some(Authenticated(user)) = parts.extensions.get::<Authenticated>() {
            return Ok(AuthUser(user.clone()));
        }
        let token = bearer_from_headers(&parts.headers)
            .ok_or_else(|| json_error(StatusCode::UNAUTHORIZED, "missing bearer token"))?;
        match session_user(state, token).await {
            Ok(Some(user)) => Ok(AuthUser(user)),
            _ => Err(json_error(
                StatusCode::UNAUTHORIZED,
                "invalid or expired session",
            )),
        }
    }
}

/// The user behind the live session `token`: from memory when the account
/// cache holds it, otherwise read on a blocking thread.
pub async fn session_user(state: &SharedState, token: String) -> Result<Option<User>, Response> {
    from_account_cache(state, SessionOf(token)).await
}

/// `user_id`'s profile, as [`session_user`] answers a session.
pub async fn profile_of(state: &SharedState, user_id: String) -> Result<Profile, Response> {
    from_account_cache(state, ProfileOf(user_id)).await
}

trait Asked: Send + 'static {
    type Found: Send + 'static;

    fn remembered(&self, cache: &AccountCache) -> Option<Self::Found>;

    fn read(&self, cache: &AccountCache) -> anyhow::Result<Self::Found>;
}

struct SessionOf(String);

impl Asked for SessionOf {
    type Found = Option<User>;

    fn remembered(&self, cache: &AccountCache) -> Option<Option<User>> {
        cache.remembered_user(&self.0).map(Some)
    }

    fn read(&self, cache: &AccountCache) -> anyhow::Result<Option<User>> {
        cache.session_user(&self.0)
    }
}

struct ProfileOf(String);

impl Asked for ProfileOf {
    type Found = Profile;

    fn remembered(&self, cache: &AccountCache) -> Option<Profile> {
        cache.remembered_profile(&self.0)
    }

    fn read(&self, cache: &AccountCache) -> anyhow::Result<Profile> {
        cache.profile(&self.0)
    }
}

async fn from_account_cache<A: Asked>(state: &SharedState, asked: A) -> Result<A::Found, Response> {
    if let Some(found) = asked.remembered(&state.account_cache) {
        return Ok(found);
    }
    let engine = state.clone();
    blocking(move || asked.read(&engine.account_cache)).await
}

/// The token a request authenticated with, for the handlers that must name the
/// caller's own session rather than merely its user - revoking every *other*
/// credential, or flagging one device `current`. Rejects with the same `401` as
/// [`AuthUser`], which it is always paired with.
pub struct AuthToken(pub String);

impl<S: Send + Sync> FromRequestParts<S> for AuthToken {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        bearer_from_headers(&parts.headers)
            .map(AuthToken)
            .ok_or_else(|| json_error(StatusCode::UNAUTHORIZED, "missing bearer token"))
    }
}
