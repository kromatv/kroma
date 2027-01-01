//! Storage + cache management: volume totals, media/cache usage, and a
//! cache-clear action.

use std::collections::HashSet;
use std::path::Path;

use axum::extract::State;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::json;

use crate::api::dto::{CacheInfo, StorageInfo};
use crate::api::permission::{AnyAdmin, SettingsManager};
use crate::api::util::{blocking, query};
use crate::db::{self, Pool};
use crate::infra::folder_usage::FolderUsage;
use crate::infra::image::drop_copies;
use crate::services::image_cache::uploaded_pictures;
use crate::services::fingerprint::kept;
use crate::state::{AppState, SharedState};
use axum::routing::{get, post};
use axum::Router;

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/storage", get(storage))
        .route("/cache/clear", post(clear_cache))
        .route("/cache/reset-metadata", post(reset_metadata))
}

/// `GET /api/admin/storage` → volumes, totals, and cache usage.
pub async fn storage(State(state): State<SharedState>, _: AnyAdmin) -> Result<Response, Response> {
    let me = state.clone();
    let info = query(&state.db, move |pool| Ok(storage_info(&me, &pool))).await?;
    Ok(Json(info).into_response())
}

fn storage_info(state: &AppState, pool: &Pool) -> StorageInfo {
    let volumes = crate::infra::metrics::read_disks();
    let total_bytes: u64 = volumes.iter().map(|v| v.total_bytes).sum();
    let used_bytes: u64 = volumes.iter().map(|v| v.used_bytes).sum();
    StorageInfo {
        volumes,
        total_bytes,
        used_bytes,
        available_bytes: total_bytes.saturating_sub(used_bytes),
        media_bytes: counted(state.listings.totals.media_bytes(pool).unwrap_or_default()),
        cache: cache_info(state, pool),
    }
}

fn cache_info(state: &AppState, pool: &Pool) -> CacheInfo {
    let measured = state.image_cache.usage();
    let images = measured.unwrap_or_default();
    let transcode_bytes = state.hls.cache_bytes();
    let (items, shows, embeddings) = state.listings.totals.described(pool).unwrap_or_default();
    CacheInfo {
        dir: state
            .config
            .data_dir
            .join("hls")
            .to_string_lossy()
            .into_owned(),
        bytes: transcode_bytes + images.bytes,
        limit: state.settings.get_str("cacheLimit"),
        transcode_limit: state.settings.get_str("transcodeCacheLimit"),
        transcode_bytes,
        images_bytes: images.bytes,
        images_count: images.files,
        images_measured: measured.is_some(),
        enriched_items: counted(items),
        enriched_shows: counted(shows),
        embeddings: counted(embeddings),
    }
}

fn counted(rows: i64) -> u64 {
    rows.try_into().unwrap_or_default()
}

/// `POST /api/admin/cache/clear` → wipe transcode + image caches, all but the
/// pictures somebody uploaded and the films open now.
pub async fn clear_cache(
    State(state): State<SharedState>,
    _: SettingsManager,
) -> Result<Response, Response> {
    let me = state.clone();
    let open = state.hls.folders().await;
    let freed = blocking(move || wipe_caches(&me, open)).await?;
    remake_outputs(&state).await;
    Ok(Json(json!({ "freedBytes": freed })).into_response())
}

fn wipe_caches(state: &AppState, open: Vec<String>) -> anyhow::Result<u64> {
    let mut kept = uploaded_pictures(&state.db)?;
    kept.extend(open);
    let freed: u64 = ["hls", "images", "storyboards", "previews", kept::FOLDER]
        .map(|cache| state.config.data_dir.join(cache))
        .iter()
        .map(|cache| empty(cache, &kept))
        .sum();
    let copies = drop_copies(&state.config.data_dir);
    state.image_cache.measure();
    Ok(freed + copies)
}

fn empty(cache: &Path, kept: &HashSet<String>) -> u64 {
    let entries = std::fs::read_dir(cache).into_iter().flatten().flatten();
    entries
        .filter(|entry| !kept.contains(&*entry.file_name().to_string_lossy()))
        .map(|entry| remove(&entry.path()))
        .sum()
}

fn remove(path: &Path) -> u64 {
    let held = FolderUsage::of(path).bytes;
    let removed = if path.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        std::fs::remove_file(path)
    };
    removed.map_or(0, |()| held)
}

async fn remake_outputs(state: &SharedState) {
    // The pipeline skips on input signatures, not output presence, so without a
    // re-queue the ledger stays `done` and the deleted outputs never come back.
    // Metadata is re-queued rather than forced so a disk-clear never stampedes TMDB.
    let now = crate::services::jobs::now_ms();
    let _ = query(&state.db, move |pool| {
        db::pipeline::requeue_stage(&pool, "storyboard", now)?;
        db::pipeline::requeue_stage(&pool, "preview", now)?;
        db::pipeline::requeue_stage(&pool, "metadata", now)?;
        Ok(())
    })
    .await;
    let _ = state.jobs.trigger(
        state.clone(),
        crate::services::jobs::JobKey("pipeline.storyboard"),
        "clear-cache",
    );
}

/// `POST /api/admin/cache/reset-metadata` → drop every resolved TMDB metadata
/// row and the in-memory lookup cache, forcing a full re-fetch. On-disk images
/// survive; `clear_cache` is what removes those.
pub async fn reset_metadata(
    State(state): State<SharedState>,
    _: SettingsManager,
) -> Result<Response, Response> {
    let now = crate::services::jobs::now_ms();
    let (items, shows) = query(&state.db, move |pool| {
        let cleared = db::reset_all_metadata(&pool)?;
        // A reset changes neither stage's signature, so without a re-queue
        // neither would ever run again.
        db::pipeline::requeue_stage(&pool, "metadata", now)?;
        db::pipeline::requeue_stage(&pool, "embed", now)?;
        Ok(cleared)
    })
    .await?;
    state.metadata_cache.clear();
    // `embed` chains after `metadata` via its `AfterJob` trigger.
    let _ = state.jobs.trigger(
        state.clone(),
        crate::services::jobs::JobKey("pipeline.metadata"),
        "reset-metadata",
    );
    Ok(Json(json!({ "items": items, "shows": shows })).into_response())
}
