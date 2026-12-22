//! Force-reprocess one catalog element through the pipeline. Because the ledger's
//! done-ness is keyed on `input_sig` (decoupled from the artifact on disk/DB),
//! forcing a rebuild means both clearing the element's derived artifacts AND
//! resetting its ledger tasks to `pending`, then kicking the stages so it runs
//! now (at HIGH priority, ahead of the routine backlog).

mod element;
mod requeue;

use anyhow::{bail, Result};

use self::element::Element;
use self::requeue::Requeue;
use crate::state::SharedState;

/// What a reprocess kicked off.
pub struct Outcome {
    // Ledger tasks (re)queued across all stages.
    pub subjects: usize,
    // Full keys of the stage drains triggered.
    pub stages: Vec<&'static str>,
}

/// Reprocess one element. `kind` is `"item"` (a movie or a single episode) or
/// `"show"` (the whole series). Clears the element's derived artifacts, resets its
/// ledger tasks, and triggers the relevant stage drains.
pub fn reprocess(state: &SharedState, kind: &str, id: &str) -> Result<Outcome> {
    let outcome = requeue_element(state, kind, id)?;
    kick(state, &outcome.stages);
    Ok(outcome)
}

/// Force ONE stage to re-run for one element: clear that stage's artifact for the
/// element's subject(s), requeue them HIGH, and kick the stage. Used by the
/// per-treatment "retry this stage" action in the element drawer.
pub fn stage_for(state: &SharedState, kind: &str, id: &str, stage: &str) -> Result<()> {
    let element = Element::load(&state.db, kind, id)?;
    Requeue::new(state, &element).stage(stage)?;
    kick(state, &[&format!("pipeline.{stage}")]);
    Ok(())
}

fn requeue_element(state: &SharedState, kind: &str, id: &str) -> Result<Outcome> {
    if !matches!(kind, "item" | "show") {
        bail!("unknown element kind {kind:?}");
    }
    let element = Element::load(&state.db, kind, id)?;
    let Some(stages) = element.stages() else {
        bail!("unknown {kind} {id}");
    };
    crate::db::clear_item_vector(&state.db, id)?;
    let mut requeue = Requeue::new(state, &element);
    for stage in stages {
        requeue.stage(stage.short)?;
    }
    Ok(Outcome {
        subjects: requeue.subjects(),
        stages: stages.iter().map(|stage| stage.key).collect(),
    })
}

// A stage already running absorbs the new pending tasks on its next batch.
fn kick(state: &SharedState, keys: &[&str]) {
    for job in keys.iter().filter_map(|key| state.jobs.resolve(key)) {
        let _ = state.jobs.trigger(state.clone(), job, "reprocess");
    }
}

#[cfg(test)]
mod tests;
