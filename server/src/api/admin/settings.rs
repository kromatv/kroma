//! Settings management: the grouped settings schema (+ current values) and a
//! patch endpoint that persists changes to the settings store.

use std::collections::BTreeMap;

use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::api::error::{json_error, lerr, lerr_with};
use crate::api::permission::SettingsManager;
use crate::api::util::query;
use crate::db;
use crate::i18n::ReqLocale;
use crate::infra::events::ServerEvent;
use crate::model::User;
use crate::services::email::{self, RelayError};
use crate::services::jobs::now_secs;
use crate::services::settings::{self, EmailDelivery};
use crate::services::updates;
use crate::state::SharedState;
use axum::routing::{get, post};
use axum::Router;

/// Admin settings. Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/settings", get(get_settings).put(put_settings))
        .route("/settings/smtp-test", post(smtp_test))
        .route("/settings/relay-test", post(relay_test))
}

const RECYCLE_BIN: &str = "acqRecycleBin";

const KEYS_WITH_THEIR_OWN_ENDPOINT: &[&str] = &[
    settings::SIGN_IN_KEY,
    crate::services::flags::SETTING_KEY,
    crate::services::backup::schedule::ENABLED_KEY,
    crate::services::backup::schedule::FOLDER_KEY,
    crate::services::backup::schedule::KEEP_KEY,
];

#[derive(Debug, Deserialize)]
pub struct SettingsQuery {
    pub view: Option<String>,
}

/// `GET /api/admin/settings?view=general|network|transcoder` → grouped schema +
/// current values.
pub async fn get_settings(
    State(state): State<SharedState>,
    SettingsManager(user): SettingsManager,
    Query(q): Query<SettingsQuery>,
    ReqLocale(requested): ReqLocale,
) -> Result<Response, Response> {
    let view = q.view.unwrap_or_else(|| "general".into());
    let locale = user
        .language
        .as_deref()
        .and_then(crate::i18n::normalize)
        .unwrap_or(requested);
    let groups = settings::groups(&view, &state.settings, &state.config, locale);
    Ok(Json(crate::api::dto::SettingsView { view, groups }).into_response())
}

/// `PUT /api/admin/settings` body = `{ key: value, … }` → persist a patch.
pub async fn put_settings(
    State(state): State<SharedState>,
    SettingsManager(user): SettingsManager,
    Json(mut patch): Json<BTreeMap<String, Value>>,
) -> Result<Response, Response> {
    patch.retain(|key, _| !KEYS_WITH_THEIR_OWN_ENDPOINT.contains(&key.as_str()));
    if let Some(list) = patch.get("libraries").cloned() {
        refuse_library_loss(&state, &user, list).await?;
    }
    if let Some(bin) = patch.get(RECYCLE_BIN).and_then(Value::as_str) {
        refuse_bin_among_libraries(&state, &user, bin)?;
    }
    pair_update_switches(&mut patch);
    let written = state.settings.set_patch(&state.db, patch);
    for key in &written {
        apply_live(&state, key);
    }
    state.events.publish(ServerEvent::SettingsUpdated);
    Ok(Json(json!({ "updated": written })).into_response())
}

async fn refuse_library_loss(
    state: &SharedState,
    user: &User,
    list: Value,
) -> Result<(), Response> {
    let refused = query(&state.db, move |pool| settings::refusal(&pool, &list)).await?;
    let Some(refusal) = refused else {
        return Ok(());
    };
    let notice = refusal.notice();
    Err(lerr_with(
        super::user_locale(user),
        StatusCode::BAD_REQUEST,
        notice.key,
        &[("libraries", &notice.libraries)],
    ))
}

fn refuse_bin_among_libraries(state: &SharedState, user: &User, bin: &str) -> Result<(), Response> {
    let bin = bin.trim();
    if bin.is_empty() || bin == state.settings.get_str(RECYCLE_BIN).trim() {
        return Ok(());
    }
    let defs = settings::library_defs(&state.settings, &state.config).unwrap_or_default();
    match settings::library_sharing_files(&defs, &[bin.to_string()], None) {
        Some(library) => Err(lerr_with(
            super::user_locale(user),
            StatusCode::CONFLICT,
            "error.recycleBinInLibrary",
            &[("library", &library.name)],
        )),
        None => Ok(()),
    }
}

// Automatic installation requires discovery. Turning discovery off also
// revokes permission to install without a manual confirmation.
fn pair_update_switches(patch: &mut BTreeMap<String, Value>) {
    if patch.get("autoUpdate") == Some(&json!(false)) {
        patch.insert("autoInstallUpdates".into(), json!(false));
    } else if patch.get("autoInstallUpdates") == Some(&json!(true)) {
        patch.insert("autoUpdate".into(), json!(true));
    }
}

