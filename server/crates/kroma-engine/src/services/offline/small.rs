//! `downloads.small` makes the smaller downloads people wait for, one title at
//! a time, the longest waited for first. It works only while nobody watches or
//! browses: the encoder stops within a second of someone arriving, and goes on
//! once they are gone. Whoever waited is told when their title is ready.

mod ready;

use std::cell::Cell;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

use kroma_media::offline::small::{Outcome, Source, Standing};

use crate::db::{self, small_downloads};
use crate::model::{Category, MediaItem};
use crate::services::jobs::{now_ms, Builtin, JobContext, JobKey};
use crate::services::pipeline::dispatcher::hold::wait_while_held;
use crate::services::presence::anyone_there;
use crate::services::settings::transcode_cache_limit_bytes;
use crate::state::SharedState;

const JOB: JobKey = JobKey("downloads.small");
const LOOK_EVERY: Duration = Duration::from_secs(1);

pub(crate) const SPEC: Builtin = Builtin {
    key: JOB,
    category: Category::Library,
    schedule: Some("40 * * * *"),
    triggers: &[],
    run,
};

/// What `item` is made small from. `None` for a title nothing measured yet, one
/// in HDR, whose colours a small picture would lose, and one with no file.
pub fn source_of(item: &MediaItem) -> Option<Source> {
    let video = item.video.clone().filter(|video| !video.hdr)?;
    Some(Source {
        input: PathBuf::from(item.abs_path.as_ref()?),
        duration: Duration::from_millis(item.duration_ms?),
        video: Some(video),
    })
}

/// `user_id` waits for `item_id` from now on, and the server starts on it as
/// soon as it can. Asking again changes nothing.
pub fn ask(state: &SharedState, item_id: &str, user_id: &str) -> anyhow::Result<()> {
    if small_downloads::ask(&state.db, item_id, user_id)? {
        let _ = state.jobs.trigger_after(state.clone(), JOB, "asked");
    }
    Ok(())
}

fn run(ctx: &JobContext) -> anyhow::Result<()> {
    let paused = AtomicBool::new(false);
    while let Some(item_id) = small_downloads::next(&ctx.state.db)? {
        wait_while_held(ctx, &paused, true);
        if ctx.cancelled() {
            break;
        }
        match db::get_item(&ctx.state.db, &item_id)? {
            Some(item) => make(ctx, &item)?,
            None => drop(small_downloads::settle(&ctx.state.db, &item_id)?),
        }
    }
    Ok(())
}

fn make(ctx: &JobContext, item: &MediaItem) -> anyhow::Result<()> {
    let outcome = match source_of(item) {
        Some(source) => attempt(ctx, item, &source),
        None => Outcome::Failed("nothing measured its picture, or it is in HDR".to_owned()),
    };
    if outcome == Outcome::Stopped {
        return Ok(());
    }
    let waited = small_downloads::settle(&ctx.state.db, &item.id)?;
    let title = ready::title_of(item);
    match outcome {
        Outcome::Made | Outcome::Stopped => {
            ready::tell(&ctx.state, &waited, item);
            ctx.info(format!("{title} is ready to download, smaller"));
        }
        Outcome::TooSlow => ctx.warn(format!("this server is too slow to make {title} smaller")),
        Outcome::Failed(reason) => ctx.warn(format!("{title} could not be made smaller: {reason}")),
    }
    Ok(())
}

fn attempt(ctx: &JobContext, item: &MediaItem, source: &Source) -> Outcome {
    ctx.info(format!("making {} smaller", ready::title_of(item)));
    let small = ctx.state.downloads.prepared.small();
    let budget = transcode_cache_limit_bytes(&ctx.state.settings);
    let looked = Cell::new(None::<Instant>);
    small.make(source, budget, &|| {
        if looked.get().is_some_and(|at| at.elapsed() < LOOK_EVERY) {
            return false;
        }
        looked.set(Some(Instant::now()));
        if let Standing::Unmade { progress } = small.standing(source) {
            ctx.progress((progress.unwrap_or(0.0) * 1000.0) as usize, 1000);
        }
        called_off(ctx, &item.id)
    })
}

fn called_off(ctx: &JobContext, item_id: &str) -> bool {
    let state = &ctx.state;
    ctx.cancelled()
        || state.jobs.pipeline_paused()
        || anyone_there(state, now_ms())
        || !small_downloads::is_wanted(&state.db, item_id).unwrap_or(true)
}

#[cfg(test)]
mod tests;
