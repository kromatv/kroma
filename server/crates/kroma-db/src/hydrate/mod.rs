//! Hydrating items: their files, markers and audio analysis.

mod editions;
mod representative;

use std::collections::HashMap;

use rusqlite::{params, Connection};

use kroma_domain::{MediaFile, MediaItem};

use self::representative::apply_files;
use crate::{
    audio_analysis, markers, row_to_file, row_to_item, Statements, FILE_COLS, ITEM_COLS,
};

// Only so the rows arrive in a fixed order: the rank a client sees is MEDIA-8's,
// applied in Rust, because bitrate is a division SQL does not hold a column for.
const FILE_ORDER: &str = "ORDER BY id";

fn files_for_item(conn: &Connection, item_id: &str) -> rusqlite::Result<Vec<MediaFile>> {
    conn.query_map(
        &format!("SELECT {FILE_COLS} FROM files WHERE item_id = ?1 {FILE_ORDER}"),
        params![item_id],
        row_to_file,
    )
}

/// Attach `files[]` to an item and mirror its representative file into the
/// top-level fields (video/audio/duration/container/subtitles/abs_path) for
/// backward compatibility. The representative is the highest-resolution probed
/// file; if none is probed yet, the first file (streams stay null).
pub(crate) fn attach_files(conn: &Connection, item: &mut MediaItem) -> rusqlite::Result<()> {
    let files = files_for_item(conn, &item.id)?;
    apply_files(item, files);
    item.markers = markers::markers_for_item(conn, &item.id)?;
    if let Some(fid) = item.default_file_id.clone() {
        item.audio_analysis = audio_analysis::audio_analysis_for_file(conn, &fid)?;
    }
    Ok(())
}

/// [`attach_files`] over a whole slice in a fixed number of queries: one files
/// query + one markers query per id-chunk, instead of 1-2 queries *per item*.
/// Every multi-item read path (listings, home rows, continue watching, search
/// and recommendation hydration) goes through this; on an HDD-backed NAS the
/// per-query overhead of the N+1 pattern dominated those endpoints.
pub(crate) fn attach_files_batch(
    conn: &Connection,
    items: &mut [MediaItem],
) -> rusqlite::Result<()> {
    if items.is_empty() {
        return Ok(());
    }
    attach_files_only(conn, items)?;
    attach_markers_and_loudness(conn, items)
}

/// [`attach_files_batch`] without the markers and the loudness: each item's
/// files, and its representative mirrored into the top-level fields.
pub(crate) fn attach_files_only(
    conn: &Connection,
    items: &mut [MediaItem],
) -> rusqlite::Result<()> {
    let ids: Vec<&str> = items.iter().map(|i| i.id.as_str()).collect();
    let mut files_by_item = files_by_item(conn, &ids)?;
    for item in items.iter_mut() {
        apply_files(item, files_by_item.remove(&item.id).unwrap_or_default());
    }
    Ok(())
}

fn files_by_item(
    conn: &Connection,
    ids: &[&str],
) -> rusqlite::Result<HashMap<String, Vec<MediaFile>>> {
    // Appending item_id after FILE_COLS keeps row_to_file's indices stable.
    let item_id_index = FILE_COLS.split(',').count();
    let rows: Vec<(String, MediaFile)> = conn.query_in(
        ids,
        |ph| format!("SELECT {FILE_COLS},item_id FROM files WHERE item_id IN ({ph}) {FILE_ORDER}"),
        |r| Ok((r.get(item_id_index)?, row_to_file(r)?)),
    )?;
    let mut files_by_item: HashMap<String, Vec<MediaFile>> = HashMap::new();
    for (item_id, file) in rows {
        files_by_item.entry(item_id).or_default().push(file);
    }
    Ok(files_by_item)
}

fn attach_markers_and_loudness(conn: &Connection, items: &mut [MediaItem]) -> rusqlite::Result<()> {
    let ids: Vec<&str> = items.iter().map(|i| i.id.as_str()).collect();
    let mut markers_by_item = markers::markers_for_items(conn, &ids)?;
    for item in items.iter_mut() {
        item.markers = markers_by_item.remove(&item.id).unwrap_or_default();
    }

    // Loudness analysis of each item's representative file, batched like files.
    let rep_ids: Vec<&str> = items
        .iter()
        .filter_map(|i| i.default_file_id.as_deref())
        .collect();
    let mut analysis_by_file = audio_analysis::audio_analysis_for_files(conn, &rep_ids)?;
    for item in items.iter_mut() {
        if let Some(fid) = item.default_file_id.as_deref() {
            item.audio_analysis = analysis_by_file.remove(fid);
        }
    }
    Ok(())
}

/// Hydrate ids into full [`MediaItem`]s (files + markers batched), preserving
/// the input order and silently dropping unknown ids.
pub(crate) fn items_by_ids_ordered(
    conn: &Connection,
    ids: &[&str],
) -> rusqlite::Result<Vec<MediaItem>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let mut by_id: HashMap<String, MediaItem> = conn.query_in(
        ids,
        |ph| format!("SELECT {ITEM_COLS} FROM items WHERE absent_since IS NULL AND id IN ({ph})"),
        |r| row_to_item(r).map(|item| (item.id.clone(), item)),
    )?;
    let mut items: Vec<MediaItem> = ids.iter().filter_map(|id| by_id.remove(*id)).collect();
    attach_files_batch(conn, &mut items)?;
    Ok(items)
}
