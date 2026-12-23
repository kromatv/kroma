//! Searches an admin asked for now. The backoff in MOD-68 and MOD-69 paces a
//! pass nobody is waiting on; someone standing in front of a title is waiting,
//! so these passes read no wait and write none. Each still stops at the same
//! target budget as the scheduled pass.

use std::collections::HashSet;

use anyhow::Result;
use kroma::db::{self, WantedRow};
use kroma::domain::RequestKind;
use kroma::host::HostStorage;
use kroma::primitives::now_ms;
use serde::{Deserialize, Serialize};

use crate::auto::{AutoSummary, Missing, Pass, search_title};
use crate::lease;
use crate::points::indexer::IndexerRef;
use crate::upgrades::{Sweep, upgrade_pass};

mod queue;
mod routes;
mod start;

pub use routes::routes;
pub use start::{
    CUTOFF_JOB, NotStarted, ON_DEMAND_JOB, Started, start_cutoff_search, start_title_search,
};

const MAX_ASKS: usize = 20;

/// One film (`{}`) or one episode (`{"season":1,"episode":3}`) of a title.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Unit {
    #[serde(default)]
    pub season: Option<u32>,
    #[serde(default)]
    pub episode: Option<u32>,
}

/// Searches every title a page queued. The `acquisition.ondemand` job.
pub fn drain_queue<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<AutoSummary> {
    let mut summary = AutoSummary::default();
    let Some(slot) = lease::SEARCH.claim(state.store(), now_ms())? else {
        log("another search is already running".into());
        return Ok(summary);
    };
    for _ in 0..MAX_ASKS {
        let Some(ask) = queue::take(state.store())? else {
            break;
        };
        slot.renew();
        search_title_now(state, &ask, &slot, log, &mut summary)?;
    }
    if summary.titles == 0 {
        log("no title is waiting to be searched".into());
    }
    Ok(summary)
}

/// Searches every monitored title a better copy could still improve. The
/// `acquisition.cutoff` job.
pub fn sweep_cutoff<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<AutoSummary> {
    let mut summary = AutoSummary::default();
    let Some(slot) = lease::SEARCH.claim(state.store(), now_ms())? else {
        log("another search is already running".into());
        return Ok(summary);
    };
    search_cutoff_now(state, &slot, log, &mut summary)?;
    Ok(summary)
}

fn search_title_now<S: HostStorage>(
    state: &S,
    ask: &queue::Ask,
    slot: &lease::Slot,
    log: &dyn Fn(String),
    summary: &mut AutoSummary,
) -> Result<()> {
    let Some(indexers) = sweepable(state, log)? else {
        return Ok(());
    };
    let open = open_rows(state, ask.kind, ask.tmdb_id, &ask.units)?;
    if open.is_empty() {
        log(format!("nothing is missing on title {}", ask.tmdb_id));
        return Ok(());
    }
    let book = crate::rules::load(state)?;
    let held = crate::peers::downloads::held_protocols(state);
    let pass = Pass {
        state,
        indexers: &indexers,
        book: &book,
        log,
        cancelled: &|| false,
        searching: &|| slot.renew(),
        held: &held,
    };
    search_title(&pass, Missing::of((ask.kind, ask.tmdb_id), &open), summary)?;
    log(tally(summary));
    Ok(())
}

fn tally(summary: &AutoSummary) -> String {
    let AutoSummary {
        targets, grabbed, ..
    } = summary;
    format!("{targets} target(s) searched, {grabbed} grabbed")
}

fn search_cutoff_now<S: HostStorage>(
    state: &S,
    slot: &lease::Slot,
    log: &dyn Fn(String),
    summary: &mut AutoSummary,
) -> Result<()> {
    let Some(indexers) = sweepable(state, log)? else {
        return Ok(());
    };
    let book = crate::rules::load(state)?;
    let held = crate::peers::downloads::held_protocols(state);
    let pass = Pass {
        state,
        indexers: &indexers,
        book: &book,
        log,
        cancelled: &|| false,
        searching: &|| slot.renew(),
        held: &held,
    };
    upgrade_pass(&pass, summary, Sweep::now())?;
    log(format!(
        "{} target(s) searched, {} upgrade(s)",
        summary.targets, summary.upgrades
    ));
    Ok(())
}

pub fn missing_units<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    units: &[Unit],
) -> Result<usize> {
    Ok(open_rows(state, kind, tmdb_id, units)?.len())
}

fn sweepable<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<Option<Vec<IndexerRef>>> {
    match crate::peers::indexers::enabled(state) {
        Ok(found) if !found.is_empty() => Ok(Some(found)),
        Ok(_) => {
            log("no enabled indexer; configure one under Indexeurs".into());
            Ok(None)
        }
        Err(e) => {
            log(format!("no indexer answered: {e:#}"));
            Ok(None)
        }
    }
}

fn open_rows<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    units: &[Unit],
) -> Result<HashSet<String>> {
    let conn = state.db().get()?;
    let wanted = db::wanted_for_title(&conn, kind, tmdb_id)?;
    drop(conn);
    Ok(wanted
        .iter()
        .filter(|row| row.status == "wanted" && asked_for(row, units))
        .map(|row| row.id.clone())
        .collect())
}

fn asked_for(row: &WantedRow, units: &[Unit]) -> bool {
    units.is_empty()
        || units
            .iter()
            .any(|unit| unit.season == row.season && unit.episode == row.episode)
}

#[cfg(test)]
mod tests;
