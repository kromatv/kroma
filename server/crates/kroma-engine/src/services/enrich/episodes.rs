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

const SMALL_STILL: u32 = 300;

fn episode_metadata(art: &EpisodeArt) -> Metadata {
    Metadata {
        title: art.name.clone(),
        overview: art.overview.clone(),
        release_date: art.air_date.clone(),
        rating: art.rating,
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
    still_of(ep).is_none_or(|url| image::local_art_missing(data_dir, url) || is_small(data_dir, url))
}

// The per-episode still travels in `backdrop_url`, where `backdropFor` finds it.
fn still_of(ep: &MediaItem) -> Option<&str> {
    ep.metadata.as_ref()?.backdrop_url.as_deref()
}

fn is_small(data_dir: &Path, url: &str) -> bool {
    let name = url.trim_start_matches(image::PUBLIC_PREFIX);
    !image::kept_from_the_media(name) && image::cached_width(data_dir, url) == Some(SMALL_STILL)
}

// The whole roster is stored; what is on disk is filtered out when read, so a
// file that arrives later needs no second fetch to stop being a gap.
pub(super) fn store_episode_guide(known: &Known<'_>, season: u32, data: &SeasonData) {
    let (eng, show) = (known.eng, known.show.id);
    let listed: Vec<ListedEpisode> = data
        .episodes
        .iter()
        .map(|art| ListedEpisode {
            episode: art.episode,
            title: art.name.clone(),
            overview: art.overview.clone(),
            air_date: art.air_date.clone(),
            still_url: art.still_url.as_deref().and_then(|url| image::cache_remote(&eng.data_dir, url)),
        })
        .collect();
    let stored = db::replace_episode_guide(&eng.pool, show, season, &listed);
    stored.or_warn(format_args!(
        "{show}: failed to store the episode guide of season {season}"
    ));
}

pub(super) fn store_episode_stills(eng: &Engine, missing: &[&MediaItem], data: &SeasonData) {
    let by_number = by_number(data);
    for episode in missing {
        let art = episode.episode.and_then(|number| by_number.get(&number));
        let told = art.filter(|art| art.still_url.is_some() || art.overview.is_some());
        let Some(art) = told else { continue };
        store_still(eng, episode, art);
    }
}

fn store_still(eng: &Engine, episode: &MediaItem, art: &EpisodeArt) {
    let id = &episode.id;
    let backdrop_url = still_for(&eng.data_dir, episode, art);
    let meta = Metadata { backdrop_url, ..episode_metadata(art) };
    let stored = db::set_item_metadata(&eng.pool, id, &meta);
    let Some(()) = stored.or_warn(format_args!("{id}: failed to store episode metadata")) else { return };
    eng.bus.publish(ServerEvent::ItemUpdated { id: id.clone() });
}

// TMDB's own address is the last resort: it serves the picture past the cache.
pub(super) fn still_for(data_dir: &Path, episode: &MediaItem, art: &EpisodeArt) -> Option<String> {
    let wide = art.wide_still_url.as_deref();
    let on_disk = || still_of(episode).filter(|url| image::cached_width(data_dir, url).is_some());
    wide.and_then(|url| image::cache_remote(data_dir, url))
        .or_else(|| on_disk().or(wide).map(str::to_string))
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
