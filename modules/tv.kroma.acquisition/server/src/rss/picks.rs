use std::collections::{HashMap, HashSet};

use anyhow::Result;
use kroma::db;
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma::host::HostStorage;

use crate::auto::{Grab, grab_candidate};
use crate::search::CachedRelease;

type Pick = (CachedRelease, Vec<String>);
type Coverage = (RequestKind, u64, Vec<String>);
pub(super) type Picks = HashMap<Coverage, Pick>;

pub(super) fn keep_best(
    picks: &mut Picks,
    title: &MonitoredTitle,
    pick: CachedRelease,
    rows: Vec<String>,
) {
    let mut unit = rows.clone();
    unit.sort();
    let key = (title.kind, title.tmdb_id, unit);
    let better = picks
        .get(&key)
        .is_none_or(|(held, _)| match (&pick.judged, &held.judged) {
            (Some(new), Some(old)) => kroma_scene::rank(new, old).is_gt(),
            _ => false,
        });
    if better {
        picks.insert(key, (pick, rows));
    }
}

fn widest_first(picks: Picks) -> Vec<(Coverage, Pick)> {
    let mut ordered: Vec<_> = picks.into_iter().collect();
    ordered.sort_by(|((_, _, a), _), ((_, _, b), _)| b.len().cmp(&a.len()).then_with(|| a.cmp(b)));
    ordered
}

pub(super) fn grab_picks<S: HostStorage>(
    state: &S,
    titles: &[MonitoredTitle],
    picks: Picks,
    log: &dyn Fn(String),
) -> Result<usize> {
    let mut covered = HashSet::new();
    let mut grabbed = 0;
    for ((kind, tmdb_id, _), (candidate, rows)) in widest_first(picks) {
        if rows.iter().any(|id| covered.contains(id)) {
            continue;
        }
        let conn = state.db().get()?;
        let request_id = db::find_open_request(&conn, kind, tmdb_id)?.map(|r| r.id);
        drop(conn);
        let title = titles
            .iter()
            .find(|t| (t.kind, t.tmdb_id) == (kind, tmdb_id));
        log(format!("rss: grabbing \"{}\"", candidate.view.title));
        let grab = Grab {
            title: title.map(|t| (t.title.clone(), t.year)),
            request_id,
            rows,
        };
        match grab_candidate(state, &candidate, &grab) {
            Ok(()) => {
                covered.extend(grab.rows);
                grabbed += 1;
            }
            Err(e) => log(format!("rss: grab failed: {e:#}")),
        }
    }
    Ok(grabbed)
}
