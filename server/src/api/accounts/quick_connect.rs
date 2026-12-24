//! Quick Connect: a device shows a short code, an account approves it, and the
//! device collects the session on its next poll.

use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;

use crate::api::error::lerr;
use crate::api::accounts::AuthMember;
use crate::api::util::{Answer, SecretQuery, drop_orphans};
use crate::db;
use crate::i18n::ReqLocale;
use crate::services::pairing::Orphaned;
use crate::state::SharedState;

use super::{mint_device_tokens, ThisDevice};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickInitiateBody {
    pub prev_secret: Option<String>,
}

/// `POST /api/auth/quickconnect/initiate` → `{ code, secret, expiresInSec,
/// authorizeUrl? }`. The device shows `code` and polls with `secret`; rotating an
/// expiring code sends the old secret as `prevSecret` so the server drops it.
/// The pending codes are shared out by the network a device asks from.
pub async fn quick_initiate(
    State(state): State<SharedState>,
    (ReqLocale(loc), ThisDevice(device)): (ReqLocale, ThisDevice),
    body: Option<Json<QuickInitiateBody>>,
) -> Response {
    // Drop the rotated-away code so it stops being approvable, along with any
    // tokens it accrued in the gap (approved but never polled for).
    if let Some(Json(QuickInitiateBody {
        prev_secret: Some(secret),
    })) = body
    {
        drop_orphans(&state, state.quickconnect.revoke(&secret)).await;
    }
    let asked_from = device.address.unwrap_or_default();
    let initiated = state.quickconnect.initiate(&asked_from);
    drop_orphans(&state, state.quickconnect.take_orphans()).await;
    let Some(init) = initiated else {
        return lerr(loc, StatusCode::TOO_MANY_REQUESTS, "connect.tooManyPending");
    };
    Json(crate::api::dto::QuickConnectInit {
        authorize_url: authorize_url(&state, &init.code),
        code: init.code,
        secret: init.secret,
        expires_in_sec: init.expires_in,
    })
    .into_response()
}

fn authorize_url(state: &SharedState, code: &str) -> Option<String> {
    let web_base = state.config.web_url.clone().or_else(|| {
        let url = crate::services::settings::public_url(&state.settings);
        (!url.is_empty()).then_some(url)
    });
    web_base.map(|w| format!("{w}/connect?code={code}"))
}

#[derive(Debug, Deserialize)]
pub struct QuickAuthorizeBody {
    pub code: String,
}

/// `POST /api/auth/quickconnect/authorize` (Bearer) `{ code }` → 204. Approves a
/// device's code, minting the session it collects on its next poll.
pub async fn quick_authorize(
    State(state): State<SharedState>,
    ReqLocale(loc): ReqLocale,
    AuthMember(user): AuthMember,
    Json(body): Json<QuickAuthorizeBody>,
) -> Answer<StatusCode> {
    let uid = user.id.clone();
    if !state.quickconnect.may_try(&uid) {
        let status = StatusCode::TOO_MANY_REQUESTS;
        return Err(lerr(loc, status, "connect.tooManyAttempts"));
    }

    // PIN-verified: the approver is already signed in and vouches for the device.
    // That device isn't the caller, so its UA is unknown here (NULL) until use.
    let (token, access_token) =
        mint_device_tokens(&state, &uid, db::DeviceHints::default()).await?;

    let approved = state.quickconnect.authorize(
        body.code.trim(),
        user,
        token.clone(),
        access_token.clone(),
    );
    // Unknown/expired code → don't leave the just-created tokens dangling.
    let unused = (!approved).then_some(Orphaned {
        token,
        access_token,
    });
    let orphans = state.quickconnect.take_orphans();
    drop_orphans(&state, orphans.into_iter().chain(unused)).await;
    if !approved {
        state.quickconnect.record_wrong(&uid);
        return Err(lerr(loc, StatusCode::NOT_FOUND, "connect.invalidCode"));
    }
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/auth/quickconnect/poll` → `{ status }` where status is `pending` |
/// `authorized` (then `{ token, user }`) | `expired`.
///
/// The secret is read from `X-Kroma-Pairing-Secret` when present, and from
/// `?secret=` otherwise. A URL is written down everywhere a request goes past
/// (the tracing span records the uri, and every reverse proxy logs it), which
/// is not where a credential redeeming a 90-day token belongs. The query is
/// still honoured because televisions already in the world send it that way.
pub async fn quick_poll(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(q): Query<SecretQuery>,
) -> Response {
    let secret = headers
        .get("x-kroma-pairing-secret")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string)
        .or(q.secret)
        .unwrap_or_default();
    let status = crate::api::dto::PairingPoll::of(
        state.quickconnect.poll(&secret),
        &state.media_ticket_key,
    );
    // A code that lapsed after it was approved still has rows behind it.
    drop_orphans(&state, state.quickconnect.take_orphans()).await;
    Json(status).into_response()
}
