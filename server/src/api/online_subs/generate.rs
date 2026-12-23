//! Registering a subtitle generation and running it: the request, the blocking
//! model work behind it, and the progress the client polls.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::{Deserialize, Serialize};

use crate::api::error::json_error;
use crate::api::permission::require;
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
use crate::model::Permission;
use crate::services::subtitles::{Admission, GenMode, GenRequest};
use crate::state::SharedState;

mod admission;
mod running;
mod source;

use admission::{
    busy, media_path, refuse_kids, refuse_replacing, refuse_unavailable, spoken_label, track_label,
};
use running::Running;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateReq {
    #[serde(default)]
    pub mode: Option<String>,
    pub lang: String,
    #[serde(default)]
    pub spoken_lang: Option<String>,
    #[serde(default)]
    pub quality: Option<String>,
    #[serde(default)]
    pub audio_track: Option<u32>,
    #[serde(default)]
    pub source_track: Option<usize>,
    #[serde(default)]
    pub source_sub_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GenStarted {
    gen_id: String,
}

/// `POST /api/items/:id/subtitles/generate` → register + start a generation, return
/// its `genId`. The work runs on a blocking thread; poll `generations` for progress.
/// An account runs one generation at a time and the server a few; replacing a
/// track that already exists takes `library.manage`. Refused to a Kids session.
pub async fn generate(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
    Json(req): Json<GenerateReq>,
) -> Response {
    let started = admit(&state, &viewer, (&id, req))
        .await
        .and_then(|admitted| start(&state, &viewer.user.id, admitted));
    match started {
        Ok(gen_id) => (StatusCode::ACCEPTED, Json(GenStarted { gen_id })).into_response(),
        Err(resp) => resp,
    }
}

struct Admitted {
    item_id: String,
    abs: String,
    req: GenerateReq,
    mode: GenMode,
    target_lang: String,
}

async fn admit(
    state: &SharedState,
    viewer: &Viewer,
    (id, req): (&str, GenerateReq),
) -> Result<Admitted, Response> {
    refuse_kids(state, &viewer.user).await?;
    visibility::gate(state, viewer, Title::Item(id)).await?;
    let target_lang = track_label(&req.lang)?;
    spoken_label(req.spoken_lang.as_deref())?;
    let abs = media_path(state, id).await?;
    let mode = GenMode::parse(req.mode.as_deref().unwrap_or("transcribe"));
    refuse_unavailable(state, mode)?;
    refuse_replacing(state, &viewer.user, (id, mode.track_id(id, &target_lang))).await?;
    Ok(Admitted {
        item_id: id.to_string(),
        abs,
        req,
        mode,
        target_lang,
    })
}

fn start(state: &SharedState, starter: &str, admitted: Admitted) -> Result<String, Response> {
    let asked = GenRequest {
        item_id: &admitted.item_id,
        mode: admitted.mode.name(),
        lang: &admitted.target_lang,
        starter,
    };
    let handle = match state.subtitle_gen.admit(asked) {
        Admission::Joined(gen_id) => return Ok(gen_id),
        Admission::Busy => return Err(busy()),
        Admission::Started(handle) => handle,
    };
    let gen_id = handle.id().to_string();
    let running = Running {
        state: state.clone(),
        admitted,
        handle,
    };
    tokio::spawn(running.finish());
    Ok(gen_id)
}

/// `GET /api/items/:id/subtitles/generations` → live + recently-finished generations.
pub async fn generations(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    Json(state.subtitle_gen.views_for(&id)).into_response()
}

/// `DELETE /api/items/:id/subtitles/generations/:gen` → request cancellation, by
/// the account that started the generation or one with `library.manage`.
pub async fn cancel_generation(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path((id, gen)): Path<(String, String)>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    let Some(starter) = state.subtitle_gen.starter_on(&id, &gen) else {
        return json_error(StatusCode::NOT_FOUND, "generation not found");
    };
    if starter != viewer.user.id {
        if let Err(resp) = require(&viewer.user, Permission::LibraryManage) {
            return resp;
        }
    }
    state.subtitle_gen.cancel(&gen);
    StatusCode::NO_CONTENT.into_response()
}
