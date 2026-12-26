//! `recommendations.evaluate` replays every title a viewer went on to finish
//! over the last 180 days and logs how often For You would have offered it,
//! with the home's weights, with each signal taken out in turn and with each
//! trait the home does not count yet, then how high the next film they finished
//! stood beside the one before it, then how much of what For You actually
//! showed was played.

use kroma_primitives::now_secs;

use super::prelude::*;
use crate::db;
use crate::services::reco::evaluate::{Replay, Uptake};
use crate::services::reco::replay;
use crate::services::settings::played_percent;

const DAYS: i64 = 180;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("recommendations.evaluate"),
    category: Category::Recommendations,
    schedule: None,
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let state = &ctx.state;
    let events = db::viewing_events(&state.db, played_percent(&state.settings))?;
    let now = now_secs();
    let since = now - DAYS * 86_400;
    let targets = replay::targets(&events, since);
    if targets.is_empty() {
        ctx.warn(format!("nobody finished a title over the last {DAYS} days: there is nothing to replay"));
        return Ok(());
    }
    state.vectors.refresh_if_stale(&state.db)?;
    let library = db::title_facts(&state.db)?;
    ctx.info(format!("replaying {} titles against {} viewing events…", targets.len(), events.len()));
    let replay = Replay { library: &library, events: &events, vectors: &state.vectors };
    let report = replay.run(&targets, |done, total| {
        ctx.progress(done, total);
        !ctx.cancelled()
    });
    let beside = if ctx.cancelled() { Vec::new() } else { replay.beside(&replay::targets(&events, 0)) };
    for line in report.lines(DAYS).into_iter().chain(beside) {
        ctx.info(line);
    }
    let shown = db::for_you_shown_since(&state.db, since.div_euclid(86_400))?;
    ctx.info(Uptake::of(&shown, &events, now).line());
    Ok(())
}

#[cfg(test)]
mod tests;
