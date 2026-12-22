use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;
use webauthn_rs::prelude::{CredentialID, RegisterPublicKeyCredential};

use super::ceremony::{
    allowed_origins, parse_passkeys, relying_party, require_discoverable, stash, take, user_uuid,
    Ceremony,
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
    let held: Vec<CredentialID> = parse_passkeys(&blobs)
        .into_iter()
        .map(|(_, pk)| pk.cred_id().clone())
        .collect();
    let exclude = (!held.is_empty()).then_some(held);
    let (mut options, reg) = webauthn
        .start_passkey_registration(user_uuid(&user.id), &user.username, &user.username, exclude)
        .map_err(|_| lerr(loc, StatusCode::BAD_REQUEST, "passkey.startFailed"))?;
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
        return Err(lerr(
            loc,
            StatusCode::BAD_REQUEST,
            "passkey.ceremonyExpired",
        ));
    };
    // A ceremony is bound to the account that started it.
    if user_id != user.id {
        return Err(lerr(loc, StatusCode::FORBIDDEN, "passkey.ceremonyExpired"));
    }
    let passkey = webauthn
        .finish_passkey_registration(&body.credential, &reg)
        .map_err(|_| lerr(loc, StatusCode::BAD_REQUEST, "passkey.registerFailed"))?;
    let stored = serde_json::to_string(&passkey)
        .map_err(|_| lerr(loc, StatusCode::INTERNAL_SERVER_ERROR, "error.internal"))?;
    let id = hex::encode(passkey.cred_id());
    let enrolled = (id, name_of(&body, loc), stored);
    let info = query(&state.db, move |pool| enrol(&pool, &user_id, enrolled)).await?;
    Ok(Json(info))
}

fn enrol(
    pool: &db::Pool,
    user_id: &str,
    (id, name, stored): (String, String, String),
) -> anyhow::Result<PasskeyInfo> {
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
