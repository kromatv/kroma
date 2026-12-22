//! `/api/notifications` the per-user notification centre: read the inbox,
//! move its rows between states (see [`inbox`]), and manage the per-category
//! delivery matrix.
//!
//! Every route here is scoped to the CALLER. There is no admin view of someone
//! else's inbox and no way to name another account: the user id always comes
//! from the session, never from the request, so an id guessed from a link is a
//! no-op rather than a leak.
//!
//! Rows are stored as i18n keys and rendered here in the caller's language (see
//! `services::notify::render`), which is why reading is not a plain SELECT.

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};

use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use kroma_seal::{Agreement, Channel};
use serde::Deserialize;

use crate::api::error::lerr_for;
use crate::api::extract::AuthUser;
use crate::api::util::{blocking, query};
use crate::api::visibility::AuthViewer;
use crate::db;
use crate::db::notifications::StoredNotification;
use crate::model::{DeliveriesView, NotificationsView, PushTransport, SealBody, SubscribeBody, User};
use crate::services::auth::random_token;
use crate::services::jobs::now_ms;
use crate::services::notify;
use crate::services::scan::short_hash;
use crate::state::SharedState;

mod inbox;
mod prefs;
mod press;
mod titles;

pub(crate) use press::ButtonRoutes;

// The store keeps 200 rows per user (`db::notifications::RETENTION_PER_USER`);
// the bell only ever shows a page.
const PAGE: usize = 50;

type TestLocks = Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>;

static PUSH_TESTS: LazyLock<TestLocks> = LazyLock::new(TestLocks::default);

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/notifications", get(list))
        .route("/notifications/deliveries", get(deliveries))
        .route("/notifications/read", post(inbox::read))
        .route("/notifications/unread", post(inbox::unread))
        .route("/notifications/seen", post(inbox::seen))
        .route("/notifications/archive", post(inbox::archive))
        .route("/notifications/archive/read", post(inbox::archive_read))
        .route("/notifications/unarchive", post(inbox::unarchive))
        .route("/notifications/{id}", axum::routing::delete(inbox::remove))
        .route("/notifications/{id}/interacted", post(inbox::interacted))
        .route("/notifications/{id}/actions/{action}", post(press::press))
        .route(
            "/notifications/prefs",
            get(prefs::get_prefs).put(prefs::put_prefs),
        )
        .route("/push/key", get(push_key))
        .route("/push/subscribe", post(subscribe).delete(unsubscribe))
        .route("/push/seal", post(seal))
        .route("/push/test", post(push_test))
}

/// `GET /api/notifications` query. `archived=true` lists the rows the caller
/// put away instead of the inbox.
#[derive(Debug, Default, Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    pub archived: bool,
}

/// `GET /api/notifications` the caller's inbox (or archive), newest first, plus
/// the unread tally and the unseen one that drives the bell badge.
pub async fn list(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Query(shelf): Query<ListQuery>,
) -> Result<Response, Response> {
    let locale = notify::render::locale_of(&viewer.user).to_string();
    let uid = viewer.user.id.clone();
    let types = notify::types::types_of(&state);
    let (stored, unread, unseen) =
        query(&state.db, move |pool| read_shelf(&pool, &uid, &shelf)).await?;
    let stored = titles::keep_visible(&state, &viewer, stored).await?;
    let view = query(&state.db, move |pool| {
        let conn = pool.get()?;
        let subjects =
            notify::subject::Subjects::from(db::notifications::subject_facts(&conn, &stored)?);
        Ok(NotificationsView {
            notifications: stored
                .iter()
                .map(|s| notify::render::render(s, &locale, &subjects, &types))
                .collect(),
            unread,
            unseen,
        })
    })
    .await?;
    Ok(Json(view).into_response())
}

fn read_shelf(
    pool: &db::Pool,
    uid: &str,
    shelf: &ListQuery,
) -> anyhow::Result<(Vec<StoredNotification>, u32, u32)> {
    let conn = pool.get()?;
    let stored = if shelf.archived {
        db::notifications::list_archived(&conn, uid, PAGE)?
    } else {
        db::notifications::list_notifications(&conn, uid, PAGE, false)?
    };
    let unread = db::notifications::unread_count(&conn, uid)?;
    let unseen = db::notifications::unseen_count(&conn, uid)?;
    Ok((stored, unread, unseen))
}

/// `GET /api/notifications/deliveries` what became of the caller's own pushes,
/// newest first, one record per attempt per device.
///
/// A record names the device by the label it chose and by the subscription it
/// was sent to. The endpoint, the device token and the relay grant are
/// credentials and are not in the answer.
pub async fn deliveries(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    let uid = user.id.clone();
    let view = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(DeliveriesView {
            deliveries: db::notification_deliveries::deliveries_for_user(&conn, &uid, PAGE)?,
        })
    })
    .await?;
    Ok(Json(view).into_response())
}

/// `GET /api/push/key` the server's VAPID public key (`applicationServerKey`),
/// plus whether this account already has an endpoint registered, so the
/// settings toggle renders without a second round trip. The keypair is minted
/// on first call, not at startup, since most servers never need one.
pub async fn push_key(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    let bg = state.clone();
    let uid = user.id.clone();
    let (key, subscribed) = blocking(move || {
        let key = kroma_engine::services::notify::push::public_key(&bg)?;
        let subscribed = kroma_engine::services::notify::push::is_subscribed(&bg, &uid);
        Ok((key, subscribed))
    })
    .await?;
    Ok(Json(serde_json::json!({ "publicKey": key, "subscribed": subscribed })).into_response())
}

