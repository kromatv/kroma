//! Overlaying a locale onto a show, its seasons and its episodes.

use std::collections::HashMap;

use super::layer::Ask;
use super::overlay_season_cast;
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
    let ep_ids: Vec<&str> = detail
        .seasons
        .iter()
        .flat_map(|s| s.episodes.iter())
        .map(|e| e.id.as_str())
        .collect();
    let episodes = ask.episodes(&ep_ids)?;
    let languages = ask.languages_of_show(&detail.show.id)?;
    for season in &mut detail.seasons {
        for ep in &mut season.episodes {
            episodes.on_episode(ep);
        }
        overlay_season_cast(&conn, &detail.show.id, season, &languages)?;
        overlay_listed(&conn, &detail.show.id, season, &languages)?;
    }
    season_faces(&conn, detail, &languages)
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

// A listed episode is keyed `"{show_id}:{season}:{episode}"`: it has no row of
// its own to hang a translation on.
fn overlay_listed(
    conn: &Connection,
    show_id: &str,
    season: &mut Season,
    languages: &[&str],
) -> Result<()> {
    if season.missing.is_empty() {
        return Ok(());
    }
    let ids: Vec<String> = season
        .missing
        .iter()
        .map(|e| format!("{show_id}:{}:{}", season.number, e.episode))
        .collect();
    let refs: Vec<&str> = ids.iter().map(String::as_str).collect();
    let guide = Subjects {
        kind: "episode_guide",
        ids: &refs,
    };
    let tr = resolve_in(conn, guide, languages)?;
    for (ep, id) in season.missing.iter_mut().zip(&ids) {
        if let Some(t) = tr.get(id) {
            wear(&mut ep.title, &t.title);
            wear(&mut ep.overview, &t.overview);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;
