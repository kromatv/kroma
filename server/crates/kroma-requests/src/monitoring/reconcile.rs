use std::collections::HashSet;

use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db::{self, PooledConn, WantedRow};
use crate::model::RequestKind;

// A file imported a moment ago may not be matched to its title yet: the scan
// and the metadata stage run after the import. A row only goes back to
// missing once it has stayed unmatched this long.
const REVERT_GRACE_MS: i64 = 12 * 60 * 60 * 1000;

// More rows vanishing in one pass than this is a source going offline, not an
// admin deleting files, and re-downloading a library is the one thing worse.
const REVERT_FLOOR: usize = 20;

/// What a reconcile pass changed.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct ReconcileSummary {
    pub titles: usize,
    pub available: usize,
    pub missing_again: usize,
    pub held_back: usize,
}

#[derive(Debug, Default)]
struct Plan {
    available: Vec<String>,
    present: Vec<String>,
    missing: Vec<String>,
    held: usize,
}

impl Plan {
    fn title<S: HostStorage>(&mut self, state: &S, kind: RequestKind, tmdb_id: u64) -> Result<()> {
        let conn = state.db().get()?;
        let rows = db::wanted_for_title(&conn, kind, tmdb_id)?;
        let disk = on_disk(&conn, kind, tmdb_id)?;
        drop(conn);
        for row in rows {
            self.row(row, &disk);
        }
        Ok(())
    }

    fn row(&mut self, row: WantedRow, disk: &OnDisk) {
        let unit = (row.season.unwrap_or(0), row.episode.unwrap_or(0));
        match (disk.units.contains(&unit), row.status == "available") {
            (true, false) => self.available.push(row.id),
            (true, true) => {
                self.held += 1;
                self.present.push(row.id);
            }
            (false, true) if disk.known => self.missing.push(row.id),
            (false, true) => self.held += 1,
            (false, false) => {}
        }
    }
}

// What the library holds of a title. A show the catalog no longer knows at all
// is a source gone dark as often as a show deleted, so it is not `known` and
// none of its episodes count as missing.
#[derive(Default)]
pub(super) struct OnDisk {
    pub(super) units: HashSet<(u32, u32)>,
    known: bool,
}

pub(super) fn on_disk(conn: &PooledConn, kind: RequestKind, tmdb_id: u64) -> Result<OnDisk> {
    let units = match kind {
        RequestKind::Movie => movie_present(conn, tmdb_id)?
            .then_some((0, 0))
            .into_iter()
            .collect(),
        RequestKind::Show => match db::show_by_tmdb(conn, tmdb_id)? {
            Some(show_id) => db::episodes_present(conn, &show_id)?.into_iter().collect(),
            None => return Ok(OnDisk::default()),
        },
    };
    Ok(OnDisk { units, known: true })
}

fn movie_present(conn: &PooledConn, tmdb_id: u64) -> Result<bool> {
    Ok(db::movie_item_by_tmdb(conn, tmdb_id)?.is_some()
        || db::acquired_file_present(conn, tmdb_id)?)
}

/// Brings every monitored row in line with the library: a unit that is on disk
/// is available, and one whose file is gone is missing again so it gets
/// searched. When more files vanish at once than a person deletes, nothing is
/// put back to missing and the pass says how many it held back.
pub fn reconcile_pass<S: HostStorage>(state: &S) -> Result<ReconcileSummary> {
    let conn = state.db().get()?;
    let titles = db::list_monitored(&conn)?;
    drop(conn);
    let mut plan = Plan::default();
    for title in &titles {
        plan.title(state, title.kind, title.tmdb_id)?;
    }
    let mut summary = ReconcileSummary {
        titles: titles.len(),
        ..ReconcileSummary::default()
    };
    apply(state, &mut plan, &mut summary)?;
    Ok(summary)
}

/// [`reconcile_pass`] for one title, after it was monitored or changed.
pub(crate) fn reconcile_title<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<()> {
    let mut plan = Plan::default();
    plan.title(state, kind, tmdb_id)?;
    apply(state, &mut plan, &mut ReconcileSummary::default())
}

fn hold_back_a_mass_vanish(plan: &mut Plan, summary: &mut ReconcileSummary) {
    if plan.missing.len() <= REVERT_FLOOR.max(plan.held / 10) {
        return;
    }
    tracing::warn!(
        target: "monitoring",
        vanished = plan.missing.len(),
        "more monitored files vanished at once than an admin deletes; leaving them available"
    );
    summary.held_back = plan.missing.len();
    plan.missing.clear();
}

fn apply<S: HostStorage>(state: &S, plan: &mut Plan, summary: &mut ReconcileSummary) -> Result<()> {
    hold_back_a_mass_vanish(plan, summary);
    let now = now_ms();
    db::set_wanted_status(state.db(), &plan.available, "available", now)?;
    db::clear_wanted_vanished(state.db(), &plan.present)?;
    db::mark_wanted_vanished(state.db(), &plan.missing, now)?;
    let conn = state.db().get()?;
    let settled = db::wanted_vanished_before(&conn, &plan.missing, now - REVERT_GRACE_MS)?;
    drop(conn);
    db::set_wanted_status(state.db(), &settled, "wanted", now)?;
    db::reset_wanted_search(state.db(), &settled, now)?;
    summary.available += plan.available.len();
    summary.missing_again += settled.len();
    Ok(())
}
