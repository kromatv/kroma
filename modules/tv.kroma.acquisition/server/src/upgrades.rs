//! The upgrade pass: monitored titles whose files their profile would still
//! improve are searched for a better copy, on a backoff of their own that
//! starts at half a day and stretches to a week, so upgrades never starve a
//! missing episode.

use anyhow::Result;
use kroma::db::WantedRow;
use kroma::domain::MonitoredTitle;
use kroma::host::HostStorage;
use kroma::primitives::now_ms;
use kroma_scene::Verdict;

use crate::auto::{target_label, AutoSummary, Hunt, Ledger, Pass, MAX_TARGETS};
use crate::rules::store;
use crate::search::standing::monitored_titles;
use crate::search::whole_season::brings_only_monitored;
use crate::search::{wanted_ids_for, SearchTarget};

mod targets;

use targets::upgrade_targets;

const MAX_TITLES: usize = 5;
const MAX_TITLES_NOW: usize = 25;
const MAX_TARGETS_PER_TITLE: usize = 3;

/// How far one upgrade sweep goes, and whether a title's own wait holds it
/// back. An admin who pressed the button is not waiting on MOD-69's cadence.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Sweep {
    titles: usize,
    honour_backoff: bool,
    started_at: i64,
}

impl Sweep {
    pub(crate) fn scheduled() -> Self {
        Self {
            titles: MAX_TITLES,
            honour_backoff: true,
            started_at: now_ms(),
        }
    }

    pub(crate) fn now() -> Self {
        Self {
            titles: MAX_TITLES_NOW,
            honour_backoff: false,
            ..Self::scheduled()
        }
    }

    fn passes_over<S: HostStorage>(self, state: &S, title: &MonitoredTitle) -> Result<bool> {
        let (kind, tmdb_id) = (title.kind, title.tmdb_id);
        Ok(self.honour_backoff
            && !store::upgrade_due(state.store(), kind, tmdb_id, self.started_at)?)
    }

    // Whether the title was searched. One whose search broke is not recorded,
    // so the next pass tries it again.
    fn visit<S: HostStorage>(
        self,
        pass: &Pass<'_, S>,
        title: &MonitoredTitle,
        summary: &mut AutoSummary,
    ) -> Result<bool> {
        match upgrade_title(pass, title, summary) {
            Ok(searched) => {
                let (store, grabbed) = (pass.state.store(), searched.unwrap_or(false));
                store::record_upgrade_search(store, title, self.started_at, grabbed)?;
                Ok(searched.is_some())
            }
            Err(e) => {
                summary
                    .errors
                    .push(format!("upgrade search failed for {}: {e:#}", title.title));
                Ok(false)
            }
        }
    }
}

pub(crate) fn upgrade_pass<S: HostStorage>(
    pass: &Pass<'_, S>,
    summary: &mut AutoSummary,
    sweep: Sweep,
) -> Result<()> {
    let mut visited = 0;
    for title in monitored_titles(pass.state)? {
        if pass.is_over(summary) || visited >= sweep.titles {
            break;
        }
        if !sweep.passes_over(pass.state, &title)? {
            visited += usize::from(sweep.visit(pass, &title, summary)?);
        }
    }
    Ok(())
}

fn upgrades(verdict: Verdict) -> bool {
    matches!(verdict, Verdict::Upgrade(_) | Verdict::Beside(_))
}

fn available(ledger: &[WantedRow]) -> Vec<WantedRow> {
    ledger
        .iter()
        .filter(|w| w.status == "available")
        .cloned()
        .collect()
}

// `None` when nothing the title holds is below its profile, so there was
// nothing to search; `Some(grabbed)` once it was searched.
fn upgrade_title<S: HostStorage>(
    pass: &Pass<'_, S>,
    title: &MonitoredTitle,
    summary: &mut AutoSummary,
) -> Result<Option<bool>> {
    let key = (title.kind, title.tmdb_id);
    let ledger = Ledger::read(pass.state, key)?;
    let rows = available(&ledger.rows);
    let profile = pass.book.profile_for(pass.state, key.0, key.1)?;
    if !profile.upgrades_allowed || rows.is_empty() {
        return Ok(None);
    }
    let standing = pass.book.standing_under(pass.state, key, profile)?;
    let improvable = upgrade_targets(title.kind, &rows, &standing.files, profile);
    let targets = only_monitored(pass.state, title, improvable)?;
    if targets.is_empty() {
        return Ok(None);
    }
    let mut hunt = Hunt::start(pass, ledger, standing)?.named(&title.title, title.year);
    Ok(Some(search_upgrades(&mut hunt, &targets, summary)))
}

fn only_monitored<S: HostStorage>(
    state: &S,
    title: &MonitoredTitle,
    targets: Vec<SearchTarget>,
) -> Result<Vec<SearchTarget>> {
    let key = (title.kind, title.tmdb_id);
    let mut kept = Vec::new();
    for target in targets {
        if brings_only_monitored(state, key, &target)? {
            kept.push(target);
        } else {
            kept.extend(one_by_one(title, &target));
        }
    }
    Ok(kept)
}

fn one_by_one(title: &MonitoredTitle, pack: &SearchTarget) -> Vec<SearchTarget> {
    let of_season = |season| {
        let episodes = pack.episodes.iter().flatten();
        episodes.map(move |&episode| {
            SearchTarget::episode(title.tmdb_id, title.title.clone(), season, episode)
        })
    };
    pack.season.into_iter().flat_map(of_season).collect()
}

fn search_upgrades<S: HostStorage>(
    hunt: &mut Hunt<'_, S>,
    targets: &[SearchTarget],
    summary: &mut AutoSummary,
) -> bool {
    let before = hunt.covered.len();
    for target in targets.iter().take(MAX_TARGETS_PER_TITLE) {
        if summary.targets >= MAX_TARGETS {
            break;
        }
        upgrade_target(hunt, target, summary);
    }
    hunt.covered.len() > before
}

fn upgrade_target<S: HostStorage>(
    hunt: &mut Hunt<'_, S>,
    target: &SearchTarget,
    summary: &mut AutoSummary,
) {
    let Some(candidate) = hunt.search(target, upgrades, summary).best else {
        return;
    };
    (hunt.pass.log)(format!(
        "upgrading \"{}\" {} with \"{}\"",
        hunt.title(),
        target_label(target),
        candidate.view.title
    ));
    let rows = wanted_ids_for(&available(&hunt.ledger.rows), &candidate.view);
    match hunt.grab(&candidate, rows) {
        Ok(()) => summary.upgrades += 1,
        Err(e) => summary.errors.push(format!("upgrade grab failed: {e:#}")),
    }
}

#[cfg(test)]
mod tests;
