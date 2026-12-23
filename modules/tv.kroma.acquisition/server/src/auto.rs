//! The automatic search: what makes a monitored title download itself. Runs as
//! the `acquisition.search` job (cron + triggers). Missing rows come first,
//! each title judged by its own profile; whatever budget is left goes to
//! titles that could still be upgraded. Every searched row is pushed out by its
//! own backoff, so a freshly-aired episode comes back within minutes while an
//! ancient gap steps aside.

use std::collections::HashSet;

use anyhow::Result;
use kroma::domain::RequestKind;
use kroma::host::HostStorage;

use crate::points::indexer::IndexerRef;
use crate::rules::RuleBook;
use crate::upgrades::{upgrade_pass, Sweep};

mod fill;
mod grab;
mod hunt;

pub(crate) use fill::{search_title, Missing};
pub(crate) use grab::{grab_candidate, Grab};
pub(crate) use hunt::{target_label, Hunt, Ledger};

pub(crate) const MAX_TARGETS: usize = 40;

#[derive(Debug, Default)]
pub struct AutoSummary {
    pub titles: usize,
    pub targets: usize,
    pub grabbed: usize,
    pub upgrades: usize,
    pub errors: Vec<String>,
    pub(crate) searched: HashSet<String>,
}

/// What one pass shares across titles.
pub(crate) struct Pass<'a, S: HostStorage> {
    pub(crate) state: &'a S,
    pub(crate) indexers: &'a [IndexerRef],
    pub(crate) book: &'a RuleBook,
    pub(crate) log: &'a dyn Fn(String),
    pub(crate) cancelled: &'a dyn Fn() -> bool,
    pub(crate) searching: &'a dyn Fn(),
    pub(crate) held: &'a [String],
}

impl<S: HostStorage> Pass<'_, S> {
    /// Whether the pass was cancelled or has spent its target budget.
    pub(crate) fn is_over(&self, summary: &AutoSummary) -> bool {
        (self.cancelled)() || summary.targets >= MAX_TARGETS
    }
}

pub fn auto_search_pass<S: HostStorage>(
    state: &S,
    log: &dyn Fn(String),
    cancelled: &dyn Fn() -> bool,
) -> Result<AutoSummary> {
    let mut summary = AutoSummary::default();
    let Some(indexers) = indexers_to_ask(state, log)? else {
        return Ok(summary);
    };
    let book = crate::rules::load(state)?;
    let held = crate::peers::downloads::held_protocols(state);
    let pass = Pass {
        state,
        indexers: &indexers,
        book: &book,
        log,
        cancelled,
        searching: &|| {},
        held: &held,
    };
    fill::fill_missing(&pass, &mut summary)?;
    if !pass.is_over(&summary) {
        upgrade_pass(&pass, &mut summary, Sweep::scheduled())?;
    }
    log(format!(
        "{} target(s) searched across {} title(s), {} grabbed, {} upgrade(s)",
        summary.targets, summary.titles, summary.grabbed, summary.upgrades
    ));
    Ok(summary)
}

fn indexers_to_ask<S: HostStorage>(
    state: &S,
    log: &dyn Fn(String),
) -> Result<Option<Vec<IndexerRef>>> {
    if !state.setting_bool("acqEnabled", false) {
        log("automatic acquisition is disabled (acqEnabled)".into());
        return Ok(None);
    }
    if !crate::peers::downloads::gate_open(state) {
        log("VPN kill switch is closed; skipping the search pass".into());
        return Ok(None);
    }
    let indexers = crate::peers::indexers::enabled(state)?;
    if indexers.is_empty() {
        log("no enabled indexer; configure one under Indexeurs".into());
        return Ok(None);
    }
    Ok(Some(indexers))
}

pub(crate) fn title_kind(unit_kind: &str) -> RequestKind {
    if unit_kind == "movie" {
        RequestKind::Movie
    } else {
        RequestKind::Show
    }
}

#[cfg(test)]
mod tests;
