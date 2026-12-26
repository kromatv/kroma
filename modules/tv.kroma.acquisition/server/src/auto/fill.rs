use std::collections::{HashMap, HashSet};

use anyhow::Result;
use kroma::db::{self, WantedRow};
use kroma::host::HostStorage;
use kroma::primitives::now_ms;
use kroma_module_sdk::requests::lifecycle::today_ymd;
use kroma_scene::Verdict;

use super::{target_label, title_kind, AutoSummary, Hunt, Ledger, Pass};
use crate::search::backoff::base_delay_ms;
use crate::search::best::Outcome;
use crate::search::standing::TitleKey;
use crate::search::whole_season::brings_only_monitored;
use crate::search::{targets_for_wanted, wanted_ids_by, wanted_ids_for, SearchTarget};

pub(super) const BATCH: usize = 60;

pub(super) fn fill_missing<S: HostStorage>(
    pass: &Pass<'_, S>,
    summary: &mut AutoSummary,
) -> Result<()> {
    let today = today_ymd();
    let now = now_ms();
    let conn = pass.state.db().get()?;
    let due = db::wanted_searchable(&conn, &today, now, BATCH)?;
    drop(conn);
    if due.is_empty() {
        (pass.log)("nothing missing right now".into());
        return Ok(());
    }
    search_titles(pass, &due, summary);
    // A row the target budget or a cancel never reached is not charged an
    // attempt, or a fresh episode behind a backlog would back off to hours out
    // without one indexer ever having been asked for it.
    let charged: Vec<&WantedRow> = due
        .iter()
        .filter(|row| summary.searched.contains(&row.id))
        .collect();
    schedule_retries(pass.state, by_delay(&charged, &today), now)
}

fn search_titles<S: HostStorage>(pass: &Pass<'_, S>, due: &[WantedRow], summary: &mut AutoSummary) {
    let due_ids: HashSet<String> = due.iter().map(|w| w.id.clone()).collect();
    for title in titles_of(due) {
        if pass.is_over(summary) {
            break;
        }
        // One title failing is not the pass failing: the rows already searched
        // still have to be charged, or the next pass repeats this one.
        if let Err(e) = search_title(pass, Missing::of(title, &due_ids), summary) {
            summary
                .errors
                .push(format!("search failed for title {}: {e:#}", title.1));
        }
    }
}

/// The titles due rows belong to, freshest first and each once.
pub(super) fn titles_of(due: &[WantedRow]) -> Vec<TitleKey> {
    let mut seen = HashSet::new();
    due.iter()
        .map(|w| (title_kind(&w.kind), w.tmdb_id))
        .filter(|title| seen.insert(*title))
        .collect()
}

// Rows sharing an air-recency bucket share a base delay, so one UPDATE per
// bucket covers the batch instead of one per row.
fn by_delay(due: &[&WantedRow], today: &str) -> HashMap<i64, Vec<String>> {
    let mut buckets: HashMap<i64, Vec<String>> = HashMap::new();
    for w in due {
        buckets
            .entry(base_delay_ms(w.air_date.as_deref(), today))
            .or_default()
            .push(w.id.clone());
    }
    buckets
}

fn schedule_retries<S: HostStorage>(
    state: &S,
    buckets: HashMap<i64, Vec<String>>,
    now: i64,
) -> Result<()> {
    for (delay, ids) in buckets {
        db::schedule_next_search(state.db(), &ids, now, delay)?;
    }
    Ok(())
}

/// A title to search, and the ids of the rows worth spending a slot on.
#[derive(Clone, Copy)]
pub(crate) struct Missing<'a> {
    title: TitleKey,
    due: &'a HashSet<String>,
}

impl<'a> Missing<'a> {
    pub(crate) fn of(title: TitleKey, due: &'a HashSet<String>) -> Self {
        Self { title, due }
    }
}

/// Searches what a title is missing, one target at a time, spending a slot only
/// on a target that holds one of its due rows.
pub(crate) fn search_title<S: HostStorage>(
    pass: &Pass<'_, S>,
    Missing { title, due }: Missing<'_>,
    summary: &mut AutoSummary,
) -> Result<()> {
    let ledger = Ledger::read(pass.state, title)?;
    summary.titles += 1;
    let targets = targets_for_wanted(title.0, &ledger.rows, &today_ymd());
    let standing = pass.book.standing(pass.state, title)?;
    let mut hunt = Hunt::start(pass, ledger, standing)?;
    for target in &targets {
        if pass.is_over(summary) {
            break;
        }
        let rows = wanted_row_ids(&hunt.ledger.rows, target);
        if worth_a_slot(&rows, &hunt.covered, due)
            && brings_only_monitored(pass.state, title, target)?
        {
            summary.searched.extend(rows);
            fill_target(&mut hunt, target, summary);
        }
    }
    Ok(())
}

fn fill_target<S: HostStorage>(
    hunt: &mut Hunt<'_, S>,
    target: &SearchTarget,
    summary: &mut AutoSummary,
) {
    let outcome = hunt.search(target, fills, summary);
    let Some(candidate) = &outcome.best else {
        (hunt.pass.log)(nothing_found(hunt.title(), target, &outcome));
        return;
    };
    (hunt.pass.log)(format!(
        "grabbing \"{}\" (score {}) for \"{}\"",
        candidate.view.title,
        candidate.view.score.unwrap_or(0),
        hunt.title()
    ));
    let wanted = &hunt.ledger.rows;
    let rows = still_wanted(wanted, wanted_ids_for(wanted, &candidate.view));
    match hunt.grab(candidate, rows) {
        Ok(()) => summary.grabbed += 1,
        Err(e) => summary.errors.push(format!("grab failed: {e:#}")),
    }
}

fn nothing_found(title: &str, target: &SearchTarget, outcome: &Outcome) -> String {
    let refused = outcome
        .top_reject
        .as_ref()
        .map(|reason| format!(", best rejected: {reason}"))
        .unwrap_or_default();
    format!(
        "no release for \"{title}\" {} ({} seen{refused})",
        target_label(target),
        outcome.seen
    )
}

fn wanted_row_ids(wanted: &[WantedRow], target: &SearchTarget) -> Vec<String> {
    still_wanted(
        wanted,
        wanted_ids_by(
            wanted,
            target.kind,
            target.season,
            target.episodes.as_deref(),
        ),
    )
}

fn still_wanted(wanted: &[WantedRow], ids: Vec<String>) -> Vec<String> {
    ids.into_iter()
        .filter(|id| wanted.iter().any(|w| &w.id == id && w.status == "wanted"))
        .collect()
}

// The title's whole open list becomes targets, so without the due-batch rule
// an old unfindable season spends every slot ahead of the episode that just
// aired, is charged no backoff for it (only due rows are), and does it again
// forever.
pub(super) fn worth_a_slot(
    target_rows: &[String],
    covered: &HashSet<String>,
    due_ids: &HashSet<String>,
) -> bool {
    !target_rows.is_empty()
        && !target_rows.iter().all(|id| covered.contains(id))
        && target_rows.iter().any(|id| due_ids.contains(id))
}

pub(super) fn fills(verdict: Verdict) -> bool {
    verdict.is_wanted()
}
