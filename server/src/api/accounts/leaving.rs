//! The deletion of an account by its own holder (ACCT-29, ACCT-30).

use axum::extract::{FromRequest, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{delete, get};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};

use super::AuthMember;
use crate::api::error::lerr;
use crate::api::pin::check_password;
use crate::api::util::{Answer, query};
use crate::db::{self, Leaving};
use crate::i18n::ReqLocale;
use crate::infra::events::ServerEvent;
use crate::state::SharedState;

pub(super) fn routes() -> Router<SharedState> {
    Router::new()
        .route("/auth/me", delete(delete_me))
        .route("/auth/me/deletion", get(deletion))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Deletion {
    pub needs_password: bool,
    pub only_admin: bool,
}

async fn leaving_of(state: &SharedState, loc: &str, id: &str) -> Result<Leaving, Response> {
    let id = id.to_string();
    let leaving = query(&state.db, move |pool| db::leaving(&pool, &id)).await?;
    leaving.ok_or_else(|| lerr(loc, StatusCode::NOT_FOUND, "error.userNotFound"))
}

/// `GET /api/auth/me/deletion` (Bearer) → `{ needsPassword, onlyAdmin }`: what
/// deleting the caller's account asks of them, and whether it is refused
/// because nobody else could run the server.
pub async fn deletion(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(user): AuthMember,
) -> Answer<Json<Deletion>> {
    let found = leaving_of(&state, loc, &user.id).await?;
    Ok(Json(Deletion {
        needs_password: found.password,
        only_admin: found.only_admin,
    }))
}

#[derive(Debug, Deserialize)]
pub struct DeleteMeBody {
    #[serde(default)]
    pub password: String,
}

#[derive(FromRequest)]
#[from_request(state(SharedState))]
struct DeleteMe {
    state: State<SharedState>,
    loc: ReqLocale,
    user: AuthMember,
    body: Json<DeleteMeBody>,
}

/// `DELETE /api/auth/me` (Bearer) `{ password? }` → 204, the account gone with
/// every session, device and play it had. The password is asked of an account
/// that has one. `409` while the caller is the only admin of the server.
async fn delete_me(request: DeleteMe) -> Answer<StatusCode> {
    let (State(state), ReqLocale(loc)) = (request.state, request.loc);
    let (AuthMember(user), Json(body)) = (request.user, request.body);
    if leaving_of(&state, loc, &user.id).await?.password {
        check_password(&state, &user.id, &body.password, loc).await?;
    }
    let gone = query(&state.db, move |pool| {
        db::delete_own_account(&pool, &user.id)
    })
    .await?;
    if !gone {
        return Err(lerr(loc, StatusCode::CONFLICT, "account.deleteOnlyAdmin"));
    }
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(StatusCode::NO_CONTENT)
}
