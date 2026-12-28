//! The text of the `.nfo` files a scan found beside each title's files
//! (LIB-84) and in each season's folder (LIB-103), the one a show's file gives
//! its seasons (LIB-126), the TMDB id each names (LIB-85) and its IMDb and
//! TheTVDB ids (LIB-92), read again only once a file changes.

use std::collections::{HashMap, HashSet};
use std::path::Path;

use crate::db::Pool;
use crate::db::art_beside::SEASON;
use crate::db::metadata_core::SHOW;
use crate::db::text_beside::{self, Nfo, Read, Text};
use crate::infra::nfo::{self, Contents};

/// Keep what each of `found` gives its title, reading again only the files modified
/// since an earlier scan read them. The libraries of `kept`, whose folders the
/// scan could not all read, keep what they held as well. Returns how many
/// texts were written.
pub fn keep(pool: &Pool, found: &[Nfo], kept: &HashSet<String>) -> anyhow::Result<usize> {
    let before = text_beside::read_before(pool)?;
    let texts: Vec<Text> = found
        .iter()
        .map(|nfo| {
            let Contents {
                edit,
                seasons,
                tmdb,
                elsewhere,
            } = contents_of(nfo, &before);
            Text {
                nfo: nfo.clone(),
                edit,
                seasons,
                tmdb,
                elsewhere,
            }
        })
        .collect();
    text_beside::replace(pool, &texts, kept)
}

fn contents_of(found: &Nfo, before: &HashMap<String, Read>) -> Contents {
    match before.get(&found.path) {
        Some(read) if found.modified.is_some() && read.modified == found.modified => Contents {
            edit: read.edit.clone(),
            seasons: read.seasons.clone(),
            tmdb: read.tmdb,
            elsewhere: read.elsewhere.clone(),
        },
        _ => nfo::read(Path::new(&found.path), root_of(found.subject_kind)),
    }
}

fn root_of(kind: &str) -> &'static [&'static str] {
    match kind {
        SHOW => &[nfo::TVSHOW],
        SEASON => &[nfo::SEASON],
        _ => &[nfo::MOVIE, nfo::EPISODE],
    }
}
