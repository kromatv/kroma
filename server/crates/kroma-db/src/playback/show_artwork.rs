//! The artwork an episode borrows from its show.

use std::collections::{HashMap, HashSet};

use kroma_domain::{Kind, MediaItem, Metadata};
use rusqlite::Connection;

use crate::rows::parse_metadata;
use crate::Statements;

fn shows_of(items: &[MediaItem]) -> Vec<String> {
    let shows: HashSet<&String> = items
        .iter()
        .filter(|item| item.kind == Kind::Episode)
        .filter_map(|item| item.show_id.as_ref())
        .collect();
    shows.into_iter().cloned().collect()
}

/// Gives each episode of `items` the metadata of its show, since an episode has
/// no poster of its own. It keeps its own still as the backdrop, and all its own
/// metadata when the show has none.
pub(super) fn borrow_show_artwork(
    conn: &Connection,
    items: &mut [MediaItem],
) -> rusqlite::Result<()> {
    let shows: HashMap<String, Option<Metadata>> = conn.query_in(
        &shows_of(items),
        |ph| format!("SELECT id, metadata FROM shows WHERE id IN ({ph})"),
        |r| Ok((r.get(0)?, parse_metadata(r.get(1)?))),
    )?;
    for episode in items.iter_mut().filter(|item| item.kind == Kind::Episode) {
        let show = episode.show_id.as_ref().and_then(|id| shows.get(id));
        let Some(mut metadata) = show.cloned().flatten() else {
            continue;
        };
        let still = episode.metadata.take().and_then(|own| own.backdrop_url);
        metadata.backdrop_url = still.or(metadata.backdrop_url);
        episode.metadata = Some(metadata);
    }
    Ok(())
}
