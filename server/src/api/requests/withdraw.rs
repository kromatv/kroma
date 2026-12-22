use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::json;

use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::api::permission::require;
use crate::api::util::query;
use crate::db;
use crate::i18n;
use crate::infra::events::ServerEvent;
use crate::model::{MediaRequest, Permission, RequestStatus, User};
use crate::state::SharedState;

enum Outcome {
    Deleted,
    NotFound,
    Forbidden,
}

/// `DELETE /api/requests/:id` a manager deletes anything; a requester may
/// withdraw their own request while it is still pending.
pub async fn remove(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    require(&user, Permission::RequestsCreate)?;
    let loc = i18n::user_locale(&user);
    let asked = id.clone();
    let outcome = query(&state.db, move |pool| withdraw(&pool, &user, &asked)).await?;
    match outcome {
        Outcome::NotFound => Err(lerr(loc, StatusCode::NOT_FOUND, "error.requestNotFound")),
        Outcome::Forbidden => Err(lerr(loc, StatusCode::FORBIDDEN, "error.permissionDenied")),
        Outcome::Deleted => {
            state.events.publish(ServerEvent::RequestUpdated {
                id,
                status: "deleted".into(),
            });
            Ok(Json(json!({ "ok": true })).into_response())
        }
    }
}

fn withdraw(pool: &db::Pool, user: &User, id: &str) -> anyhow::Result<Outcome> {
    let request = db::get_request(&*pool.get()?, id)?;
    let Some(request) = request else {
        return Ok(Outcome::NotFound);
    };
    if !may_withdraw(user, &request) {
        return Ok(Outcome::Forbidden);
    }
    db::delete_request(pool, id)?;
    Ok(Outcome::Deleted)
}

fn may_withdraw(user: &User, request: &MediaRequest) -> bool {
    let is_own = request.requested_by.as_deref() == Some(user.id.as_str());
    user.can(Permission::RequestsManage) || (is_own && request.status == RequestStatus::Pending)
}
