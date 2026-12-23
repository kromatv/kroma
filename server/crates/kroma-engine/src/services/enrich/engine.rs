use std::path::PathBuf;
use std::sync::Arc;

use crate::db::Pool;
use crate::i18n::content_locales;
use crate::infra::events::Bus;
use crate::infra::metadata::{self, Cache, Resolved};
use crate::point::Point;
use crate::state::SharedState;

use super::jobs::Job;

#[derive(Clone)]
pub(super) struct Engine {
    pub(super) pool: Pool,
    pub(super) cache: Arc<Cache>,
    pub(super) api_key: String,
    pub(super) language: String,
    pub(super) data_dir: PathBuf,
    pub(super) theme_songs: bool,
    pub(super) bus: Bus,
    pub(super) embedder: Point,
}

pub(super) fn engine_for(state: &SharedState, api_key: String) -> Engine {
    Engine {
        pool: state.db.clone(),
        cache: state.metadata_cache.clone(),
        api_key,
        language: crate::services::settings::metadata_language(&state.settings, &state.config),
        data_dir: state.config.data_dir.clone(),
        theme_songs: crate::services::settings::theme_songs_enabled(&state.settings),
        bus: state.events.clone(),
        embedder: state.embedder.clone(),
    }
}

impl Engine {
    pub(super) fn details(&self, job: &Job, langs: &[&str], tmdb_id: u64) -> Option<Resolved> {
        metadata::lookup_all_by_id(
            &self.cache,
            &self.api_key,
            &self.language,
            langs,
            job.target,
            tmdb_id,
        )
    }

    pub(super) fn search(&self, job: &Job) -> Option<Resolved> {
        metadata::lookup_all(
            &self.cache,
            &self.api_key,
            &self.language,
            content_locales(),
            job.target,
            &job.title,
            job.year,
        )
    }
}
