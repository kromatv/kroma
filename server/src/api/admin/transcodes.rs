//! What the box is re-encoding right now. A session whose title left the catalog
//! is still listed, with no name, because it still costs what it costs.

use std::collections::{HashMap, HashSet};

use axum::extract::State;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;

use crate::api::permission::AnyAdmin;
use crate::api::util::query;
use crate::db;
use crate::model::MediaItem;
use crate::state::SharedState;
use kroma_media::hls::{HlsEngine, Transcode};

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new().route("/transcodes", get(transcodes))
}

/// The pipeline this host re-encodes on, and the sentence that explains it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hardware {
    pub accel: String,
    pub reason: String,
    pub accelerated: bool,
}

/// One live remux plus what the catalog and the sampler know about it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveTranscode {
    #[serde(flatten)]
    pub session: Transcode,
    pub title: Option<String>,
    pub show_title: Option<String>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub cpu: Option<f32>,
}

/// `GET /api/admin/transcodes` → every remux running now, the silicon they run
/// on, and what the cache they write is costing the disk.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Transcodes {
    pub hardware: Hardware,
    pub sessions: Vec<LiveTranscode>,
    pub encoding: usize,
    pub cache_bytes: u64,
}

async fn transcodes(State(state): State<SharedState>, _: AnyAdmin) -> Result<Response, Response> {
    let live = state.hls.live().await;
    let ids: HashSet<String> = live.iter().map(|t| t.item_id.clone()).collect();
    let me = state.clone();
    let (items, cache_bytes) = query(&state.db, move |pool| {
        Ok((items_of(&pool, ids), me.hls.cache_bytes()))
    })
    .await?;
    Ok(Json(Transcodes {
        hardware: hardware(),
        encoding: encoding(&live),
        sessions: live
            .into_iter()
            .map(|session| LiveTranscode {
                cpu: session.pid.and_then(|pid| state.metrics.process_cpu(pid)),
                ..LiveTranscode::of(items.get(&session.item_id), session)
            })
            .collect(),
        cache_bytes,
    })
    .into_response())
}

fn encoding(live: &[Transcode]) -> usize {
    live.iter()
        .filter(|t| t.transcodes_video && t.resting.is_none())
        .count()
}

fn hardware() -> Hardware {
    let detected = HlsEngine::hardware();
    Hardware {
        accel: detected.accel.label().to_owned(),
        reason: detected.reason.clone(),
        accelerated: detected.accel.is_device(),
    }
}

impl LiveTranscode {
    fn of(item: Option<&MediaItem>, session: Transcode) -> Self {
        Self {
            title: item.map(|i| i.title.clone()),
            show_title: item.and_then(|i| i.show_title.clone()),
            season: item.and_then(|i| i.season),
            episode: item.and_then(|i| i.episode),
            cpu: None,
            session,
        }
    }
}

fn items_of(pool: &db::Pool, ids: HashSet<String>) -> HashMap<String, MediaItem> {
    ids.into_iter()
        .filter_map(|id| {
            let item = db::get_item(pool, &id).ok().flatten()?;
            Some((id, item))
        })
        .collect()
}

#[cfg(test)]
mod tests;
