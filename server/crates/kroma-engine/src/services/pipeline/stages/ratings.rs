//! Pipeline stage `ratings`: every country's age rating, the genre ids, the
//! studios, the countries and the language it was made in, the taste facts and
//! the collection's name for a film or a show enriched before they were kept
//! (ACCT-157, ACCT-183, LIB-102), one TMDB request per title.

use anyhow::{Result, ensure};

use crate::db;
use crate::domain::metadata::TasteFacts;
use crate::domain::ratings::reader_rating;
use crate::infra::metadata::{Target, facts_by_id};
use crate::model::{CountryRatings, Kind, Metadata};
use crate::services::jobs::{JobContext, JobKey, Trigger};
use crate::services::settings;
use crate::state::SharedState;

use super::common::stage;

stage! {
    short: "ratings",
    subject_kind: "item",
    concurrency: 2,
    pause_for_playback: false,
    schedule: Some("45 4 * * *"),
    triggers: &[
        Trigger::AfterJob(JobKey("pipeline.metadata")),
        Trigger::AfterJob(JobKey("metadata.enrich")),
    ],
}

fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    let films = db::list_items(&state.db, None)?
        .into_iter()
        .filter(|item| matches!(item.kind, Kind::Movie | Kind::Video))
        .filter_map(|item| unrated(item.id, item.metadata.as_ref()));
    let shows = db::list_shows(&state.db, None)?
        .into_iter()
        .filter_map(|show| unrated(show.id, show.metadata.as_ref()));
    Ok(films.chain(shows).collect())
}

fn unrated(id: String, meta: Option<&Metadata>) -> Option<(String, String)> {
    let meta = meta.filter(|meta| meta.tmdb_id != 0 && lacks_facts(meta))?;
    let suffix = if lacks_collection(meta) {
        ":collection"
    } else {
        ""
    };
    Some((id, format!("tmdb:{}{suffix}", meta.tmdb_id)))
}

fn lacks_facts(meta: &Metadata) -> bool {
    meta.ratings.is_empty()
        || meta.tmdb_genre_ids.is_empty()
        || meta.studios.is_empty()
        || meta.original_language.is_none()
        || meta.taste.is_unasked()
        || lacks_collection(meta)
}

fn lacks_collection(meta: &Metadata) -> bool {
    meta.collection.is_none() && meta.taste.collection.is_some()
}

struct Asked<'a> {
    api_key: &'a str,
    server: String,
    language: String,
}

fn process(ctx: &JobContext, id: &str) -> Result<()> {
    let state = &ctx.state;
    let Some(api_key) = state.config.tmdb_api_key.as_deref() else {
        return Ok(());
    };
    let asked = Asked {
        api_key,
        server: settings::metadata_country(&state.settings, &state.config),
        language: settings::metadata_language(&state.settings, &state.config),
    };
    if let Some(item) = db::get_item(&state.db, id)? {
        return asked.rate(Target::Movie, item.metadata, |meta| {
            db::set_item_metadata(&state.db, id, meta)
        });
    }
    asked.rate(Target::Tv, db::show_metadata(&state.db, id)?, |meta| {
        db::set_show_metadata(&state.db, id, meta)
    })
}

impl Asked<'_> {
    fn rate(
        &self,
        target: Target,
        stored: Option<Metadata>,
        save: impl FnOnce(&Metadata) -> Result<()>,
    ) -> Result<()> {
        let Some(mut meta) = stored.filter(|meta| meta.tmdb_id != 0) else {
            return Ok(());
        };
        let facts = facts_by_id(self.api_key, target, (meta.tmdb_id, &self.language))
            .ok_or_else(|| anyhow::anyhow!("TMDB did not answer for {}", meta.tmdb_id))?;
        let listed = facts.taste.collection.is_some();
        let rated = self.fill_ratings(&mut meta, facts.ratings);
        let sorted = fill_genres(&mut meta, (facts.genres, facts.genre_ids));
        let tasted = fill_taste(&mut meta, facts.taste);
        let made = fill_studios(&mut meta, facts.studios)
            | fill_origin(&mut meta, (facts.countries, facts.original_language));
        let collected = meta.collection.is_none() && facts.collection.is_some();
        meta.collection = meta.collection.or(facts.collection);
        if rated || sorted || tasted || made || collected {
            save(&meta)?;
        }
        ensure!(
            meta.collection.is_some() || !listed,
            "TMDB did not name the collection for {}",
            meta.tmdb_id
        );
        Ok(())
    }

    fn fill_ratings(&self, meta: &mut Metadata, ratings: CountryRatings) -> bool {
        if ratings.is_empty() || !meta.ratings.is_empty() {
            return false;
        }
        meta.age_rating = reader_rating(&ratings, &self.server, &self.server);
        meta.certification = meta.age_rating.as_ref().map(|shown| shown.label.clone());
        meta.ratings = ratings;
        true
    }
}

fn fill_genres(meta: &mut Metadata, (names, ids): (Vec<String>, Vec<u32>)) -> bool {
    if ids.is_empty() || !meta.tmdb_genre_ids.is_empty() {
        return false;
    }
    meta.genres = names;
    meta.tmdb_genre_ids = ids;
    true
}

fn fill_studios(meta: &mut Metadata, studios: Vec<String>) -> bool {
    if studios.is_empty() || !meta.studios.is_empty() {
        return false;
    }
    meta.studios = studios;
    true
}

fn fill_origin(meta: &mut Metadata, (countries, language): (Vec<String>, Option<String>)) -> bool {
    if language.is_none() || meta.original_language.is_some() {
        return false;
    }
    meta.countries = countries;
    meta.original_language = language;
    true
}

fn fill_taste(meta: &mut Metadata, taste: TasteFacts) -> bool {
    if taste.is_unasked() || !meta.taste.is_unasked() {
        return false;
    }
    meta.taste = taste;
    true
}

#[cfg(test)]
mod tests;