fn apply_live(state: &SharedState, key: &str) {
    let stored = &state.settings;
    match key {
        "transcodeCacheLimit" => {
            let budget = settings::transcode_cache_limit_bytes(stored);
            state.hls.set_cache_budget(budget);
        }
        "mediaConcurrency" => {
            kroma_media::ffmpeg_gate::set_capacity(settings::media_workers(stored));
        }
        settings::ENCODER_KEY => settings::apply_encoder_choice(stored),
        // A server that booted with the switch off has no identifier, and the moment
        // it is switched on the settings page has to name one: it is what an operator
        // quotes to have their row erased.
        settings::stats::ENABLED_KEY => {
            settings::stats::ensure_identity(stored, &state.db);
        }
        updates::CHANNEL_KEY => check_the_new_channel(state),
        _ => {}
    }
}

fn check_the_new_channel(state: &SharedState) {
    if !state.settings.get_bool(updates::AUTO_KEY) {
        return;
    }
    let state = state.clone();
    tokio::task::spawn_blocking(move || {
        let checked = updates::check(&state);
        checked.inspect_err(|error| tracing::warn!("the update check after a channel change failed: {error}"))
    });
}

/// `POST /api/admin/settings/smtp-test` → send a short probe to the caller's own
/// address with the saved SMTP settings. The answer names the address it went
/// to; a failure carries the localized reason plus the transport's own words.
pub async fn smtp_test(
    State(state): State<SharedState>,
    SettingsManager(user): SettingsManager,
) -> Result<Response, Response> {
    let loc = super::user_locale(&user);
    if settings::email_delivery(&state.settings) != EmailDelivery::Smtp {
        return Err(lerr(loc, StatusCode::BAD_REQUEST, "admin.smtpTestDisabled"));
    }
    let sent = email::send_test(&state.settings, &user.email, loc).await;
    let answer = sent.map(|()| Json(json!({ "sentTo": user.email })).into_response());
    answer.map_err(|e| {
        let prefix = crate::i18n::t(loc, "admin.smtpTestFailed", &[]);
        json_error(StatusCode::BAD_GATEWAY, &format!("{prefix}: {e}"))
    })
}

/// `POST /api/admin/settings/relay-test` → register with the relay if need be
/// and send a short probe to the owner's own address. Until the owner has
/// activated this server on the relay, what goes out is the relay's question
/// instead (which verifies the owner's address too); the answer says so with
/// `asked: true`, and the next test is a delivery.
pub async fn relay_test(
    State(state): State<SharedState>,
    SettingsManager(user): SettingsManager,
) -> Result<Response, Response> {
    let loc = super::user_locale(&user);
    if settings::email_delivery(&state.settings) != EmailDelivery::Relay {
        return Err(lerr(
            loc,
            StatusCode::BAD_REQUEST,
            "admin.relayTestDisabled",
        ));
    }
    let Some(origin) = super::web_base(&state) else {
        return Err(lerr(
            loc,
            StatusCode::BAD_REQUEST,
            "admin.relayTestNoAddress",
        ));
    };
    let target = email::RelayTarget {
        url: super::relay_url(&state),
        origin: &origin,
    };
    let failed = |e: String| {
        let prefix = crate::i18n::t(loc, "admin.relayTestFailed", &[]);
        json_error(StatusCode::BAD_GATEWAY, &format!("{prefix}: {e}"))
    };
    match email::relay_test(&state.settings, &state.db, &target, &user.email, loc).await {
        Ok(()) => Ok(Json(json!({ "sentTo": user.email })).into_response()),
        Err(RelayError::Inactive) => {
            let token = crate::services::auth::random_token();
            let expires_at = now_secs() + super::users::links::VERIFY_TTL;
            let (row_token, uid, address) = (token.clone(), user.id.clone(), user.email.clone());
            query(&state.db, move |pool| {
                db::create_verification(&pool, &row_token, &uid, &address, &uid, expires_at)
            })
            .await?;
            let question = email::OutboundEmail {
                to: user.email.clone(),
                locale: loc,
                url: String::new(),
                server_name: state.settings.get_str("serverName"),
                kind: email::EmailKind::Activate,
            };
            email::ask_activation(&state.settings, &state.db, &target, &question, &token)
                .await
                .map_err(failed)?;
            Ok(Json(json!({ "sentTo": user.email, "asked": true })).into_response())
        }
        Err(e) => Err(failed(e.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installing_updates_alone_goes_with_looking_for_them() {
        let paired = |key: &str, on: bool| {
            let mut patch = BTreeMap::from([(key.to_string(), json!(on))]);
            pair_update_switches(&mut patch);
            json!(patch)
        };

        let both = |on: bool| json!({ "autoUpdate": on, "autoInstallUpdates": on });
        assert_eq!(paired("autoUpdate", false), both(false));
        assert_eq!(paired("autoInstallUpdates", true), both(true));
        assert_eq!(paired("autoUpdate", true), json!({ "autoUpdate": true }));
        let off = json!({ "autoInstallUpdates": false });
        assert_eq!(paired("autoInstallUpdates", false), off);
    }
}
