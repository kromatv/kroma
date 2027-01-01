//! Per-element treatment views: the stages applied to one movie/episode
//! (`GET /pipeline/item/:id`) or a whole series (`GET /pipeline/show/:id`),
//! aggregated across seasons/episodes for shows. The status shown here is built
//! with the SAME rule as the elements list so the drawer never disagrees with
//! it. Reads need any admin capability.

use axum::extract::{Path as AxPath, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;

use crate::api::error::json_error;
use crate::api::permission::AnyAdmin;
use crate::api::util::query;
use crate::db;
use crate::model::{ElementProcessing, Kind, MediaItem, ShowDetail, Treatment};
use crate::services::pipeline::elements::resolve_status;
use crate::state::SharedState;

const ASSUMED_DONE: bool = true;

struct Stage<'a> {
    key: &'static str,
    subjects: &'a [String],
    done_without_a_task: bool,
}

impl Stage<'_> {
    fn treatment(&self, pool: &db::Pool) -> anyhow::Result<Treatment> {
        let ledger = db::pipeline::worst_status(pool, self.key, self.subjects)?;
        let status = resolve_status(ledger.as_deref(), self.done_without_a_task, false);
        Ok(Treatment {
            key: self.key.to_string(),
            status: status.to_string(),
            error: None,
        })
    }
}

/// `GET /api/admin/pipeline/item/:id` → the treatments applied to one movie or
/// episode. Movies get probe/metadata/storyboard/embed; episodes get
/// probe/storyboard/markers (their metadata/embedding live on the show). A
/// preview clip, the songs and the faces are listed for the titles that were asked for them.
pub async fn item_processing(
    State(state): State<SharedState>,
    _: AnyAdmin,
    AxPath(id): AxPath<String>,
) -> Result<Response, Response> {
    let treatments = query(&state.db, move |pool| {
        let item = db::get_item(&pool, &id)?;
        item.map(|item| with_those_asked_for(&pool, item_treatments(&pool, &item)?, &[item.id]))
            .transpose()
    })
    .await?;
    processing(treatments, "item not found")
}

fn item_treatments(pool: &db::Pool, item: &MediaItem) -> anyhow::Result<Vec<Treatment>> {
    let files = db::file_ids_for_item(pool, &item.id)?;
    let probe = stage("probe", &files, db::item_probed(pool, &item.id)?);
    let itself = std::slice::from_ref(&item.id);
    let storyboard = stage("storyboard", itself, ASSUMED_DONE);
    let subtitles = stage("subtitles", itself, ASSUMED_DONE);
    if item.kind == Kind::Episode {
        let season = season_subject(item);
        let markers = stage("markers", season.as_slice(), ASSUMED_DONE);
        return treatments(pool, &[probe, storyboard, subtitles, markers]);
    }
    let metadata = stage("metadata", itself, item.metadata.is_some());
    let embed = stage("embed", itself, db::has_vector(pool, &item.id)?);
    treatments(pool, &[probe, metadata, storyboard, subtitles, embed])
}

fn with_those_asked_for(
    pool: &db::Pool,
    mut treatments: Vec<Treatment>,
    subjects: &[String],
) -> anyhow::Result<Vec<Treatment>> {
    for optional in ["preview", "songs", "faces"] {
        if db::pipeline::worst_status(pool, optional, subjects)?.is_some() {
            treatments.push(stage(optional, subjects, ASSUMED_DONE).treatment(pool)?);
        }
    }
    Ok(treatments)
}

fn season_subject(episode: &MediaItem) -> Option<String> {
    let show_id = episode.show_id.as_deref()?;
    Some(format!("{show_id}#{}", episode.season?))
}

/// `GET /api/admin/pipeline/show/:id` → the treatments applied to a whole series,
/// aggregated across its seasons/episodes (a stage is "done" only when every
/// episode's is).
#[tracing::instrument(level = "trace", skip_all)]
pub async fn show_processing(
    State(state): State<SharedState>,
    _: AnyAdmin,
    AxPath(id): AxPath<String>,
) -> Result<Response, Response> {
    let treatments = query(&state.db, move |pool| {
        let show = db::get_show(&pool, &id)?;
        show.map(|show| show_treatments(&pool, &show)).transpose()
    })
    .await?;
    processing(treatments, "show not found")
}

fn show_treatments(pool: &db::Pool, detail: &ShowDetail) -> anyhow::Result<Vec<Treatment>> {
    let show = &detail.show;
    let itself = std::slice::from_ref(&show.id);
    let seasons: Vec<String> = detail
        .seasons
        .iter()
        .map(|season| format!("{}#{}", show.id, season.number))
        .collect();
    let on_disk: Vec<&MediaItem> = detail
        .seasons
        .iter()
        .flat_map(|season| &season.episodes)
        .collect();
    let episodes: Vec<String> = on_disk.iter().map(|episode| episode.id.clone()).collect();
    let (files, probed) = probed_files(&on_disk);
    let stages = [
        stage("probe", &files, probed),
        stage("metadata", itself, show.metadata.is_some()),
        stage("storyboard", &episodes, ASSUMED_DONE),
        stage("subtitles", &episodes, ASSUMED_DONE),
        stage("markers", &seasons, ASSUMED_DONE),
        stage("embed", itself, db::has_vector(pool, &show.id)?),
    ];
    with_those_asked_for(pool, treatments(pool, &stages)?, &episodes)
}

fn probed_files(episodes: &[&MediaItem]) -> (Vec<String>, bool) {
    let is_probed = |episode: &&MediaItem| {
        !episode.files.is_empty() && episode.files.iter().all(|file| file.probed)
    };
    let files = episodes.iter().flat_map(|episode| &episode.files);
    let ids = files.map(|file| file.id.clone()).collect();
    (ids, !episodes.is_empty() && episodes.iter().all(is_probed))
}

fn stage<'a>(key: &'static str, subjects: &'a [String], done_without_a_task: bool) -> Stage<'a> {
    Stage {
        key,
        subjects,
        done_without_a_task,
    }
}

fn treatments(pool: &db::Pool, stages: &[Stage]) -> anyhow::Result<Vec<Treatment>> {
    stages.iter().map(|stage| stage.treatment(pool)).collect()
}

fn processing(treatments: Option<Vec<Treatment>>, missing: &str) -> Result<Response, Response> {
    match treatments {
        Some(treatments) => Ok(Json(ElementProcessing { treatments }).into_response()),
        None => Err(json_error(StatusCode::NOT_FOUND, missing)),
    }
}
