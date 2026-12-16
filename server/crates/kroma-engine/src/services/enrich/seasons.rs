use std::collections::HashMap;
use std::path::Path;

use tracing::warn;

use kroma_domain::metadata::characters_aligned;

use crate::db::art_beside::{SEASON, season_id};
use crate::db::translations::{self, TransData};
use crate::db::{self, Pool};
use crate::infra::events::Bus;
use crate::infra::image;
use crate::infra::metadata::SeasonData;
use crate::model::{CastMember, ListedEpisode, MediaItem, Metadata, Season};

use super::episodes::{
    art_gone, still_gone, store_episode_guide, store_episode_stills, store_episode_translations,
};
use super::lang::{primary_lang, season_by_locale, stale_langs};

type Stored = HashMap<String, HashMap<String, TransData>>;

const FACES_REV: u32 = translations::REV + 1;
type PerLang = HashMap<String, SeasonData>;

pub(super) struct Known<'a> {
    pub pool: &'a Pool,
    pub data_dir: &'a Path,
    pub show_id: &'a str,
    pub langs: &'a [&'a str],
    pub casts: HashMap<u32, Vec<CastMember>>,
    pub gaps: HashMap<u32, Vec<ListedEpisode>>,
}

pub(super) struct Source<'a> {
    pub api_key: &'a str,
    pub language: &'a str,
    pub tv_id: u64,
    pub bus: &'a Bus,
}

pub(super) struct Needs<'s, 'a> {
    pub season: &'s Season,
    pub missing: Vec<&'s MediaItem>,
    pub cast: bool,
    pub primary: bool,
    pub asked: Vec<&'a str>,
}

impl<'a> Known<'a> {
    pub(super) fn refresh(&self, source: &Source<'_>, season: &Season) {
        let needs = self.needs(season);
        if needs.asked.is_empty() {
            return;
        }
        let per_lang = season_by_locale(source.api_key, &needs.asked, source.tv_id, season.number);
        if per_lang.is_empty() {
            return;
        }
        let cast = if needs.primary {
            self.store_primary(source, &needs, &per_lang)
        } else {
            self.stored_cast(season.number)
        };
        self.store_characters(season.number, &cast, &per_lang);
        self.store_guide_text(season.number, &per_lang);
        store_episode_translations(self.pool, &per_lang, &season.episodes);
        self.store_faces(season.number, &per_lang);
    }

