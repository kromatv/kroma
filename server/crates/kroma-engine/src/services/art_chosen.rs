//! The poster, the backdrop and the logo an admin chooses for a title
//! (MEDIA-50, MEDIA-54), uploaded, linked to (MEDIA-57) or picked among the
//! ones TMDB has (MEDIA-61). They come before the pictures kept beside its files
//! and before fetched art, and a refresh of its metadata leaves them where they
//! are (LIB-44).

use anyhow::Result;

use crate::db;
use crate::db::art_chosen::Slot;
use crate::infra::image::{PUBLIC_PREFIX, fetch_link, store_upload};
use crate::services::art_beside::max_width;
use crate::services::art_offers::kept_rendition;
use crate::services::remote_art::PROVIDER;
use crate::services::titles::{announce, exists};
use crate::state::SharedState;

const CHOSEN_PREFIX: &str = "chosen-";

/// What choosing a picture for a title did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Choice {
    /// The title shows the picture now, served under this URL.
    Shown(String),
    /// The bytes are not a picture KROMA can read.
    Unreadable,
    /// The link serves nothing KROMA may fetch.
    Unreachable,
    /// No title has that id.
    NoSuchTitle,
}

/// Show the picture in `bytes` in `slot`, in place of any chosen before.
pub fn choose(state: &SharedState, slot: Slot<'_>, bytes: &[u8]) -> Result<Choice> {
    if !exists(&state.db, slot.kind, slot.id)? {
        return Ok(Choice::NoSuchTitle);
    }
    keep(state, slot, &Named::plain(bytes))
}

/// Show the picture at `link`, an `http` or `https` URL on the public internet,
/// in `slot`, in place of any chosen before. It is fetched once and kept as an
/// upload is.
pub fn choose_link(state: &SharedState, slot: Slot<'_>, link: &str) -> Result<Choice> {
    if !exists(&state.db, slot.kind, slot.id)? {
        return Ok(Choice::NoSuchTitle);
    }
    match fetch_link(link) {
        Some(bytes) => keep(state, slot, &Named::plain(&bytes)),
        None => Ok(Choice::Unreachable),
    }
}

/// Show TMDB's picture named `file` in `slot`, in place of any chosen before.
/// It is fetched once and kept as an upload is.
pub fn choose_offered(state: &SharedState, slot: Slot<'_>, file: &str) -> Result<Choice> {
    offered_by(state, PROVIDER, (slot, file))
}

fn offered_by(state: &SharedState, provider: &str, asked: (Slot<'_>, &str)) -> Result<Choice> {
    let (slot, file) = asked;
    if !exists(&state.db, slot.kind, slot.id)? {
        return Ok(Choice::NoSuchTitle);
    }
    let bytes = kept_rendition(slot.role, file)
        .and_then(|art| fetch_link(&format!("{provider}{}/{}", art.size, art.file)));
    match bytes {
        Some(bytes) => {
            let prefix = offered_prefix(file);
            keep(
                state,
                slot,
                &Named {
                    bytes: &bytes,
                    prefix,
                },
            )
        }
        None => Ok(Choice::Unreachable),
    }
}

fn offered_prefix(file: &str) -> String {
    let stem = file.split_once('.').map_or(file, |(stem, _)| stem);
    format!("{CHOSEN_PREFIX}{stem}-")
}

/// Whether `shown`, the URL of a chosen picture, is TMDB's picture named `file`.
pub(super) fn is_offered(shown: &str, file: &str) -> bool {
    shown
        .strip_prefix(PUBLIC_PREFIX)
        .is_some_and(|name| name.starts_with(&offered_prefix(file)))
}

struct Named<'a> {
    bytes: &'a [u8],
    prefix: String,
}

impl<'a> Named<'a> {
    fn plain(bytes: &'a [u8]) -> Self {
        Self {
            bytes,
            prefix: CHOSEN_PREFIX.to_owned(),
        }
    }
}

fn keep(state: &SharedState, slot: Slot<'_>, picture: &Named<'_>) -> Result<Choice> {
    let width = Some(max_width(slot.role));
    let Named { bytes, prefix } = picture;
    let Some(url) = store_upload(&state.config.data_dir, bytes, width, prefix) else {
        return Ok(Choice::Unreadable);
    };
    db::art_chosen::choose(&state.db, slot, &url)?;
    announce(state, slot.kind, slot.id);
    Ok(Choice::Shown(url))
}

/// Hand `slot` back to the picture beside the title's files, or to fetched
/// art. False when no title has that id.
pub fn reset(state: &SharedState, slot: Slot<'_>) -> Result<bool> {
    if !exists(&state.db, slot.kind, slot.id)? {
        return Ok(false);
    }
    db::art_chosen::clear(&state.db, slot)?;
    announce(state, slot.kind, slot.id);
    Ok(true)
}

#[cfg(test)]
mod tests;
