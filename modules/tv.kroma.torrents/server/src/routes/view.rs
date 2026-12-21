//! One ledger row rendered for the admin queue.
//!
//! The names on a row come from three places the row itself does not hold: the
//! request that grabbed it, the indexer that served it, and the engine running
//! it. They are resolved once per page and handed in, because a lookup per row
//! per poll is what made the unpaged list expensive.

use std::collections::HashMap;

use rusqlite::Connection;

use crate::db::DownloadRow;
use crate::downloads::about::{about, About};
use crate::downloads::LiveStat;
use crate::DownloadView;

pub struct RowContext<'a> {
    pub indexers: &'a HashMap<String, String>,
    pub clients: &'a HashMap<String, String>,
    pub live: &'a HashMap<String, LiveStat>,
}

pub fn to_view(conn: &Connection, ctx: &RowContext, row: DownloadRow) -> DownloadView {
    let About {
        title,
        poster_url,
        local_id,
    } = about(conn, &row);
    let indexer_name = row
        .indexer_id
        .as_deref()
        .and_then(|id| ctx.indexers.get(id).cloned());
    let live = ctx.live.get(&row.id).copied().unwrap_or_default();
    DownloadView {
        id: row.id,
        client_name: ctx
            .clients
            .get(&row.client_id)
            .cloned()
            .unwrap_or_else(|| row.client_id.clone()),
        client_id: row.client_id,
        request_id: row.request_id,
        kind: row.kind,
        title,
        release_title: row.release_title,
        season: row.season,
        episodes: row.episodes,
        status: row.status,
        progress: row.progress,
        down_bps: live.down_bps,
        up_bps: live.up_bps,
        peers: live.peers,
        peers_seen: live.peers_seen,
        size_bytes: row.size_bytes,
        score: row.score,
        error: row.error,
        grabbed_at: row.grabbed_at,
        completed_at: row.completed_at,
        imported_at: row.imported_at,
        indexer_name,
        details_url: row.details_url,
        info_hash: row.info_hash,
        poster_url,
        local_id,
        year: row.year,
        tmdb_id: row.tmdb_id,
        match_source: row.match_source,
        lifetime_downloaded_bytes: row.lifetime_downloaded_bytes,
        lifetime_uploaded_bytes: row.lifetime_uploaded_bytes,
        protocol: row.protocol,
    }
}
