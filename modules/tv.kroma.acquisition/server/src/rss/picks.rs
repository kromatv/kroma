use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};

use anyhow::Result;
use kroma::db;
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma::host::HostStorage;

use crate::auto::{Grab, grab_candidate};
use crate::search::CachedRelease;

pub(super) struct Pick {
    pub(super) candidate: CachedRelease,
    pub(super) rows: Vec<String>,
}

type Coverage = (RequestKind, u64, Vec<String>);
pub(super) type Picks<'a> = HashMap<Coverage, (&'a MonitoredTitle, Pick)>;

pub(super) fn keep_best<'a>(picks: &mut Picks<'a>, title: &'a MonitoredTitle, pick: Pick) {
    let mut unit = pick.rows.clone();
    unit.sort();
    let key = (title.kind, title.tmdb_id, unit);
    let better = picks
        .get(&key)
        .is_none_or(|(_, held)| ranked(&pick, held).is_gt());
    if better {
        picks.insert(key, (title, pick));
    }
}

fn ranked(a: &Pick, b: &Pick) -> Ordering {
    a.candidate
        .judged
        .as_ref()
        .zip(b.candidate.judged.as_ref())
        .map_or(Ordering::Equal, |(a, b)| kroma_scene::rank(a, b))
}

fn best_first(picks: Picks<'_>) -> Vec<(&MonitoredTitle, Pick)> {
    let mut ordered: Vec<_> = picks.into_values().collect();
    ordered.sort_by(|(_, a), (_, b)| ranked(b, a).then_with(|| a.rows.cmp(&b.rows)));
    ordered
}

pub(super) fn grab_picks<S: HostStorage>(
    state: &S,
    picks: Picks<'_>,
    log: &dyn Fn(String),
) -> usize {
    let mut covered = HashSet::new();
    let mut grabbed = 0;
    for (title, pick) in best_first(picks) {
        if pick.rows.iter().any(|id| covered.contains(id)) {
            continue;
        }
        log(format!("rss: grabbing \"{}\"", pick.candidate.view.title));
        match grab(state, title, &pick) {
            Ok(()) => {
                covered.extend(pick.rows);
                grabbed += 1;
            }
            Err(e) => log(format!("rss: grab failed: {e:#}")),
        }
    }
    grabbed
}

fn grab<S: HostStorage>(state: &S, title: &MonitoredTitle, pick: &Pick) -> Result<()> {
    let conn = state.db().get()?;
    let request_id = db::find_open_request(&conn, title.kind, title.tmdb_id)?.map(|r| r.id);
    drop(conn);
    let grab = Grab {
        title: Some((title.title.clone(), title.year)),
        request_id,
        rows: pick.rows.clone(),
    };
    grab_candidate(state, &pick.candidate, &grab)
}
