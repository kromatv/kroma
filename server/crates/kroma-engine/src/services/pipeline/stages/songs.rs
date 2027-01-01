//! Pipeline stage `songs`: which songs of its soundtrack a film or an episode plays,
//! and when. Wraps [`crate::services::on_screen::songs`].

use std::path::Path;

use anyhow::{anyhow, bail, Result};
use kroma_primitives::short_hash;

use crate::db::pipeline::UNREADABLE_SIG;
use crate::db::soundtracks::film_number;
use crate::model::flags::Flag;
use crate::services::flags::is_offered;
use crate::services::jobs::{JobContext, JobKey, Trigger};
use crate::services::on_screen::{songs, soundtracks};
use crate::state::SharedState;

use super::common::stage;

// One film at a time, like `loudness`: each is read from end to end.
stage! {
    short: "songs",
    subject_kind: "item",
    concurrency: 1,
    pause_for_playback: true,
    schedule: Some("30 4 * * *"),
    triggers: &[Trigger::AfterJob(JobKey("pipeline.loudness"))],
}

fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    if !is_offered(state, Flag::OnScreen) {
        soundtracks::forget(state);
        return Ok(Vec::new());
    }
    if let Err(why) = soundtracks::refresh(state) {
        tracing::warn!(error = %format_args!("{why:#}"), "the list of soundtracks is not up to date");
    }
    subjects(state)
}

/// The films and episodes whose soundtrack is known, with the signature of each.
pub(in crate::services::pipeline) fn subjects(
    state: &SharedState,
) -> Result<Vec<(String, String)>> {
    let Some(file) = soundtracks::open(state)? else {
        return Ok(Vec::new());
    };
    let (lists, numbers) = (file.lists()?, crate::db::imdb_numbers(&state.db)?);
    let sigs = super::FileSigs::recorded(state)?;
    let items = crate::db::list_items(&state.db, None)?.into_iter();
    Ok(items
        .filter_map(|item| {
            let path = item.abs_path.as_deref().filter(|path| !path.starts_with("demo://"))?;
            let list = lists.get(&film_number(numbers.get(&item.id)?)?)?;
            let signature = signature(sigs.of(path), list);
            Some((item.id, signature))
        })
        .collect())
}

fn signature(file: String, list: &str) -> String {
    if file == UNREADABLE_SIG {
        return file;
    }
    short_hash(&format!("{file}|{list}|{}", songs::EDITION))
}

fn process(ctx: &JobContext, item_id: &str) -> Result<()> {
    let state = &ctx.state;
    if !is_offered(state, Flag::OnScreen) {
        state.jobs.cancel(SPEC.key);
        bail!("the songs of a film are turned off");
    }
    let item = crate::db::get_item(&state.db, item_id)?
        .ok_or_else(|| anyhow!("item {item_id} no longer exists"))?;
    let file = item.default_file_id.as_deref().zip(item.abs_path.as_deref());
    let (file_id, path) = file.ok_or_else(|| anyhow!("no media file"))?;
    let number = crate::db::imdb_number(&state.db, item_id)?.unwrap_or_default();
    let list = match soundtracks::open(state)? {
        Some(file) => file.of(&number)?,
        None => Vec::new(),
    };
    let known = list.len();
    let heard = songs::heard(ctx, (&item, Path::new(path)), list)?;
    ctx.info(format!("songs {path}: {} heard, {known} known", heard.len()));
    crate::db::set_file_songs(&state.db, file_id, &heard)
}

#[cfg(test)]
mod tests;
