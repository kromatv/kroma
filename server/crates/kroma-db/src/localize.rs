//! Locale overlay for served catalog entities.
//!
//! During the transition the `metadata` blob still carries the household
//! (primary) language; these helpers overlay the request locale's translation
//! on top so each user sees the catalog in *their* language. The overlay only
//! touches the localized text (title/tagline/overview/genres/character names)
//! the invariant art/ids/people already on the blob are left untouched. Applied
//! at the API boundary, right before serialization, keyed off `Accept-Language`
//! unless the owner chose the languages the title's library is read in.
//!
//! Resolution falls back requested lang -> `en` (see
//! [`super::translations::resolve_in`]); an entity with no stored translation
//! keeps its blob text, so this is always safe to call.
//!
//! A poster or a backdrop a scan found beside a title's files is put in front
//! of the fetched one last, whatever the language (see [`super::art_beside`]).

use super::translations::{self, Subjects, TransData};
use super::{metadata_core, Connection, Pool, Result};
use crate::art_beside::wear;

use kroma_domain::{CastMember, Metadata, Season, Show};

use layer::Ask;

mod chosen;
mod items;
mod layer;
mod shows;
mod splash;

#[cfg(test)]
mod test_support;

pub use items::*;
pub use shows::*;
pub use splash::*;

/// The tables an overlay reads, whatever it is laid onto: a title's
/// translations, the texts written for it by hand or beside its files, the
/// people those texts name, the pictures kept for it, and the settings, which
/// hold the languages of its library.
pub const LOCALIZED_FROM: &[&str] = &[
    "settings",
    "translations",
    "text_beside",
    "seasons_beside",
    "title_edits",
    "people_found",
    "art_beside",
    "art_chosen",
    "art_embedded",
];

/// Overlay `locale` onto one show's metadata blob, which is where the generated
/// poster and card routes read a show's art from, with the pictures kept beside
/// the show's files in front of the fetched ones.
pub fn overlay_show_metadata(
    pool: &Pool,
    show_id: &str,
    meta: &mut Metadata,
    locale: &str,
) -> Result<()> {
    let conn = pool.get()?;
    Ask::new(&conn, locale)?
        .layer(metadata_core::SHOW, &[show_id])?
        .on_metadata(show_id, meta);
    Ok(())
}

// Overlay one season's cast character names from its `season_cast` translation.
fn overlay_season_cast(
    conn: &Connection,
    show_id: &str,
    season: &mut Season,
    languages: &[&str],
) -> Result<()> {
    if season.cast.is_empty() {
        return Ok(());
    }
    let sc_id = format!("{show_id}:{}", season.number);
    let cast = Subjects {
        kind: "season_cast",
        ids: &[sc_id.as_str()],
    };
    let texts = translations::resolve_in(conn, cast, languages)?;
    if let Some(t) = texts.get(&sc_id) {
        apply_characters(&mut season.cast, &t.characters);
    }
    Ok(())
}

// Overlay the localized text fields onto an item's metadata (no-op when the item
// has no blob metadata yet, i.e. not enriched).
fn apply(meta: Option<&mut Metadata>, tr: &TransData) {
    let Some(meta) = meta else { return };
    wear(&mut meta.title, &tr.title);
    wear(&mut meta.tagline, &tr.tagline);
    wear(&mut meta.overview, &tr.overview);
    if !tr.genres.is_empty() {
        meta.genres = tr.genres.clone();
    }
    wear(&mut meta.poster_url, &tr.poster_url);
    wear(&mut meta.logo_url, &tr.logo_url);
    apply_characters(&mut meta.cast, &tr.characters);
}

// A show's metadata overlay (same fields; shows carry no per-title cast here).
fn apply_show(show: &mut Show, tr: &TransData) {
    apply(show.metadata.as_mut(), tr);
    tr.title.iter().for_each(|title| show.title.clone_from(title));
}

// Overlay localized character names onto a cast list, aligned by index (the
// translation was written in the same TMDB cast order the core was stored in).
fn apply_characters(cast: &mut [CastMember], characters: &[Option<String>]) {
    for (member, ch) in cast.iter_mut().zip(characters.iter()) {
        wear(&mut member.character, ch);
    }
}
