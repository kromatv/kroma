//! `recommendations.evaluate` replays every title a viewer went on to finish
//! over the last 180 days and logs how often For You would have offered it,
//! with the home's weights, with each signal taken out in turn and with each
//! trait the home does not count yet.

use super::prelude::*;
use crate::db;
use crate::services::reco::evaluate::Replay;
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
    let since = crate::services::jobs::now_ms().div_euclid(1000) - DAYS * 86_400;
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
    for line in report.lines(DAYS) {
        ctx.info(line);
    }
    Ok(())
}

#[cfg(test)]
mod tests;
