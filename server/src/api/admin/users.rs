//! Member management: the full account list plus permission, username and
//! library-grant edits and account removal (the "Membres & partage" table). The
//! reset and verification links the owner mints live in `users/links.rs`, with
//! the invitation of an account that waits, and the edit of a member in
//! `users/update.rs`.

mod kids;
pub(super) mod links;
mod restrictions;
mod update;

use std::collections::BTreeSet;

use axum::extract::{Path as AxPath, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;

use crate::api::error::lerr;
use crate::api::permission::UsersManager;
use crate::api::util::query;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{LibraryScope, User};
use crate::state::SharedState;
use axum::routing::{get, patch, post};
use axum::Router;

use update::{update_user, UpdateUserBody};

/// Admin user management. Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/users", get(list_users))
        .route(
            "/users/{id}",
            patch(kids::update_member).delete(delete_user),
        )
        .route("/kids", post(kids::create))
        .route("/users/{id}/reset", post(links::reset_user))
        .route("/users/{id}/invitation", post(links::invite_user))
        .route(
            "/users/{id}/email-verification",
            post(links::send_email_verification),
        )
        .route("/users/{id}/pin", axum::routing::delete(clear_user_pin))
        .route("/users/{id}/restrictions", get(restrictions::restrictions))
        .route(
            "/users/{id}/restrictions/level",
            axum::routing::put(restrictions::set_level),
        )
        .route(
            "/users/{id}/restrictions/country",
            axum::routing::put(restrictions::set_country),
        )
        .route(
            "/users/{id}/restrictions/titles/{title}",
            axum::routing::put(restrictions::set_title_rule),
        )
}

async fn target_or_404(state: &SharedState, user: &User, id: &str) -> Result<User, Response> {
    let id = id.to_string();
    query(&state.db, move |pool| db::user_by_id(&pool, &id))
        .await?
        .ok_or_else(|| {
            lerr(
                super::user_locale(user),
                StatusCode::NOT_FOUND,
                "error.userNotFound",
            )
        })
}

async fn target_that_does_not_wait(
    state: &SharedState,
    user: &User,
    id: &str,
) -> Result<User, Response> {
    let target = target_or_404(state, user, id).await?;
    let named = id.to_string();
    let (waits, kids) = query(&state.db, move |pool| {
        Ok((
            db::account_waits(&pool, &named)?,
            db::is_kids_profile(&pool, &named)?,
        ))
    })
    .await?;
    let refusal = match (waits, kids) {
        (true, _) => "admin.accountWaiting",
        (false, true) => "admin.kidsNoCredential",
        (false, false) => return Ok(target),
    };
    Err(lerr(
        super::user_locale(user),
        StatusCode::CONFLICT,
        refusal,
    ))
}

/// `GET /api/admin/users` → full member list (the "Membres & partage" table).
/// An account that waits on an invitation says so, with where it stands.
pub async fn list_users(
    State(state): State<SharedState>,
    _: UsersManager,
) -> Result<Response, Response> {
    let engine = state.clone();
    let (mut users, library_count) = query(&state.db, move |pool| {
        let (libraries, _, _) = engine.listings.totals.counts(&pool)?;
        Ok((db::admin_users(&pool)?, libraries))
    })
    .await?;
    for u in &mut users {
        u.online = state.playback.user_online(&u.id);
    }
    Ok(Json(crate::api::dto::AdminUsers {
        users,
        library_count,
    })
    .into_response())
}

const MAX_GRANTED_LIBRARIES: usize = 256;

pub(super) fn library_scope(granted: Option<Vec<String>>) -> Option<LibraryScope> {
    let Some(ids) = granted else {
        return Some(LibraryScope::All);
    };
    if ids.len() > MAX_GRANTED_LIBRARIES {
        return None;
    }
    let mut seen = BTreeSet::new();
    Some(LibraryScope::Only(
        ids.into_iter()
            .filter(|id| !id.trim().is_empty())
            .filter(|id| seen.insert(id.clone()))
            .collect(),
    ))
}

/// `DELETE /api/admin/users/:id` → remove an account.
pub async fn delete_user(
    State(state): State<SharedState>,
    UsersManager(user): UsersManager,
    AxPath(id): AxPath<String>,
) -> Result<Response, Response> {
    if id == user.id {
        return Err(lerr(
            super::user_locale(&user),
            StatusCode::BAD_REQUEST,
            "admin.cantDeleteSelf",
        ));
    }
    target_or_404(&state, &user, &id).await?;
    query(&state.db, move |pool| db::delete_user(&pool, &id)).await?;
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// `DELETE /api/admin/users/:id/pin` → clear a user's profile PIN. The PIN is a
/// local convenience lock, not the credential, so clearing is the only verb the
/// owner needs; remembered devices re-lock and ask for the credential on the
/// next switch-in.
pub async fn clear_user_pin(
    State(state): State<SharedState>,
    UsersManager(user): UsersManager,
    AxPath(id): AxPath<String>,
) -> Result<Response, Response> {
    target_or_404(&state, &user, &id).await?;
    let id3 = id.clone();
    query(&state.db, move |pool| {
        db::set_user_pin(&pool, &id3, None)?;
        db::clear_pin_attempts(&pool, &id3)?;
        db::reset_access_pin_verified(&pool, &id3)
    })
    .await?;
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(StatusCode::NO_CONTENT.into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_member_is_granted_every_library_or_a_list_of_at_most_256() {
        let granted =
            |count: usize| library_scope(Some((0..count).map(|n| n.to_string()).collect()));

        assert!(matches!(library_scope(None), Some(LibraryScope::All)));
        assert!(granted(256).is_some());
        assert!(granted(257).is_none());
    }
}
