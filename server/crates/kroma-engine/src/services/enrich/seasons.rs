use std::collections::HashMap;

use kroma_domain::metadata::characters_aligned;

use crate::db;
use crate::db::art_beside::{season_id, SEASON};
use crate::db::translations::{self, TransData};
use crate::infra::image;
use crate::infra::metadata::SeasonData;
use crate::infra::or_warn::OrWarn as _;
use crate::model::{CastMember, ListedEpisode, MediaItem, Metadata, Season};

use super::engine::Engine;
use super::episodes::{
    art_gone, still_gone, store_episode_guide, store_episode_stills, store_episode_translations,
    TvShow,
};
use super::lang::{primary_lang, season_by_locale, stale_langs};

type Stored = HashMap<String, HashMap<String, TransData>>;

const FACES_REV: u32 = translations::REV + 1;
type PerLang = HashMap<String, SeasonData>;

pub(super) struct Known<'a> {
    pub eng: &'a Engine,
    pub show: &'a TvShow<'a>,
    pub langs: &'a [&'a str],
    pub casts: HashMap<u32, Vec<CastMember>>,
    pub gaps: HashMap<u32, Vec<ListedEpisode>>,
}

pub(super) struct Needs<'s, 'a> {
    pub season: &'s Season,
    pub missing: Vec<&'s MediaItem>,
    pub cast: bool,
    pub primary: bool,
    pub asked: Vec<&'a str>,
}

impl<'a> Known<'a> {
    pub(super) fn of(eng: &'a Engine, langs: &'a [&'a str], show: &'a TvShow<'a>) -> Self {
        Self {
            eng,
            show,
            langs,
            casts: db::season_casts(&eng.pool, show.id).unwrap_or_default(),
            gaps: db::season_gaps(&eng.pool, show.id).unwrap_or_default(),
        }
    }

    pub(super) fn refresh(&self, season: &Season) {
        let needs = self.needs(season);
        if needs.asked.is_empty() {
            return;
        }
        let (api_key, tmdb_id) = (&self.eng.api_key, self.show.tmdb_id);
        let per_lang = season_by_locale(api_key, &needs.asked, tmdb_id, season.number);
        if per_lang.is_empty() {
            return;
        }
        let cast = if needs.primary {
            self.store_primary(&needs, &per_lang)
        } else {
            self.stored_cast(season.number)
        };
        self.store_characters(season.number, &cast, &per_lang);
        self.store_guide_text(season.number, &per_lang);
        store_episode_translations(&self.eng.pool, &per_lang, &season.episodes);
        self.store_faces(season.number, &per_lang);
    }

    pub(super) fn needs<'s>(&self, season: &'s Season) -> Needs<'s, 'a> {
        let ep_ids: Vec<&str> = season.episodes.iter().map(|e| e.id.as_str()).collect();
        let text = translations::load_all(&self.eng.pool, "episode", &ep_ids).unwrap_or_default();
        let missing: Vec<&MediaItem> = season
            .episodes
            .iter()
            .filter(|e| still_gone(&self.eng.data_dir, e))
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
            art_gone(
                &self.eng.data_dir,
                cast.iter().map(|m| m.profile_url.as_deref()),
            )
        })
    }

    fn needs_guide(&self, number: u32) -> bool {
        db::episode_guide_stale(&self.eng.pool, self.show.id, number).unwrap_or(true)
            || self.gaps.get(&number).is_some_and(|listed| {
                art_gone(
                    &self.eng.data_dir,
                    listed.iter().map(|e| e.still_url.as_deref()),
                )
            })
    }

    fn stale_langs(&self, season: &Season, text: &Stored) -> Vec<&'a str> {
        let id = season_id(self.show.id, season.number);
        let ep_ids: Vec<&str> = season.episodes.iter().map(|e| e.id.as_str()).collect();
        let faces =
            translations::load_all(&self.eng.pool, SEASON, &[id.as_str()]).unwrap_or_default();
        let faces = written_with_names(faces);
        let cast = stale_langs(&self.eng.pool, "season_cast", &id, self.langs);
        let stale = |lang: &&str| {
            cast.iter().any(|c| c == lang)
                || lacks(text, &ep_ids, lang)
                || lacks(&faces, &[id.as_str()], lang)
        };
        self.langs.iter().copied().filter(stale).collect()
    }

    fn store_primary(&self, needs: &Needs, per_lang: &PerLang) -> Vec<CastMember> {
        let number = needs.season.number;
        let data = &per_lang[&primary_lang(per_lang, &self.eng.language)];
        store_episode_stills(self.eng, &needs.missing, data);
        store_episode_guide(self, number, data);
        let stored = needs.cast.then(|| self.store_cast(number, data));
        stored.unwrap_or_else(|| self.stored_cast(number))
    }

    fn store_cast(&self, number: u32, data: &SeasonData) -> Vec<CastMember> {
        let carrier = image::localize(
            &self.eng.data_dir,
            Metadata {
                cast: data.cast.clone(),
                ..Metadata::blank()
            },
        );
        let show = self.show.id;
        db::set_season_cast(&self.eng.pool, show, number, &carrier.cast).or_warn(format_args!(
            "{show}: failed to store the cast of season {number}"
        ));
        data.cast.clone()
    }

    fn stored_cast(&self, number: u32) -> Vec<CastMember> {
        self.casts.get(&number).cloned().unwrap_or_default()
    }

    fn store_characters(&self, number: u32, cast: &[CastMember], per_lang: &PerLang) {
        let id = season_id(self.show.id, number);
        for (lang, data) in per_lang {
            let td = TransData {
                characters: characters_aligned(cast, &data.cast),
                rev: translations::REV,
                ..Default::default()
            };
            let _ = translations::put(
                &self.eng.pool,
                "season_cast",
                &id,
                lang,
                translations::TMDB,
                &td,
            );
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
                let id = format!("{}:{number}:{}", self.show.id, listed.episode);
                let _ = translations::put(
                    &self.eng.pool,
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
        let id = season_id(self.show.id, number);
        for (lang, data) in per_lang {
            let poster_url = data
                .poster_url
                .as_deref()
                .and_then(|url| image::cache_remote(&self.eng.data_dir, url));
            let td = TransData {
                title: data.name.clone(),
                overview: data.overview.clone(),
                poster_url,
                rev: FACES_REV,
                ..Default::default()
            };
            let _ = translations::put(&self.eng.pool, SEASON, &id, lang, translations::TMDB, &td);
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
