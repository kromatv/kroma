use std::collections::HashMap;

use tracing::warn;

use crate::db;
use crate::i18n::content_locales;
use crate::infra::events::ServerEvent;
use crate::infra::image;
use crate::infra::theme;
use crate::model::Metadata;
use crate::services::embeddings;

use super::engine::Engine;
use super::episodes::{enrich_episodes, TvShow};
use super::jobs::Job;
use super::lang::{primary_lang, stale_langs};
use super::pins::identified;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Outcome {
    Resolved,
    Missed,
    Failed,
}

struct Found {
    meta: Metadata,
    by_lang: HashMap<String, Metadata>,
    vector: Vec<f32>,
}

pub(super) fn process_job(eng: &Engine, job: Job) -> Outcome {
    let job = identified(eng, job);
    if let Some(tmdb_id) = job.resolved_tmdb {
        refresh_episodes(eng, &job, tmdb_id);
        fill_stale_langs(eng, &job, tmdb_id);
        return Outcome::Resolved;
    }
    let Some(found) = look_up(eng, &job) else {
        return Outcome::Missed;
    };
    if let Err(e) = store(eng, &job, &found.meta) {
        warn!(id = %job.id, error = %e, "failed to store metadata");
        return Outcome::Failed;
    }
    store_beside(eng, &job, &found);
    Outcome::Resolved
}

fn refresh_episodes(eng: &Engine, job: &Job, tmdb_id: u64) {
    if job.is_show && tmdb_id != 0 {
        let show = TvShow {
            id: &job.id,
            tmdb_id,
        };
        enrich_episodes(eng, content_locales(), &show);
    }
}

fn fill_stale_langs(eng: &Engine, job: &Job, tmdb_id: u64) {
    let stale = stale_langs(&eng.pool, job.kind(), &job.id, content_locales());
    let want: Vec<&str> = stale.iter().map(String::as_str).collect();
    if want.is_empty() {
        return;
    }
    let Some(resolved) = eng.details(job, &want, tmdb_id) else {
        warn!(id = %job.id, "metadata unreachable; keeping the language it already has");
        return;
    };
    // Only the languages TMDB actually answered for. One whose request failed
    // says nothing about the title, and recording "there is nothing here" for it
    // would overwrite what is stored and stamp it current, so nothing would ever
    // ask again.
    let asked: Vec<String> = stale
        .iter()
        .filter(|lang| !resolved.unreachable.contains(*lang))
        .cloned()
        .collect();
    let by_lang = with_title_art(eng, resolved.by_lang);
    if let Err(e) = db::fill_languages(&eng.pool, job.kind(), &job.id, &by_lang, &asked) {
        warn!(id = %job.id, error = %e, "failed to fill missing languages");
    }
}

fn with_title_art(eng: &Engine, by_lang: HashMap<String, Metadata>) -> HashMap<String, Metadata> {
    by_lang
        .into_iter()
        .map(|(lang, meta)| (lang, image::localize_title_art(&eng.data_dir, meta)))
        .collect()
}

fn look_up(eng: &Engine, job: &Job) -> Option<Found> {
    let resolved = match job.pin.or(job.refetch) {
        Some(tmdb_id) => eng.details(job, content_locales(), tmdb_id),
        None => eng.search(job),
    };
    let mut by_lang = resolved?.by_lang;
    let primary = primary_lang(&by_lang, &eng.language);
    let meta = image::localize(&eng.data_dir, by_lang.remove(&primary)?);
    let mut by_lang = with_title_art(eng, by_lang);
    by_lang.insert(primary, meta.clone());
    let meta = with_theme(eng, meta);
    let doc = kroma_domain::build_doc(&job.title, job.year, &meta);
    let vector = embeddings::embed(&eng.embedder, &doc);
    Some(Found {
        meta,
        by_lang,
        vector,
    })
}

// Disabled leaves `theme_url` None, so a re-scan also clears any theme cached
// while the feature was on.
fn with_theme(eng: &Engine, meta: Metadata) -> Metadata {
    if eng.theme_songs {
        theme::localize(&eng.data_dir, meta)
    } else {
        meta
    }
}

fn store(eng: &Engine, job: &Job, meta: &Metadata) -> anyhow::Result<()> {
    if job.is_show {
        db::set_show_metadata(&eng.pool, &job.id, meta)
    } else {
        db::set_item_metadata(&eng.pool, &job.id, meta)
    }
}

// Every write here is best-effort: a failure must not drop the blob and the art
// already stored.
fn store_beside(eng: &Engine, job: &Job, found: &Found) {
    rename_if_pinned(eng, job, &found.meta);
    if let Err(e) = db::store_localized(&eng.pool, job.kind(), &job.id, &found.meta, &found.by_lang)
    {
        warn!(id = %job.id, error = %e, "failed to store localized metadata cache");
    }
    if let Err(e) = db::set_item_vector(&eng.pool, &job.id, &found.vector) {
        warn!(id = %job.id, error = %e, "failed to store embedding");
    }
    refresh_episodes(eng, job, found.meta.tmdb_id);
    let id = job.id.clone();
    eng.bus.publish(if job.is_show {
        ServerEvent::ShowUpdated { id }
    } else {
        ServerEvent::ItemUpdated { id }
    });
}

// Only a pinned (trusted) match renames the row; a plain auto-search match
// keeps its parsed title, which is the safer label for a low-confidence guess.
fn rename_if_pinned(eng: &Engine, job: &Job, meta: &Metadata) {
    if job.pin.is_none() {
        return;
    }
    let title = meta.title.as_deref().map(str::trim).unwrap_or_default();
    if title.is_empty() || title == job.title {
        return;
    }
    let renamed = if job.is_show {
        db::set_show_title(&eng.pool, &job.id, title)
    } else {
        db::set_item_title(&eng.pool, &job.id, title)
    };
    if let Err(e) = renamed {
        warn!(id = %job.id, error = %e, "failed to rename catalog title after a pinned match");
    }
}
