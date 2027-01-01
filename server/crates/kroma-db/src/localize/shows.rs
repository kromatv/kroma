//! Overlaying a locale onto a show, its seasons and its episodes.

use std::collections::HashMap;

use super::apply_characters;
use super::layer::Ask;
use crate::art_beside::{season_id, wear, Art, SEASON};
use crate::translations::{resolve_in, Subjects, TransData};
use crate::{metadata_core, title_edits, Connection, Pool};
use anyhow::Result;

use kroma_domain::title_edit::{season_name, TitleEdit};
use kroma_domain::{Season, Show, ShowDetail};

/// Overlay `locale` onto a batch of shows (their top-level metadata only).
pub fn overlay_shows(pool: &Pool, shows: &mut [Show], locale: &str) -> Result<()> {
    if shows.is_empty() {
        return Ok(());
    }
    let conn = pool.get()?;
    let ids: Vec<&str> = shows.iter().map(|s| s.id.as_str()).collect();
    let layer = Ask::new(&conn, locale)?.layer(metadata_core::SHOW, &ids)?;
    for show in shows.iter_mut() {
        layer.on_show(show);
    }
    Ok(())
}

/// Overlay `locale` onto a full show detail: the show, every episode of every
/// season, and each season's cast character names (`season_cast` translations
/// keyed `"{show_id}:{season}"`).
pub fn overlay_show_detail(pool: &Pool, detail: &mut ShowDetail, locale: &str) -> Result<()> {
    let conn = pool.get()?;
    let ask = Ask::new(&conn, locale)?;
    ask.layer(metadata_core::SHOW, &[detail.show.id.as_str()])?
        .on_show(&mut detail.show);
    overlay_episodes(&ask, detail)?;
    let languages = ask.languages_of_show(&detail.show.id)?;
    overlay_casts(&conn, detail, &languages)?;
    overlay_listed(&conn, detail, &languages)?;
    season_faces(&conn, detail, &languages)
}

fn overlay_episodes(ask: &Ask<'_>, detail: &mut ShowDetail) -> Result<()> {
    let episodes = detail.seasons.iter().flat_map(|s| s.episodes.iter());
    let ids: Vec<&str> = episodes.map(|episode| episode.id.as_str()).collect();
    let layer = ask.episodes(&ids)?;
    let episodes = detail.seasons.iter_mut().flat_map(|s| &mut s.episodes);
    episodes.for_each(|episode| layer.on_episode(episode));
    Ok(())
}

fn season_faces(conn: &Connection, detail: &mut ShowDetail, languages: &[&str]) -> Result<()> {
    let ids: Vec<String> = detail
        .seasons
        .iter()
        .map(|season| season_id(&detail.show.id, season.number))
        .collect();
    let keys: Vec<&str> = ids.iter().map(String::as_str).collect();
    let show = detail.show.id.as_str();
    detail.banner_url = Art::load(conn, metadata_core::SHOW, &[show])?.banner(show);
    let faces = SeasonFaces::load(conn, &keys, languages)?;
    for (season, id) in detail.seasons.iter_mut().zip(&ids) {
        faces.onto(id, season);
        if season.banner_url.is_none() {
            season.banner_url.clone_from(&detail.banner_url);
        }
    }
    Ok(())
}

struct SeasonFaces {
    art: Art,
    fetched: Vec<HashMap<String, TransData>>,
    written: HashMap<String, TitleEdit>,
}

impl SeasonFaces {
    fn load(conn: &Connection, keys: &[&str], languages: &[&str]) -> Result<Self> {
        let seasons = Subjects {
            kind: SEASON,
            ids: keys,
        };
        let from_each = (0..=languages.len()).map(|first| &languages[first..]);
        let fetched = from_each.map(|languages| resolve_in(conn, seasons, languages));
        Ok(Self {
            art: Art::load(conn, SEASON, keys)?,
            fetched: fetched.collect::<Result<_>>()?,
            written: title_edits::shown(conn, SEASON, keys)?,
        })
    }

    fn onto(&self, id: &str, season: &mut Season) {
        let fetched = self.fetched.first().and_then(|read| read.get(id));
        let written = self.written.get(id);
        let poster = fetched.and_then(|t| t.poster_url.clone());
        season.poster_url = self.art.poster(id).or(poster);
        season.banner_url = self.art.banner(id);
        season.name = written
            .and_then(|edit| edit.title.clone())
            .or_else(|| self.first_name(id));
        season.overview = written
            .and_then(|edit| edit.overview.clone())
            .or_else(|| fetched.and_then(|t| t.overview.clone()));
    }

    fn first_name(&self, id: &str) -> Option<String> {
        self.fetched
            .iter()
            .find_map(|read| season_name(read.get(id).and_then(|t| t.title.clone())))
    }
}

// The character names of a season's cast are kept under its [`season_id`].
fn overlay_casts(conn: &Connection, detail: &mut ShowDetail, languages: &[&str]) -> Result<()> {
    let ShowDetail { show, seasons, .. } = detail;
    let credited = seasons.iter().filter(|season| !season.cast.is_empty());
    let ids: Vec<String> = credited
        .map(|season| season_id(&show.id, season.number))
        .collect();
    let texts = texts_of(conn, ("season_cast", &ids), languages)?;
    for season in seasons {
        if let Some(text) = texts.get(&season_id(&show.id, season.number)) {
            apply_characters(&mut season.cast, &text.characters);
        }
    }
    Ok(())
}

// A listed episode is keyed `"{show_id}:{season}:{episode}"`: it has no row of
// its own to hang a translation on.
fn overlay_listed(conn: &Connection, detail: &mut ShowDetail, languages: &[&str]) -> Result<()> {
    let ShowDetail { show, seasons, .. } = detail;
    let listed = |season: u32, episode: u32| format!("{}:{season}:{episode}", show.id);
    let missing = seasons
        .iter()
        .flat_map(|season| season.missing.iter().map(|ep| (season.number, ep.episode)));
    let ids: Vec<String> = missing
        .map(|(season, episode)| listed(season, episode))
        .collect();
    let texts = texts_of(conn, ("episode_guide", &ids), languages)?;
    for season in seasons {
        for ep in &mut season.missing {
            if let Some(text) = texts.get(&listed(season.number, ep.episode)) {
                wear(&mut ep.title, &text.title);
                wear(&mut ep.overview, &text.overview);
            }
        }
    }
    Ok(())
}

pub(super) fn texts_of(
    conn: &Connection,
    (kind, ids): (&str, &[String]),
    languages: &[&str],
) -> Result<HashMap<String, TransData>> {
    let ids: Vec<&str> = ids.iter().map(String::as_str).collect();
    resolve_in(conn, Subjects { kind, ids: &ids }, languages)
}

#[cfg(test)]
mod tests;
