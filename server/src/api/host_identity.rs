//! The `/_host/identity` callbacks: the module that looks after the KROMA+
//! licence learns this server's public key, and has it sign a request to the
//! licence service. The key itself stays here, and so does the signature a
//! relay asks for, which no module can have made.

use std::sync::Arc;

use axum::extract::{FromRequestParts, State};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use kroma_engine::services::server_key::{RELAY_SETTING, identity};
use kroma_module_supervisor::Supervisor;
use kroma_pass::{PublicKey, Purpose};
use serde::{Deserialize, Serialize};

use super::host_config::caller;
use crate::api::util::blocking;
use crate::state::SharedState;

/// The `/_host/identity` routes. Merge into the `/api` router before the
/// `Extension(supervisor)` layer, which their caller check reads.
pub fn routes() -> Router<SharedState> {
    let own_key = Router::new().route("/", get(key)).route("/sign", post(sign));
    Router::new().nest("/_host/identity", own_key)
}

struct LicenceKeeper;

impl FromRequestParts<SharedState> for LicenceKeeper {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, _: &SharedState) -> Result<Self, Response> {
        let (supervisor, module) = parts
            .extensions
            .get::<Arc<Supervisor>>()
            .and_then(|supervisor| Some((supervisor, caller(supervisor, &parts.headers)?)))
            .ok_or_else(|| (StatusCode::UNAUTHORIZED, "bad host token").into_response())?;
        let declared = supervisor
            .settings_scope(&module)
            .is_some_and(|scope| scope.writes(RELAY_SETTING));
        if declared {
            Ok(Self)
        } else {
            let needed = format!("only a module that writes the setting {RELAY_SETTING:?} may");
            Err((StatusCode::FORBIDDEN, needed).into_response())
        }
    }
}

#[derive(Serialize)]
struct Key {
    key: PublicKey,
}

#[derive(Deserialize)]
struct Ask {
    payload: String,
}

#[derive(Serialize)]
struct Signed {
    key: PublicKey,
    signature: String,
}

async fn key(State(state): State<SharedState>, _: LicenceKeeper) -> Result<Json<Key>, Response> {
    let identity = blocking(move || identity(&state.settings, &state.db)).await?;
    Ok(Json(Key {
        key: identity.public(),
    }))
}

async fn sign(
    State(state): State<SharedState>,
    _: LicenceKeeper,
    Json(Ask { payload }): Json<Ask>,
) -> Result<Json<Signed>, Response> {
    let identity = blocking(move || identity(&state.settings, &state.db)).await?;
    Ok(Json(Signed {
        key: identity.public(),
        signature: identity.sign(Purpose::Plus, &[payload.as_bytes()]),
    }))
}
