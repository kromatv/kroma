//! `recommendations.evaluate` replays every title a viewer went on to finish
//! over the last 180 days and logs how often For You would have offered it,
//! with the home's weights, with each signal taken out in turn and with each
//! trait the home does not count yet, then how high the next film they finished
//! stood beside the one before it, then how often a ranking that learns from
//! each of those choices would have offered the next, then how much of what
//! For You actually showed was played.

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
    let targets = replay::targets(&events, now - DAYS * 86_400);
    if targets.is_empty() {
        ctx.warn(format!("nobody finished a title over the last {DAYS} days: there is nothing to replay"));
        return Ok(());
    }
    state.vectors.refresh_if_stale(&state.db)?;
    let library = db::title_facts(&state.db)?;
    ctx.info(format!("replaying {} titles against {} viewing events…", targets.len(), events.len()));
    let (asked, shown) = (db::asked(&state.db)?, db::for_you_shown_since(&state.db, 0)?);
    let replay = Replay { library: &library, events: &events, asked: &asked, shown: &shown, vectors: &state.vectors };
    let report = replay.run(&targets, |done, total| {
        ctx.progress(done, total);
        !ctx.cancelled()
    });
    let lines = report.lines(DAYS).into_iter().chain(over_all_time(ctx, &replay));
    for line in lines.chain([Uptake::of(&shown, &events, now).line()]) {
        ctx.info(line);
    }
    Ok(())
}

fn over_all_time(ctx: &JobContext, replay: &Replay) -> Vec<String> {
    if ctx.cancelled() {
        return Vec::new();
    }
    let targets = replay::targets(replay.events, 0);
    let mut lines = replay.beside(&targets);
    lines.extend(replay.learnt(&targets, || !ctx.cancelled()));
    lines
}

#[cfg(test)]
mod tests;
