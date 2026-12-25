use std::collections::HashSet;

use anyhow::Result;
use kroma::db;
use kroma::domain::RequestKind;
use kroma::host::HostStorage;
use kroma_module_sdk::requests::monitoring::preview_rows;

use super::standing::TitleKey;
use super::SearchTarget;

/// Whether everything a grab of `target` brings is monitored. A season pack
/// brings its whole season, so a search nobody aimed by hand takes one only
/// when no episode of that season is switched off.
pub(crate) fn brings_only_monitored<S: HostStorage>(
    state: &S,
    title: TitleKey,
    target: &SearchTarget,
) -> Result<bool> {
    let Some(season) = target.season.filter(|_| target.kind == "season") else {
        return Ok(true);
    };
    let monitored = monitored_episodes(state, title, season)?;
    let as_long_as = |last: u32| monitored.len() as u32 >= last;
    if last_known(state, title, season)?.is_some_and(as_long_as) {
        return Ok(true);
    }
    Ok(lists_only(state, (title.1, season), &monitored))
}

fn monitored_episodes<S: HostStorage>(
    state: &S,
    (kind, tmdb_id): TitleKey,
    season: u32,
) -> Result<HashSet<u32>> {
    let conn = state.db().get()?;
    let rows = db::wanted_for_title(&conn, kind, tmdb_id)?;
    let of_season = rows.iter().filter(|row| row.season == Some(season));
    Ok(of_season.filter_map(|row| row.episode).collect())
}

fn last_known<S: HostStorage>(
    state: &S,
    (kind, tmdb_id): TitleKey,
    season: u32,
) -> Result<Option<u32>> {
    let conn = state.db().get()?;
    let title = db::get_monitored(&conn, kind, tmdb_id)?;
    Ok(title.and_then(|title| title.known_episodes.get(&season).copied()))
}

// The last known number says too little for a season numbered from the one
// before it, or one nobody read yet: TMDB's own list settles it, and a list it
// does not give settles nothing, so the episodes are searched one by one.
fn lists_only<S: HostStorage>(
    state: &S,
    (tmdb_id, season): (u64, u32),
    monitored: &HashSet<u32>,
) -> bool {
    let listed = preview_rows(state, RequestKind::Show, tmdb_id, Some(season)).unwrap_or_default();
    let mut episodes = listed.iter().filter_map(|row| row.episode).peekable();
    episodes.peek().is_some() && episodes.all(|episode| monitored.contains(&episode))
}

#[cfg(test)]
mod tests;
