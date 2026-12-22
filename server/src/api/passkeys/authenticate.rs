use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;
use webauthn_rs::prelude::{
    AuthenticationResult, DiscoverableAuthentication, DiscoverableKey, Passkey,
    PublicKeyCredential, Uuid,
};
use webauthn_rs::Webauthn;

use super::ceremony::{
    allowed_origins, parse_passkeys, relying_party, stash, take, user_uuid, Ceremony,
};
use crate::api::accounts::{issue_tokens, ThisDevice};
use crate::api::error::lerr;
use crate::api::util::query;
use crate::db;
use crate::i18n::ReqLocale;
use crate::model::User;
use crate::state::SharedState;

/// `POST /api/auth/passkeys/authenticate/start` → `{ ceremonyId, options }`. No
/// identifier: the challenge allows any of this server's passkeys, and the
/// browser lets the user pick which account to sign in as.
pub async fn authenticate_start(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    headers: HeaderMap,
) -> Result<Response, Response> {
    super::require_passkeys_on(&state, loc)?;
    let webauthn = relying_party(&headers, loc, &allowed_origins(&state))?;
    let (options, auth) = webauthn
        .start_discoverable_authentication()
        .map_err(|_| lerr(loc, StatusCode::BAD_REQUEST, "passkey.startFailed"))?;
    let ceremony_id = stash(Ceremony::Discover { auth });
    Ok(Json(json!({ "ceremonyId": ceremony_id, "options": options })).into_response())
}

#[derive(Debug, Deserialize)]
pub struct AuthFinishBody {
    #[serde(rename = "ceremonyId")]
    pub ceremony_id: String,
    pub credential: PublicKeyCredential,
}

async fn account_for_handle(state: &SharedState, handle: Uuid) -> Option<String> {
    let ids = query(&state.db, |pool| db::passkey_user_ids(&pool))
        .await
        .ok()?;
    ids.into_iter().find(|id| user_uuid(id) == handle)
}

/// `POST /api/auth/passkeys/authenticate/finish` `{ ceremonyId, credential }` →
/// `{ token, accessToken, user }`, the same shape as password login.
pub async fn authenticate_finish(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    ThisDevice(device): ThisDevice,
    headers: HeaderMap,
    Json(body): Json<AuthFinishBody>,
) -> Result<Response, Response> {
    super::require_passkeys_on(&state, loc)?;
    let webauthn = relying_party(&headers, loc, &allowed_origins(&state))?;
    let Some(Ceremony::Discover { auth }) = take(&body.ceremony_id) else {
        return Err(lerr(
            loc,
            StatusCode::BAD_REQUEST,
            "passkey.ceremonyExpired",
        ));
    };
    let holder = holder_of(&state, (webauthn, auth), &body.credential).await?;
    let user = holder.ok_or_else(|| lerr(loc, StatusCode::UNAUTHORIZED, "passkey.authFailed"))?;
    Ok(issue_tokens(state, user, device).await)
}

async fn holder_of(
    state: &SharedState,
    (webauthn, auth): (Webauthn, DiscoverableAuthentication),
    credential: &PublicKeyCredential,
) -> Result<Option<User>, Response> {
    let Ok((handle, _)) = webauthn.identify_discoverable_authentication(credential) else {
        return Ok(None);
    };
    let Some(user_id) = account_for_handle(state, handle).await else {
        return Ok(None);
    };
    let uid = user_id.clone();
    let blobs = query(&state.db, move |pool| db::passkey_credentials(&pool, &uid)).await?;
    let passkeys = parse_passkeys(&blobs);
    let keys: Vec<DiscoverableKey> = passkeys
        .iter()
        .map(|(_, pk)| DiscoverableKey::from(pk))
        .collect();
    let Ok(proof) = webauthn.finish_discoverable_authentication(credential, auth, &keys) else {
        return Ok(None);
    };
    record_use(state, passkeys, &proof).await;
    query(&state.db, move |pool| db::user_by_id(&pool, &user_id)).await
}

// Persist the matched credential's advanced counter (replay defence).
// Best-effort: a DB hiccup shouldn't block an otherwise valid login.
async fn record_use(
    state: &SharedState,
    passkeys: Vec<(String, Passkey)>,
    proof: &AuthenticationResult,
) {
    let used = hex::encode(proof.cred_id());
    let Some((id, mut passkey)) = passkeys.into_iter().find(|(id, _)| *id == used) else {
        return;
    };
    let is_changed = passkey.update_credential(proof) == Some(true);
    let advanced = is_changed
        .then(|| serde_json::to_string(&passkey).ok())
        .flatten();
    let _ = query(&state.db, move |pool| {
        db::touch_passkey(&pool, &id, advanced.as_deref())
    })
    .await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::{put_to_wait, seed_session, test_app};
    use crate::model::Permission;

    #[tokio::test]
    async fn a_passkey_finds_its_account_until_that_account_waits() {
        let t = test_app();
        let (ana, _) = seed_session(&t.state, "ana@test.dev", "ana", &[Permission::Playback]);
        db::insert_passkey(&t.state.db, "key", &ana, "Phone", "{}").unwrap();
        let handle = user_uuid(&ana);

        let before = account_for_handle(&t.state, handle).await;
        put_to_wait(&t.state, &ana);
        let after = account_for_handle(&t.state, handle).await;

        assert_eq!(before, Some(ana));
        assert_eq!(after, None);
    }
}