/// `POST /api/push/subscribe` register this device's push endpoint. Keyed on
/// `(transport, endpoint)`, so re-subscribing the same browser updates its row
/// instead of piling up duplicates, and follows the browser to a new account.
/// A device that sends a `sealOffer` gets `{sealAnswer}` back, and nothing in
/// the clear from then on; one that sends none gets 204.
pub async fn subscribe(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Json(body): Json<SubscribeBody>,
) -> Result<Response, Response> {
    refuse_a_bad_endpoint(&user, &body)?;
    let offer = body.seal_offer.as_deref().filter(|_| body.transport.seals());
    let agreed = agree_on_a_seal(&user, offer)?;
    let seal_key = agreed.as_ref().map(|a| a.key.to_stored());
    let id = short_hash(&format!("push|{}|{}|{}", user.id, body.endpoint, random_token()));
    let subscription = db::push_subs::NewSubscription {
        id,
        user_id: user.id,
        transport: body.transport,
        endpoint: body.endpoint,
        p256dh: body.p256dh,
        auth: body.auth,
        device: body.device,
        seal_key,
    };
    query(&state.db, move |pool| {
        db::push_subs::upsert_subscription(&pool, &subscription, now_ms())
    })
    .await?;
    Ok(seal_answer(agreed))
}

fn refuse_a_bad_endpoint(user: &User, body: &SubscribeBody) -> Result<(), Response> {
    if body.transport == PushTransport::WebPush
        && !notify::push::accepts_web_push_endpoint(&body.endpoint)
    {
        return Err(lerr_for(user, StatusCode::BAD_REQUEST, "error.pushBadEndpoint"));
    }
    Ok(())
}

/// `POST /api/push/seal` agree on the key an endpoint the caller already
/// registered has its pushes sealed with, for a device that registered before it
/// could. A body with no `sealOffer` drops the key, for one that could not keep
/// it. 404 when the endpoint is not the caller's.
pub async fn seal(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Json(body): Json<SealBody>,
) -> Result<Response, Response> {
    let agreed = agree_on_a_seal(&user, body.seal_offer.as_deref())?;
    let seal_key = agreed.as_ref().map(|a| a.key.to_stored());
    let uid = user.id.clone();
    let found = query(&state.db, move |pool| {
        let mine = db::push_subs::OwnedEndpoint {
            user_id: &uid,
            endpoint: &body.endpoint,
        };
        db::push_subs::set_seal_key(&pool, mine, seal_key.as_deref())
    })
    .await?;
    if !found {
        return Err(lerr_for(&user, StatusCode::NOT_FOUND, "error.pushBadEndpoint"));
    }
    Ok(seal_answer(agreed))
}

fn agree_on_a_seal(user: &User, offer: Option<&str>) -> Result<Option<Agreement>, Response> {
    offer
        .map(|offer| kroma_seal::agree(offer, Channel::Push))
        .transpose()
        .map_err(|_| lerr_for(user, StatusCode::BAD_REQUEST, "error.pushBadEndpoint"))
}

fn seal_answer(agreed: Option<Agreement>) -> Response {
    match agreed {
        Some(agreed) => {
            Json(serde_json::json!({ "sealAnswer": agreed.ciphertext })).into_response()
        }
        None => StatusCode::NO_CONTENT.into_response(),
    }
}

/// `DELETE /api/push/subscribe` drop this device's endpoint (the user turned
/// push off, or the browser's subscription changed).
pub async fn unsubscribe(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
    Json(body): Json<UnsubscribeBody>,
) -> Result<Response, Response> {
    let uid = user.id.clone();
    query(&state.db, move |pool| {
        db::push_subs::delete_subscription(&pool, &uid, &body.endpoint).map(|_| ())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// `POST /api/push/subscribe` body's counterpart for removal.
#[derive(Debug, Deserialize)]
pub struct UnsubscribeBody {
    pub endpoint: String,
}

/// `POST /api/push/test` send the caller one push, so "is this actually
/// working?" is answerable from the settings screen instead of by waiting for a
/// real event. Reports how many of the caller's devices accepted it. One
/// account runs one test at a time; the next waits for it to end.
pub async fn push_test(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    let one_at_a_time = push_test_lock(&user.id).lock_owned().await;
    let bg = state.clone();
    let delivered = blocking(move || {
        let _held = one_at_a_time;
        kroma_engine::services::notify::push::send_test(&bg, &user)
    })
    .await?;
    Ok(Json(serde_json::json!({ "delivered": delivered })).into_response())
}

fn push_test_lock(user_id: &str) -> Arc<tokio::sync::Mutex<()>> {
    let mut locks = PUSH_TESTS.lock().unwrap_or_else(PoisonError::into_inner);
    locks.entry(user_id.to_string()).or_default().clone()
}

#[cfg(test)]
mod tests {
    use super::push_test_lock;

    #[test]
    fn a_second_push_test_of_one_account_waits_for_the_first() {
        let _first = push_test_lock("push-test-a").try_lock_owned().unwrap();

        let second = push_test_lock("push-test-a").try_lock_owned();
        let other = push_test_lock("push-test-b").try_lock_owned();

        assert!(second.is_err());
        assert!(other.is_ok());
    }
}
