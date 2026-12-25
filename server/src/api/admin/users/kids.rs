//! Kids profiles as an admin makes them (ACCT-122 to ACCT-124), the notice
//! the other adults without a PIN get (ACCT-134), and the one change the
//! member editor may never make to one: a right beyond watching (ACCT-127).

use std::collections::HashSet;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Deserialize;
use serde_json::json;

use super::restrictions::MemberCall;
use super::{UpdateUserBody, library_scope, update_user};
use crate::api::error::lerr;
use crate::api::permission::UsersManager;
use crate::api::util::{blocking, query};
use crate::db::{self, NewKidsProfile};
use crate::infra::events::ServerEvent;
use crate::model::{
    ActionKind, ActionSpec, ActionStyle, MaturityLevel, NotificationCategory, NotificationEvent,
    NotificationSpec, Permission, User,
};
use crate::services::{notify, settings};
use crate::state::SharedState;

const MAX_NAME_CHARS: usize = 64;

/// `level` has no default: the admin picks one of the kids levels (ACCT-123).
/// `libraries` is the grant, as for any account (ACCT-124). `ratingsCountry`
/// defaults to the creating admin's own (ACCT-155).
#[derive(Debug, Deserialize)]
pub struct NewKidsBody {
    pub username: String,
    pub level: MaturityLevel,
    pub libraries: Option<Vec<String>>,
    #[serde(rename = "ratingsCountry")]
    pub ratings_country: Option<String>,
}

/// `POST /api/admin/kids` `{ username, level, libraries?, ratingsCountry? }` →
/// `{ user }`. A level above 10+, an unknown country, or a name that is empty,
/// too long or already taken is refused with 400 or 409.
pub async fn create(
    State(state): State<SharedState>,
    UsersManager(admin): UsersManager,
    Json(body): Json<NewKidsBody>,
) -> Result<Response, Response> {
    let loc = super::super::user_locale(&admin);
    let (username, level) = valid_draft(&body, loc)?;
    let libraries = library_scope(body.libraries)
        .ok_or_else(|| lerr(loc, StatusCode::BAD_REQUEST, "admin.tooManyLibraries"))?;
    let country = kids_country(&state, &admin, body.ratings_country).await?;
    name_is_free(&state, &username, loc).await?;
    let user = query(&state.db, move |pool| {
        let new = NewKidsProfile {
            username: &username,
            level,
            libraries: &libraries,
        };
        let user = db::create_kids_profile(&pool, &new)?;
        db::set_ratings_country(&pool, &user.id, Some(&country))?;
        Ok(user)
    })
    .await?;
    state.events.publish(ServerEvent::LibraryUpdated);
    tell_adults_without_a_pin(&state, &admin.id).await;
    Ok(Json(json!({ "user": user })).into_response())
}

async fn kids_country(
    state: &SharedState,
    admin: &User,
    asked: Option<String>,
) -> Result<String, Response> {
    if let Some(asked) = asked {
        return super::restrictions::known_country(&asked, admin);
    }
    let (engine, id) = (state.clone(), admin.id.clone());
    query(&state.db, move |pool| {
        let own = db::profile_maturity(&pool, &id)?.ratings_country;
        let household = || settings::household_country(&engine.settings, &engine.config, &pool);
        Ok(own.unwrap_or_else(household))
    })
    .await
}

async fn name_is_free(state: &SharedState, username: &str, loc: &str) -> Result<(), Response> {
    let taken = username.to_string();
    if query(&state.db, move |pool| db::username_taken(&pool, &taken, None)).await? {
        return Err(lerr(loc, StatusCode::CONFLICT, "auth.usernameTaken"));
    }
    Ok(())
}

const SECURITY: &str = "/account?section=security&pin=set";

async fn tell_adults_without_a_pin(state: &SharedState, admin_id: &str) {
    let engine = state.clone();
    let admin_id = admin_id.to_string();
    let _ = blocking(move || {
        let adults = adults_without_a_pin(&engine, &admin_id)?;
        Ok(notify::emit_to(&engine, &adults, &pin_notice()))
    })
    .await;
}

fn adults_without_a_pin(state: &SharedState, admin_id: &str) -> anyhow::Result<Vec<User>> {
    let kids: HashSet<String> = db::kids_profiles(&state.db)?
        .into_iter()
        .map(|kid| kid.id)
        .collect();
    let everyone = db::notifications::recipients(&*state.db.get()?)?;
    Ok(everyone
        .into_iter()
        .filter(|user| user.id != admin_id && !user.has_pin && !kids.contains(&user.id))
        .collect())
}

fn pin_notice() -> NotificationSpec {
    NotificationSpec::new(
        NotificationEvent::Custom,
        "notifications.kids.created.title",
        "notifications.kids.created.body",
    )
    .in_category(NotificationCategory::System)
    .dedupe_key("kids.pin-offer")
    .link(SECURITY)
    .action(ActionSpec {
        id: "set-pin".into(),
        label_key: "notifications.action.setPin".into(),
        kind: ActionKind::Link,
        href: SECURITY.into(),
        method: None,
        style: ActionStyle::Primary,
        verb: None,
    })
}

fn valid_draft(body: &NewKidsBody, loc: &str) -> Result<(String, MaturityLevel), Response> {
    let username = body.username.trim().to_string();
    let named = username.chars().count();
    if !body.level.is_kids() || named == 0 || named > MAX_NAME_CHARS {
        return Err(lerr(loc, StatusCode::BAD_REQUEST, "admin.kidsInvalid"));
    }
    Ok((username, body.level))
}

/// `PATCH /api/admin/users/:id` → update permissions, username, library grant
/// and/or avatar. An absent `libraries` leaves the grant alone, `null` grants
/// every library, and a list grants exactly those (ACCT-20). Refused with 409
/// when it would give a Kids profile any right beyond watching (ACCT-127,
/// ACCT-137), or an avatar to an account that is not a Kids profile.
pub async fn update_member(
    State(state): State<SharedState>,
    call: MemberCall,
    Json(body): Json<UpdateUserBody>,
) -> Result<Response, Response> {
    if gives_a_kid_a_right(&state, &call, &body).await? {
        let loc = super::super::user_locale(&call.admin);
        return Err(lerr(loc, StatusCode::CONFLICT, "admin.kidsOnlyWatch"));
    }
    update_user(state, call, body).await
}

async fn gives_a_kid_a_right(
    state: &SharedState,
    call: &MemberCall,
    body: &UpdateUserBody,
) -> Result<bool, Response> {
    let watching = |right: &Permission| *right == Permission::Playback;
    if body
        .permissions
        .as_ref()
        .is_none_or(|rights| rights.iter().all(watching))
    {
        return Ok(false);
    }
    let id = call.id.clone();
    query(&state.db, move |pool| db::is_kids_profile(&pool, &id)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_child_is_named_in_at_most_sixty_four_letters() {
        let accepted = |username: String| {
            let body = NewKidsBody {
                username,
                level: MaturityLevel::Seven,
                libraries: None,
                ratings_country: None,
            };
            valid_draft(&body, "en").is_ok()
        };

        assert!(accepted("é".repeat(64)));
        assert!(!accepted("é".repeat(65)));
        assert!(!accepted(" ".to_string()));
    }
}
