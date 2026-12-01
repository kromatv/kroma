use std::path::Path;

use tracing::warn;

use crate::db::{self, Pool};
use crate::infra::events::{Bus, ServerEvent};
use crate::infra::image;
use crate::infra::metadata;
use crate::model::{ListedEpisode, MediaItem, Metadata};

use super::seasons::{Known, Source};

// The per-episode still travels in `backdrop_url`, where `backdropFor` finds it.
pub(super) fn episode_metadata(art: &metadata::EpisodeArt) -> Metadata {
    Metadata {
        title: art.name.clone(),
        overview: art.overview.clone(),
        release_date: art.air_date.clone(),
        rating: art.rating,
        backdrop_url: art.still_url.clone(),
        ..Metadata::blank()
    }
}

#[allow(clippy::too_many_arguments)]
pub(super) fn enrich_episodes(
    pool: &Pool,
    api_key: &str,
    language: &str,
    langs: &[&str],
    data_dir: &Path,
    bus: &Bus,
    show_id: &str,
    tv_id: u64,
) {
    let Ok(Some(detail)) = db::get_show(pool, show_id) else {
        return;
    };
    let known = Known {
        pool,
        data_dir,
        show_id,
        langs,
        casts: db::season_casts(pool, show_id).unwrap_or_default(),
        gaps: db::season_gaps(pool, show_id).unwrap_or_default(),
    };
    let source = Source {
        api_key,
        language,
        tv_id,
        bus,
    };
    for season in &detail.seasons {
        known.refresh(&source, season);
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
pub(super) fn store_episode_guide(
    pool: &Pool,
    data_dir: &Path,
    show_id: &str,
    season: u32,
    data: &metadata::SeasonData,
) {
    let listed: Vec<ListedEpisode> = data
        .episodes
        .iter()
        .map(|a| ListedEpisode {
            episode: a.episode,
            title: a.name.clone(),
            overview: a.overview.clone(),
            air_date: a.air_date.clone(),
            still_url: a
                .still_url
                .as_deref()
                .and_then(|url| image::cache_remote(data_dir, url)),
        })
        .collect();
    if let Err(e) = db::replace_episode_guide(pool, show_id, season, &listed) {
        warn!(show = %show_id, season, error = %e, "failed to store the episode guide");
    }
}

pub(super) fn store_episode_stills(
    pool: &Pool,
    data_dir: &Path,
    bus: &Bus,
    missing: &[&MediaItem],
    data: &metadata::SeasonData,
) {
    if missing.is_empty() || data.episodes.is_empty() {
        return;
    }
    let by_num: std::collections::HashMap<u32, &metadata::EpisodeArt> =
        data.episodes.iter().map(|a| (a.episode, a)).collect();
    for ep in missing {
        let Some(num) = ep.episode else { continue };
        let Some(art) = by_num.get(&num) else {
            continue;
        };
        if art.still_url.is_none() && art.overview.is_none() {
            continue;
        }
        let meta = image::localize(data_dir, episode_metadata(art));
        match db::set_item_metadata(pool, &ep.id, &meta) {
            Ok(()) => bus.publish(ServerEvent::ItemUpdated { id: ep.id.clone() }),
            Err(e) => warn!(id = %ep.id, error = %e, "failed to store episode metadata"),
        }
    }
}

pub(super) fn store_episode_translations(
    pool: &Pool,
    per_lang: &std::collections::HashMap<String, metadata::SeasonData>,
    episodes: &[MediaItem],
) {
    use db::translations::{self, TransData};
    for (lang, sdata) in per_lang {
        let by_num: std::collections::HashMap<u32, &metadata::EpisodeArt> =
            sdata.episodes.iter().map(|a| (a.episode, a)).collect();
        for ep in episodes {
            let art = ep.episode.and_then(|num| by_num.get(&num));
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
