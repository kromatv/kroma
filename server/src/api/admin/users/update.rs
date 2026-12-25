//! The member editor's changes: a member's permissions, name and library grant,
//! and the avatar of a Kids profile, which has nobody to choose it (ACCT-209).

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Deserialize;

use super::library_scope;
use super::restrictions::MemberCall;
use crate::api::error::{json_error, lerr};
use crate::api::patch::present;
use crate::api::util::query;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{AdminUser, Permission, User, avatar_url, is_avatar};
use crate::state::SharedState;

#[derive(Debug, Deserialize)]
pub struct UpdateUserBody {
    #[serde(default)]
    pub permissions: Option<Vec<Permission>>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default, deserialize_with = "present")]
    pub libraries: Option<Option<Vec<String>>>,
    /// The id of a drawn avatar, for a Kids profile only.
    #[serde(default)]
    pub avatar: Option<String>,
}

pub(super) async fn update_user(
    state: SharedState,
    call: MemberCall,
    body: UpdateUserBody,
) -> Result<Response, Response> {
    let members = query(&state.db, move |pool| db::admin_users(&pool)).await?;
    let edit = MemberEdit {
        state: &state,
        admin: &call.admin,
        id: call.id,
    };
    let Some(member) = members.iter().find(|member| member.id == edit.id) else {
        return Err(edit.refused(StatusCode::NOT_FOUND, "error.userNotFound"));
    };
    edit.permit(body.permissions, &members).await?;
    edit.rename(body.username).await?;
    edit.grant(body.libraries).await?;
    edit.dress(body.avatar, member).await?;
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(StatusCode::NO_CONTENT.into_response())
}

struct MemberEdit<'a> {
    state: &'a SharedState,
    admin: &'a User,
    id: String,
}

impl MemberEdit<'_> {
    fn refused(&self, status: StatusCode, key: &str) -> Response {
        lerr(super::super::user_locale(self.admin), status, key)
    }

    async fn permit(
        &self,
        permissions: Option<Vec<Permission>>,
        members: &[AdminUser],
    ) -> Result<(), Response> {
        let Some(permissions) = permissions else {
            return Ok(());
        };
        if !permissions.contains(&Permission::UsersManage) && is_last_owner(members, &self.id) {
            return Err(self.refused(StatusCode::BAD_REQUEST, "admin.cantRemoveLastOwner"));
        }
        self.write(move |pool, id| db::update_user_permissions(pool, id, &permissions))
            .await
    }

    async fn rename(&self, username: Option<String>) -> Result<(), Response> {
        let Some(name) = username.filter(|name| !name.trim().is_empty()) else {
            return Ok(());
        };
        let name = name.trim().to_string();
        // Enforce the same uniqueness the self-service rename does: without this an
        // admin could rename account B to another account's email/username and
        // reintroduce the `find_user_by_login` ambiguity `username_taken` exists to
        // prevent (email and username share one login namespace).
        let (asked, own) = (name.clone(), self.id.clone());
        let is_taken = query(&self.state.db, move |pool| {
            db::username_taken(&pool, &asked, Some(&own))
        })
        .await?;
        if is_taken {
            return Err(self.refused(StatusCode::CONFLICT, "auth.usernameTaken"));
        }
        self.write(move |pool, id| db::set_user_username(pool, id, &name))
            .await
    }

    async fn grant(&self, granted: Option<Option<Vec<String>>>) -> Result<(), Response> {
        let Some(granted) = granted else {
            return Ok(());
        };
        let scope = library_scope(granted)
            .ok_or_else(|| self.refused(StatusCode::BAD_REQUEST, "admin.tooManyLibraries"))?;
        self.write(move |pool, id| db::set_user_libraries(pool, id, &scope))
            .await
    }

    async fn dress(&self, avatar: Option<String>, member: &AdminUser) -> Result<(), Response> {
        let Some(avatar) = avatar else {
            return Ok(());
        };
        if !is_avatar(&avatar) {
            return Err(json_error(StatusCode::BAD_REQUEST, "unknown avatar"));
        }
        if !member.kids {
            return Err(json_error(StatusCode::CONFLICT, "not a kids profile"));
        }
        self.write(move |pool, id| db::set_user_avatar(pool, id, Some(&avatar_url(&avatar))))
            .await
    }

    async fn write<T, F>(&self, change: F) -> Result<(), Response>
    where
        T: Send + 'static,
        F: FnOnce(&db::Pool, &str) -> anyhow::Result<T> + Send + 'static,
    {
        let id = self.id.clone();
        query(&self.state.db, move |pool| change(&pool, &id)).await?;
        Ok(())
    }
}

fn is_last_owner(members: &[AdminUser], id: &str) -> bool {
    let mut owners = members.iter().filter(|member| manages_users(member));
    let first = owners.next();
    first.is_some_and(|owner| owner.id == id) && owners.next().is_none()
}

fn manages_users(member: &AdminUser) -> bool {
    member.invitation.is_none() && member.permissions.contains(&Permission::UsersManage)
}
