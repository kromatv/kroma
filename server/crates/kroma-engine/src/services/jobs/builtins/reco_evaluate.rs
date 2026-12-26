//! `recommendations.evaluate` replays every title a viewer went on to finish
//! over the last 180 days and logs how often For You would have offered it,
//! with the home's weights, with each signal taken out in turn and with each
//! trait the home does not count yet, then how high the next film they finished
//! stood beside the one before it, then what TMDB's lists say makes two films
//! alike, then how often a ranking that learns from
//! each of those choices would have offered the next, and how high the row that
//! held it would have stood in the order learnt from them, then how much of what
//! For You and the notifications actually showed was played, and what each kind
//! of row led to.

use kroma_primitives::now_secs;

use super::prelude::*;
use crate::services::reco::evaluate::{Past, RowsTaken, Uptake};
use crate::db::{self, ForYouShown};
use crate::state::SharedState;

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
    let past = Past::read(state)?;
    let now = now_secs();
    let targets = past.targets(now - DAYS * 86_400);
    if targets.is_empty() {
        ctx.warn(format!("nobody finished a title over the last {DAYS} days: there is nothing to replay"));
        return Ok(());
    }
    ctx.info(format!("replaying {} titles against {} viewing events…", targets.len(), past.events.len()));
    let replay = past.replay(&state.vectors);
    let report = replay.run(&targets, |done, total| {
        ctx.progress(done, total);
        !ctx.cancelled()
    });
    let lines = report.lines(DAYS).into_iter().chain(over_all_time(ctx, &past));
    let rows = RowsTaken::of(&db::rows_shown(&state.db)?, &past.events);
    let for_you = Uptake::of(&past.shown, &past.events, now).line("For You");
    let suggested = Uptake::of(&notified(state)?, &past.events, now).line("The notifications");
    for line in lines.chain([for_you, suggested, rows.line()]) {
        ctx.info(line);
    }
    Ok(())
}

fn notified(state: &SharedState) -> Result<Vec<ForYouShown>> {
    let told = db::titles_suggested(&state.db)?.into_iter().map(|one| ForYouShown {
        user_id: one.user_id,
        title_id: one.title_id,
        day: one.at.div_euclid(86_400),
    });
    Ok(told.collect())
}

fn over_all_time(ctx: &JobContext, past: &Past) -> Vec<String> {
    if ctx.cancelled() {
        return Vec::new();
    }
    let targets = past.targets(0);
    let replay = past.replay(&ctx.state.vectors);
    let taught = replay.taught();
    let mut lines = replay.beside(&targets, taught.as_ref());
    if let Some(taught) = &taught {
        lines.extend(taught.lines());
    }
    lines.extend(replay.learnt(&targets, || !ctx.cancelled()).lines());
    lines.extend(replay.ordered(&ctx.state, &targets, || !ctx.cancelled()).lines());
    lines
}

#[cfg(test)]
mod tests;
