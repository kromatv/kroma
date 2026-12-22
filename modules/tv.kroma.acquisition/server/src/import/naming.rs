//! What a release is imported UNDER: the title, year and TMDB id it was grabbed
//! for, and the naming context the templates render a path from.

use std::path::Path;

use anyhow::{Result, anyhow};

use kroma::db;
use kroma::domain::RequestKind;
use kroma::host::HostStorage;
use kroma_naming as naming;

use super::episodes::EpisodeFile;
use crate::auto::title_kind;
use crate::points::torrents::DownloadRow;

pub(super) struct ImportMeta {
    pub(super) kind: RequestKind,
    pub(super) title: String,
    pub(super) year: Option<u32>,
    pub(super) tmdb_id: Option<u64>,
}

pub(super) fn movie_ctx(meta: &ImportMeta, src: &Path) -> naming::NameContext {
    let parsed = kroma_scene::parse_release_name(stem_of(src));
    let ctx = base_ctx(meta, &parsed);
    naming::NameContext {
        title: meta.title.clone(),
        year: meta.year,
        ..ctx
    }
}

pub(super) fn episode_ctx(meta: &ImportMeta, file: &EpisodeFile) -> naming::NameContext {
    let ctx = base_ctx(meta, &file.parsed);
    naming::NameContext {
        title: meta.title.clone(),
        year: meta.year,
        season: Some(file.season),
        episode: Some(file.episode),
        ..ctx
    }
}

fn base_ctx(meta: &ImportMeta, parsed: &kroma_scene::ParsedRelease) -> naming::NameContext {
    let (resolution, codec, source) = naming::quality_from_parsed(parsed);
    naming::NameContext {
        resolution,
        codec,
        source,
        proper: parsed.proper,
        repack: parsed.repack,
        release_group: parsed.group.clone(),
        dynamic_range: naming::dynamic_range(parsed.hdr, parsed.dolby_vision),
        tmdb_id: meta.tmdb_id,
        ..Default::default()
    }
}

/// What the download was requested as, or else what the ledger recorded of it,
/// or else what its release name says: a bare magnet carries nothing more.
pub(super) fn resolve_meta<S: HostStorage>(state: &S, row: &DownloadRow) -> Result<ImportMeta> {
    if let Some(requested) = requested(state, row)? {
        return Ok(requested);
    }
    let (title, year) = recorded(row).or_else(|| parsed(row)).ok_or_else(|| {
        anyhow!(
            "could not determine a title to import under (no request, no metadata, unparseable name)"
        )
    })?;
    Ok(ImportMeta {
        kind: title_kind(&row.kind),
        title,
        year,
        tmdb_id: known_tmdb_id(row),
    })
}

fn requested<S: HostStorage>(state: &S, row: &DownloadRow) -> Result<Option<ImportMeta>> {
    let Some(request_id) = row.request_id.as_deref() else {
        return Ok(None);
    };
    let conn = state.db().get()?;
    let request = db::get_request(&conn, request_id)?;
    Ok(request.map(|request| ImportMeta {
        kind: request.kind,
        title: request.title,
        year: request.year,
        tmdb_id: known_tmdb_id(row),
    }))
}

fn recorded(row: &DownloadRow) -> Option<(String, Option<u32>)> {
    let title = row
        .title
        .as_ref()
        .filter(|title| !title.trim().is_empty())?;
    Some((title.clone(), row.year))
}

fn parsed(row: &DownloadRow) -> Option<(String, Option<u32>)> {
    let parsed = kroma_scene::parse_release_name(&row.release_title);
    (!parsed.title.trim().is_empty()).then_some((parsed.title, parsed.year))
}

fn known_tmdb_id(row: &DownloadRow) -> Option<u64> {
    (row.tmdb_id != 0).then_some(row.tmdb_id)
}

pub(super) fn stem_of(path: &Path) -> &str {
    path.file_stem()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests;
