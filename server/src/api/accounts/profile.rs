//! The account's own editable fields: username, email, languages and avatar.

use axum::body::Bytes;
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use super::AuthMember;
use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::api::patch::present;
use crate::api::util::{blocking, query};
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::model::User;
use crate::state::SharedState;

const AVATAR_MAX_WIDTH: u32 = 512;

#[derive(Debug, Deserialize)]
pub struct UpdateMeBody {
    #[serde(default, deserialize_with = "present")]
    pub language: Option<Option<String>>,
    #[serde(default, deserialize_with = "present")]
    pub username: Option<Option<String>>,
    #[serde(default, deserialize_with = "present")]
    pub email: Option<Option<String>>,
    #[serde(rename = "audioLanguage", default, deserialize_with = "present")]
    pub audio_language: Option<Option<String>>,
    #[serde(rename = "subtitleLanguage", default, deserialize_with = "present")]
    pub subtitle_language: Option<Option<String>>,
}

// Media languages are free-form ISO codes, so unlike the UI `language` they are
// not constrained to the app's catalog.
fn norm_media_lang(v: Option<String>) -> Option<String> {
    v.map(|s| s.trim().to_lowercase()).filter(|s| !s.is_empty())
}

/// `PATCH /api/auth/me` (Bearer) → `{ user }`. Only the fields present in the body
/// are touched; all persist server-side so they follow the account across devices.
pub async fn update_me(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthUser(user): AuthUser,
    Json(body): Json<UpdateMeBody>,
) -> Result<Response, Response> {
    super::kids::refuse_kids_identity(&state, &user, &body).await?;
    let mut edit = AccountEdit {
        state: &state,
        loc,
        user,
    };
    if let Some(name) = &body.username {
        edit.rename(name.as_deref().unwrap_or_default().trim())
            .await?;
    }
    if let Some(email) = &body.email {
        edit.readdress(email.as_deref().unwrap_or_default().trim())
            .await?;
    }
    edit.set_languages(body).await?;
    Ok(Json(json!({ "user": edit.user })).into_response())
}

struct AccountEdit<'a> {
    state: &'a SharedState,
    loc: &'static str,
    user: User,
}

impl AccountEdit<'_> {
    fn refused(&self, status: StatusCode, key: &str) -> Response {
        lerr(self.loc, status, key)
    }

    async fn rename(&mut self, name: &str) -> Result<(), Response> {
        if name.is_empty() {
            return Err(self.refused(StatusCode::BAD_REQUEST, "auth.usernameInvalid"));
        }
        if self.is_a_login_of_another(name).await? {
            return Err(self.refused(StatusCode::CONFLICT, "auth.usernameTaken"));
        }
        self.user.username = self
            .stored(name.to_string(), |pool, id, name| {
                db::set_user_username(pool, id, name)
            })
            .await?;
        Ok(())
    }

    async fn readdress(&mut self, typed: &str) -> Result<(), Response> {
        let email = typed.to_lowercase();
        if !email.contains('@') {
            return Err(self.refused(StatusCode::BAD_REQUEST, "auth.emailInvalid"));
        }
        if self.is_address_of_another(&email).await? || self.is_a_login_of_another(&email).await? {
            return Err(self.refused(StatusCode::CONFLICT, "auth.emailTaken"));
        }
        self.user.email = self.stored_address(email).await?;
        Ok(())
    }

    async fn stored_address(&self, email: String) -> Result<String, Response> {
        let written = self.stored(email.clone(), |pool, id, email| {
            db::set_user_email(pool, id, email)
        });
        let Err(failed) = written.await else {
            return Ok(email);
        };
        // A concurrent request can take the address between the check and the
        // write; re-confirm so the UNIQUE(email) failure surfaces as 409, not 500.
        match self.is_address_of_another(&email).await {
            Ok(true) => Err(self.refused(StatusCode::CONFLICT, "auth.emailTaken")),
            _ => Err(failed),
        }
    }

    async fn is_a_login_of_another(&self, login: &str) -> Result<bool, Response> {
        let (login, own) = (login.to_string(), self.user.id.clone());
        query(&self.state.db, move |pool| {
            db::username_taken(&pool, &login, Some(&own))
        })
        .await
    }

    async fn is_address_of_another(&self, email: &str) -> Result<bool, Response> {
        let email = email.to_string();
        let found = query(&self.state.db, move |pool| {
            db::find_user_by_email(&pool, &email)
        })
        .await?;
        Ok(found.is_some_and(|(holder, _)| holder.id != self.user.id))
    }

    async fn set_languages(&mut self, body: UpdateMeBody) -> Result<(), Response> {
        if let Some(language) = body.language {
            let known = language
                .and_then(|tag| i18n::normalize(&tag))
                .map(str::to_string);
            self.user.language = self
                .stored(known, |pool, id, tag| {
                    db::set_user_language(pool, id, tag.as_deref())
                })
                .await?;
        }
        if let Some(audio) = body.audio_language {
            self.user.audio_language = self
                .stored(norm_media_lang(audio), |pool, id, tag| {
                    db::set_user_audio_language(pool, id, tag.as_deref())
                })
                .await?;
        }
        if let Some(subtitle) = body.subtitle_language {
            self.user.subtitle_language = self
                .stored(norm_media_lang(subtitle), |pool, id, tag| {
                    db::set_user_subtitle_language(pool, id, tag.as_deref())
                })
                .await?;
        }
        Ok(())
    }

    async fn stored<T, F>(&self, value: T, set: F) -> Result<T, Response>
    where
        T: Send + 'static,
        F: FnOnce(&db::Pool, &str, &T) -> anyhow::Result<()> + Send + 'static,
    {
        let id = self.user.id.clone();
        query(&self.state.db, move |pool| {
            set(&pool, &id, &value)?;
            Ok(value)
        })
        .await
    }
}

/// `POST /api/users/avatar` (Bearer, body = raw `image/*`) → `{ avatarUrl }`.
pub async fn upload_avatar(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(user): AuthMember,
    body: Bytes,
) -> Response {
    if body.is_empty() {
        return lerr(loc, StatusCode::BAD_REQUEST, "error.emptyBody");
    }

    let data_dir = state.config.data_dir.clone();
    let bytes = body.to_vec();
    let url = match blocking(move || {
        Ok(crate::infra::image::store_upload(
            &data_dir,
            &bytes,
            Some(AVATAR_MAX_WIDTH),
            "",
        ))
    })
    .await
    {
        Ok(Some(u)) => u,
        Ok(None) => {
            return lerr(
                loc,
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "error.imageUnreadable",
            )
        }
        Err(resp) => return resp,
    };

    let uid = user.id.clone();
    let url_db = url.clone();
    if let Err(resp) = query(&state.db, move |pool| {
        db::set_user_avatar(&pool, &uid, Some(&url_db))
    })
    .await
    {
        return resp;
    }
    Json(json!({ "avatarUrl": url })).into_response()
}
