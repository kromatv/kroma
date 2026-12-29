use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;
use webauthn_rs::prelude::{Passkey, RegisterPublicKeyCredential};

use super::ceremony::{
    allowed_origins, parse_passkeys, refused, relying_party, require_discoverable, stash, take,
    user_uuid, Ceremony,
};
use crate::api::accounts::AuthMember;
use crate::api::dto::PasskeyInfo;
use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::api::util::query;
use crate::db;
use crate::i18n::{self, ReqLocale};
use crate::state::SharedState;

/// `POST /api/auth/me/passkeys/register/start` (Bearer) → `{ ceremonyId, options }`,
/// where `options` feeds `navigator.credentials.create`.
pub async fn register_start(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    headers: HeaderMap,
    AuthMember(user): AuthMember,
) -> Result<Response, Response> {
    super::require_passkeys_on(&state, loc)?;
    let webauthn = relying_party(&headers, loc, &allowed_origins(&state))?;
    // Exclude the account's existing credentials so the same authenticator can't
    // be enrolled twice.
    let uid = user.id.clone();
    let blobs = query(&state.db, move |pool| db::passkey_credentials(&pool, &uid)).await?;
    let held = parse_passkeys(&blobs)
        .into_iter()
        .map(|(_, pk)| pk.cred_id().clone())
        .collect();
    let (handle, name) = (user_uuid(&user.id), &user.username);
    let started = webauthn.start_passkey_registration(handle, name, name, Some(held));
    let (mut options, reg) = started.map_err(|_| refused(loc, "passkey.startFailed"))?;
    require_discoverable(&mut options);
    let ceremony_id = stash(Ceremony::Register {
        user_id: user.id,
        reg,
    });
    Ok(Json(json!({ "ceremonyId": ceremony_id, "options": options })).into_response())
}

#[derive(Debug, Deserialize)]
pub struct RegisterFinishBody {
    #[serde(rename = "ceremonyId")]
    pub ceremony_id: String,
    #[serde(default)]
    pub name: String,
    pub credential: RegisterPublicKeyCredential,
}

/// `POST /api/auth/me/passkeys/register/finish` (Bearer) → `{ id, name }`.
pub async fn register_finish(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    headers: HeaderMap,
    AuthUser(user): AuthUser,
    Json(body): Json<RegisterFinishBody>,
) -> Result<Json<PasskeyInfo>, Response> {
    let webauthn = relying_party(&headers, loc, &allowed_origins(&state))?;
    let Some(Ceremony::Register { user_id, reg }) = take(&body.ceremony_id) else {
        return Err(refused(loc, "passkey.ceremonyExpired"));
    };
    // A ceremony is bound to the account that started it.
    if user_id != user.id {
        return Err(lerr(loc, StatusCode::FORBIDDEN, "passkey.ceremonyExpired"));
    }
    let passkey = webauthn
        .finish_passkey_registration(&body.credential, &reg)
        .map_err(|_| refused(loc, "passkey.registerFailed"))?;
    let enrolled = (name_of(&body, loc), passkey);
    let info = query(&state.db, move |pool| enrol(&pool, &user_id, enrolled)).await?;
    Ok(Json(info))
}

fn enrol(
    pool: &db::Pool,
    user_id: &str,
    (name, passkey): (String, Passkey),
) -> anyhow::Result<PasskeyInfo> {
    let id = hex::encode(passkey.cred_id());
    let stored = serde_json::to_string(&passkey)?;
    let created_at = db::insert_passkey(pool, &id, user_id, &name, &stored)?;
    Ok(PasskeyInfo {
        id,
        name,
        created_at,
        last_used: None,
    })
}

fn name_of(body: &RegisterFinishBody, loc: &str) -> String {
    match body.name.trim() {
        "" => i18n::t(loc, "passkey.defaultName", &[]),
        typed => typed.to_string(),
    }
}
