//! Pipeline stage `preview`: the short clip a title plays when someone
//! stops on it. A film has its own, and a series has the one of its opening
//! episode, so it gives nothing away and a new episode asks for no new clip.

use std::collections::HashSet;
use std::sync::atomic::AtomicBool;

use anyhow::{anyhow, bail, Result};
use kroma_media::ffmpeg_run::Broken;
use kroma_media::preview::{Cut, Format, EDITION};

use crate::infra::previews::can_be_made;
use crate::model::flags::Flag;
use crate::model::MediaItem;
use crate::services::flags::is_offered;
use crate::services::jobs::{now_ms, JobContext, JobKey, Trigger};
use crate::services::pipeline::dispatcher::hold::wait_while_held;
use crate::services::presence::anyone_there;
use crate::services::video_engine;
use crate::state::SharedState;

use super::common::stage;

stage! {
    short: "preview",
    subject_kind: "item",
    concurrency: 1,
    pause_for_playback: true,
    schedule: Some("30 3 * * *"),
    triggers: &[Trigger::AfterJob(JobKey("pipeline.storyboard"))],
}

fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    if !is_offered(state, Flag::PreviewClips) {
        return Ok(Vec::new());
    }
    let items = subjects(state)?;
    let kept: HashSet<&str> = items.iter().map(|item| item.id.as_str()).collect();
    state.previews().keep_only(&kept);
    let sigs = super::FileSigs::recorded(state)?;
    Ok(items
        .iter()
        .filter_map(|item| {
            let file = sigs.of(item.abs_path.as_deref()?);
            Some((item.id.clone(), signature(file)))
        })
        .collect())
}

pub(in crate::services::pipeline) fn subjects(state: &SharedState) -> Result<Vec<MediaItem>> {
    let openings: HashSet<String> = crate::db::opening_episodes(&state.db)?
        .into_values()
        .collect();
    let titles = crate::db::list_items(&state.db, None)?.into_iter();
    Ok(titles
        .filter(|item| item.show_id.is_none() || openings.contains(&item.id))
        .filter(can_be_made)
        .collect())
}

fn signature(file: String) -> String {
    if file == crate::db::pipeline::UNREADABLE_SIG {
        return file;
    }
    format!("{file}:{}:{EDITION}", Format::offered().len())
}

fn process(ctx: &JobContext, item_id: &str) -> Result<()> {
    let state = &ctx.state;
    if !is_offered(state, Flag::PreviewClips) {
        state.jobs.cancel(SPEC.key);
        bail!("preview clips are turned off");
    }
    let item = crate::db::get_item(&state.db, item_id)?
        .ok_or_else(|| anyhow!("item {item_id} no longer exists"))?;
    let abs = item
        .abs_path
        .as_deref()
        .ok_or_else(|| anyhow!("no media file"))?;
    let signature = signature(super::stat_sig(abs));
    if state.previews().is_made_from(item_id, &signature) {
        return Ok(());
    }
    make(ctx, &item, &signature).map_err(|broken| anyhow!("{broken}"))
}

fn make(ctx: &JobContext, item: &MediaItem, signature: &str) -> Result<(), Broken> {
    let previews = ctx.state.previews();
    let making = previews.making(item, sheet(ctx, item)?)?;
    let scenes = &left_alone(ctx, |stop| making.pick(stop))?;
    left_alone(ctx, |stop| making.write_sounds(scenes, stop))?;
    for &format in Format::offered() {
        left_alone(ctx, |stop| making.write(Cut { scenes, format }, stop))?;
    }
    Ok(making.finish(signature)?)
}

fn sheet(ctx: &JobContext, item: &MediaItem) -> Result<std::path::PathBuf, Broken> {
    let storyboard = &ctx.state.storyboard;
    storyboard
        .generate_blocking_cancellable((item, video_engine::offered(&ctx.state)), &|| ctx.cancelled())
        .map_err(Broken::Failed)?;
    let mut files = storyboard.files(item).into_iter();
    files
        .find(|file| file.extension() != Some("json".as_ref()) && file.exists())
        .ok_or_else(|| Broken::Failed("no scrub-bar pictures".to_owned()))
}

/// Runs `step` while nobody uses the server: it is called off the moment someone
/// does, and starts again once they are gone, unless clips were turned off.
fn left_alone<T>(
    ctx: &JobContext,
    step: impl Fn(&dyn Fn() -> bool) -> Result<T, Broken>,
) -> Result<T, Broken> {
    let over = || ctx.cancelled() || !is_offered(&ctx.state, Flag::PreviewClips);
    loop {
        wait_while_held(ctx, &AtomicBool::new(false), true);
        let needed = || over() || anyone_there(&ctx.state, now_ms());
        match step(&needed) {
            Err(Broken::Cancelled) if !over() => {}
            done => return done,
        }
    }
}

#[cfg(test)]
mod tests;
