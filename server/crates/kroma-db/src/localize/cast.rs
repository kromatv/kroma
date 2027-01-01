//! Who may be on screen in a title.

use kroma_domain::{CastMember, MediaItem, Metadata};

use super::apply_characters;
use super::layer::Ask;
use super::shows::texts_of;
use crate::art_beside::season_id;
use crate::{Pool, Result, metadata_core, season_casts};

/// The cast of a film, or of an episode's season and then of its series, each person
/// once, with who they play in `locale`.
pub fn cast_of(pool: &Pool, item: &MediaItem, locale: &str) -> Result<Vec<CastMember>> {
    let Some(show) = item.show_id.as_deref() else {
        return credited(pool, (metadata_core::ITEM, &item.id), locale);
    };
    let mut cast = of_season(pool, (show, item.season.unwrap_or(0)), locale)?;
    for member in credited(pool, (metadata_core::SHOW, show), locale)? {
        if !cast.iter().any(|other| are_one(other, &member)) {
            cast.push(member);
        }
    }
    Ok(cast)
}

fn credited(pool: &Pool, (kind, id): (&str, &str), locale: &str) -> Result<Vec<CastMember>> {
    let core = metadata_core::get_core(pool, kind, id)?.unwrap_or_default();
    let mut meta = Metadata {
        cast: core.cast,
        ..Metadata::default()
    };
    let conn = pool.get()?;
    Ask::new(&conn, locale)?.layer(kind, &[id])?.on_metadata(id, &mut meta);
    Ok(meta.cast)
}

fn of_season(pool: &Pool, (show, season): (&str, u32), locale: &str) -> Result<Vec<CastMember>> {
    let mut cast = season_casts(pool, show)?.remove(&season).unwrap_or_default();
    let conn = pool.get()?;
    let ask = Ask::new(&conn, locale)?;
    let id = season_id(show, season);
    let texts = texts_of(&conn, ("season_cast", std::slice::from_ref(&id)), &ask.languages_of_show(show)?)?;
    if let Some(text) = texts.get(&id) {
        apply_characters(&mut cast, &text.characters);
    }
    Ok(cast)
}

fn are_one(one: &CastMember, other: &CastMember) -> bool {
    match (one.tmdb_id, other.tmdb_id) {
        (Some(one), Some(other)) => one == other,
        _ => one.name == other.name,
    }
}

#[cfg(test)]
mod tests;
