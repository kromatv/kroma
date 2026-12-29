//! The pictures a title shows, whichever source each comes from (MEDIA-33).

use anyhow::Result;
use serde::Serialize;

use crate::db::art_beside::{banner_of, poster_of, season_of, SEASON};
use crate::db::metadata_core::{ITEM, SHOW};
use crate::db::{self, localize, Pool};
use crate::model::{Kind, MediaItem, Metadata};

/// The URL of each picture a title shows, None where it shows none.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Shown {
    pub poster: Option<String>,
    pub backdrop: Option<String>,
    pub logo: Option<String>,
    pub banner: Option<String>,
    pub still: Option<String>,
}

/// The pictures the `kind` title `id` shows to a reader of `locale`: a poster
/// and a banner for a season, a still alone for an episode, and none for a title
/// that does not exist.
pub fn shown(pool: &Pool, title: (&str, &str), locale: &str) -> Result<Shown> {
    let (kind, id) = title;
    match kind {
        SHOW => of_show(pool, id, locale),
        SEASON => of_season(pool, id, locale),
        _ => of_item(pool, id, locale),
    }
}

fn of_show(pool: &Pool, id: &str, locale: &str) -> Result<Shown> {
    let mut meta = db::show_metadata(pool, id)?;
    if let Some(meta) = &mut meta {
        localize::overlay_show_metadata(pool, id, meta, locale)?;
    }
    let shown = or_kept(pool, (SHOW, id), of_metadata(meta))?;
    Ok(Shown {
        banner: banner_of(pool, SHOW, id)?,
        ..shown
    })
}

fn of_season(pool: &Pool, id: &str, locale: &str) -> Result<Shown> {
    let Some((show, number)) = season_of(id) else {
        return Ok(Shown::default());
    };
    let Some(mut detail) = db::get_show(pool, show)? else {
        return Ok(Shown::default());
    };
    localize::overlay_show_detail(pool, &mut detail, locale)?;
    let own = detail
        .seasons
        .into_iter()
        .find(|season| season.number == number)
        .unwrap_or_default();
    let poster = match own.poster_url {
        Some(poster) => Some(poster),
        None => of_show(pool, show, locale)?.poster,
    };
    Ok(Shown {
        poster,
        banner: own.banner_url,
        ..Shown::default()
    })
}

fn of_item(pool: &Pool, id: &str, locale: &str) -> Result<Shown> {
    let Some(mut item) = db::get_item(pool, id)? else {
        return Ok(Shown::default());
    };
    localize::overlay_each(pool, std::iter::once(&mut item), locale)?;
    let MediaItem { kind, metadata, .. } = item;
    if kind == Kind::Episode {
        return Ok(Shown {
            still: metadata.and_then(|meta| meta.backdrop_url),
            ..Shown::default()
        });
    }
    or_kept(pool, (ITEM, id), of_metadata(metadata))
}

fn of_metadata(meta: Option<Metadata>) -> Shown {
    meta.map_or_else(Shown::default, |meta| Shown {
        poster: meta.poster_url,
        backdrop: meta.backdrop_url,
        logo: meta.logo_url,
        ..Shown::default()
    })
}

fn or_kept(pool: &Pool, (kind, id): (&str, &str), shown: Shown) -> Result<Shown> {
    let poster = match shown.poster {
        Some(poster) => Some(poster),
        None => poster_of(pool, kind, id)?,
    };
    Ok(Shown { poster, ..shown })
}

#[cfg(test)]
mod tests;