    pub(super) fn needs<'s>(&self, season: &'s Season) -> Needs<'s, 'a> {
        let ep_ids: Vec<&str> = season.episodes.iter().map(|e| e.id.as_str()).collect();
        let text = translations::load_all(self.pool, "episode", &ep_ids).unwrap_or_default();
        let missing: Vec<&MediaItem> = season
            .episodes
            .iter()
            .filter(|e| still_gone(self.data_dir, e))
            .collect();
        let cast = self.needs_cast(season.number);
        let primary = cast
            || self.needs_guide(season.number)
            || missing.iter().any(|e| still_wanted(e, &text));
        let asked = if primary {
            self.langs.to_vec()
        } else {
            self.stale_langs(season, &text)
        };
        Needs {
            season,
            missing,
            cast,
            primary,
            asked,
        }
    }

    fn needs_cast(&self, number: u32) -> bool {
        self.casts.get(&number).is_none_or(|cast| {
            art_gone(self.data_dir, cast.iter().map(|m| m.profile_url.as_deref()))
        })
    }

    fn needs_guide(&self, number: u32) -> bool {
        db::episode_guide_stale(self.pool, self.show_id, number).unwrap_or(true)
            || self.gaps.get(&number).is_some_and(|listed| {
                art_gone(self.data_dir, listed.iter().map(|e| e.still_url.as_deref()))
            })
    }

    fn stale_langs(&self, season: &Season, text: &Stored) -> Vec<&'a str> {
        let id = season_id(self.show_id, season.number);
        let ep_ids: Vec<&str> = season.episodes.iter().map(|e| e.id.as_str()).collect();
        let faces = translations::load_all(self.pool, SEASON, &[id.as_str()]).unwrap_or_default();
        let faces = written_with_names(faces);
        let cast = stale_langs(self.pool, "season_cast", &id, self.langs);
        let stale = |lang: &&str| {
            cast.iter().any(|c| c == lang)
                || lacks(text, &ep_ids, lang)
                || lacks(&faces, &[id.as_str()], lang)
        };
        self.langs.iter().copied().filter(stale).collect()
    }

    fn store_primary(
        &self,
        source: &Source<'_>,
        needs: &Needs,
        per_lang: &PerLang,
    ) -> Vec<CastMember> {
        let number = needs.season.number;
        let data = &per_lang[&primary_lang(per_lang, source.language)];
        store_episode_stills(self.pool, self.data_dir, source.bus, &needs.missing, data);
        store_episode_guide(self.pool, self.data_dir, self.show_id, number, data);
        if needs.cast {
            self.store_cast(number, data);
            return data.cast.clone();
        }
        self.stored_cast(number)
    }

    fn store_cast(&self, number: u32, data: &SeasonData) {
        let carrier = image::localize(
            self.data_dir,
            Metadata {
                cast: data.cast.clone(),
                ..Metadata::blank()
            },
        );
        if let Err(e) = db::set_season_cast(self.pool, self.show_id, number, &carrier.cast) {
            warn!(show = %self.show_id, season = number, error = %e, "failed to store season cast");
        }
    }

    fn stored_cast(&self, number: u32) -> Vec<CastMember> {
        self.casts.get(&number).cloned().unwrap_or_default()
    }

    fn store_characters(&self, number: u32, cast: &[CastMember], per_lang: &PerLang) {
        let id = season_id(self.show_id, number);
        for (lang, data) in per_lang {
            let td = TransData {
                characters: characters_aligned(cast, &data.cast),
                rev: translations::REV,
                ..Default::default()
            };
            let _ = translations::put(self.pool, "season_cast", &id, lang, translations::TMDB, &td);
        }
    }

    fn store_guide_text(&self, number: u32, per_lang: &PerLang) {
        for (lang, data) in per_lang {
            for listed in &data.episodes {
                let td = TransData {
                    title: listed.name.clone(),
                    overview: listed.overview.clone(),
                    rev: translations::REV,
                    ..Default::default()
                };
                let id = format!("{}:{number}:{}", self.show_id, listed.episode);
                let _ = translations::put(
                    self.pool,
                    "episode_guide",
                    &id,
                    lang,
                    translations::TMDB,
                    &td,
                );
            }
        }
    }

    pub(super) fn store_faces(&self, number: u32, per_lang: &PerLang) {
        let id = season_id(self.show_id, number);
        for (lang, data) in per_lang {
            let poster_url = data
                .poster_url
                .as_deref()
                .and_then(|url| image::cache_remote(self.data_dir, url));
            let td = TransData {
                title: data.name.clone(),
                overview: data.overview.clone(),
                poster_url,
                rev: FACES_REV,
                ..Default::default()
            };
            let _ = translations::put(self.pool, SEASON, &id, lang, translations::TMDB, &td);
        }
    }
}

fn still_wanted(episode: &MediaItem, text: &Stored) -> bool {
    let cached = episode
        .metadata
        .as_ref()
        .is_some_and(|m| m.backdrop_url.is_some());
    let asked = text
        .get(&episode.id)
        .is_some_and(|by_lang| by_lang.values().any(|d| d.rev >= translations::REV));
    cached || !asked
}

fn written_with_names(mut stored: Stored) -> Stored {
    for by_lang in stored.values_mut() {
        by_lang.retain(|_, data| data.rev >= FACES_REV);
    }
    stored
}

fn lacks(stored: &Stored, ids: &[&str], lang: &str) -> bool {
    ids.iter().any(|id| {
        stored
            .get(*id)
            .and_then(|by_lang| by_lang.get(lang))
            .is_none_or(|d| d.rev < translations::REV)
    })
}
