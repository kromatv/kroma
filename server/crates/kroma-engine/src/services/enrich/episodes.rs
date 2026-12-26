use std::collections::HashMap;
use std::path::Path;

use crate::db::{self, Pool};
use crate::infra::events::ServerEvent;
use crate::infra::image;
use crate::infra::metadata::{EpisodeArt, SeasonData};
use crate::infra::or_warn::OrWarn as _;
use crate::model::{ListedEpisode, MediaItem, Metadata};

use super::engine::Engine;
use super::seasons::Known;

pub(super) struct TvShow<'a> {
    pub(super) id: &'a str,
    pub(super) tmdb_id: u64,
}

// The per-episode still travels in `backdrop_url`, where `backdropFor` finds it.
fn episode_metadata(art: &EpisodeArt) -> Metadata {
    Metadata {
        title: art.name.clone(),
        overview: art.overview.clone(),
        release_date: art.air_date.clone(),
        rating: art.rating,
        backdrop_url: art.still_url.clone(),
        ..Metadata::blank()
    }
}

pub(super) fn enrich_episodes(eng: &Engine, langs: &[&str], show: &TvShow<'_>) {
    let Ok(Some(detail)) = db::get_show(&eng.pool, show.id) else {
        return;
    };
    let known = Known::of(eng, langs, show);
    for season in &detail.seasons {
        known.refresh(season);
    }
}

pub(super) fn art_gone<'a>(data_dir: &Path, urls: impl Iterator<Item = Option<&'a str>>) -> bool {
    urls.flatten()
        .any(|url| image::local_art_missing(data_dir, url))
}

pub(super) fn still_gone(data_dir: &Path, ep: &MediaItem) -> bool {
    match ep.metadata.as_ref().and_then(|m| m.backdrop_url.as_deref()) {
        None => true,
        Some(url) => image::local_art_missing(data_dir, url),
    }
}

// The whole roster is stored; what is on disk is filtered out when read, so a
// file that arrives later needs no second fetch to stop being a gap.
pub(super) fn store_episode_guide(known: &Known<'_>, season: u32, data: &SeasonData) {
    let (eng, show) = (known.eng, known.show.id);
    let listed: Vec<ListedEpisode> = data
        .episodes
        .iter()
        .map(|art| {
            let url = art.still_url.as_deref();
            let still_url = url.and_then(|url| image::cache_remote(&eng.data_dir, url));
            ListedEpisode {
                episode: art.episode,
                title: art.name.clone(),
                overview: art.overview.clone(),
                air_date: art.air_date.clone(),
                still_url,
            }
        })
        .collect();
    let stored = db::replace_episode_guide(&eng.pool, show, season, &listed);
    stored.or_warn(format_args!(
        "{show}: failed to store the episode guide of season {season}"
    ));
}

pub(super) fn store_episode_stills(eng: &Engine, missing: &[&MediaItem], data: &SeasonData) {
    let by_number = by_number(data);
    let told = missing.iter().filter_map(|episode| {
        let art = by_number.get(&episode.episode?)?;
        (art.still_url.is_some() || art.overview.is_some()).then_some((episode, art))
    });
    for (episode, art) in told {
        store_still(eng, episode, art);
    }
}

fn store_still(eng: &Engine, episode: &MediaItem, art: &EpisodeArt) {
    let id = &episode.id;
    let meta = image::localize(&eng.data_dir, episode_metadata(art));
    let stored = db::set_item_metadata(&eng.pool, id, &meta);
    let stored = stored.map(|()| eng.bus.publish(ServerEvent::ItemUpdated { id: id.clone() }));
    stored.or_warn(format_args!("{id}: failed to store episode metadata"));
}

pub(super) fn store_episode_translations(
    pool: &Pool,
    per_lang: &HashMap<String, SeasonData>,
    episodes: &[MediaItem],
) {
    use db::translations::{self, TransData};
    for (lang, data) in per_lang {
        let by_number = by_number(data);
        for ep in episodes {
            let art = ep.episode.and_then(|number| by_number.get(&number));
            let td = TransData {
                title: art.and_then(|a| a.name.clone()),
                overview: art.and_then(|a| a.overview.clone()),
                rev: translations::REV,
                ..Default::default()
            };
            let _ = translations::put(pool, "episode", &ep.id, lang, translations::TMDB, &td);
        }
    }
}

fn by_number(data: &SeasonData) -> HashMap<u32, &EpisodeArt> {
    data.episodes.iter().map(|art| (art.episode, art)).collect()
}
