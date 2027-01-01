//! Pipeline stage `songs`: which songs of its soundtrack a film or an episode plays,
//! and when. Wraps [`crate::services::on_screen::songs`].

use std::collections::HashMap;
use std::path::Path;

use anyhow::{anyhow, bail, Result};

use crate::db::soundtracks::{film_number, SoundtrackSong};
use crate::model::flags::Flag;
use crate::model::MediaItem;
use crate::services::flags::is_offered;
use crate::services::jobs::{JobContext, JobKey, Trigger};
use crate::services::on_screen::{songs, soundtracks};
use crate::state::SharedState;

use super::common::stage;
use super::FileSigs;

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
    let lists = Lists {
        songs: file.lists()?,
        numbers: crate::db::imdb_numbers(&state.db)?,
    };
    let sigs = FileSigs::recorded(state)?;
    let items = crate::db::list_items(&state.db, None)?.into_iter();
    Ok(items
        .filter_map(|item| {
            let signature = signature(&sigs, on_disk(&item)?, lists.of(&item.id)?);
            Some((item.id, signature))
        })
        .collect())
}

struct Lists {
    songs: HashMap<u32, String>,
    numbers: HashMap<String, String>,
}

impl Lists {
    fn of(&self, item_id: &str) -> Option<&str> {
        let film = film_number(self.numbers.get(item_id)?)?;
        self.songs.get(&film).map(String::as_str)
    }
}

fn on_disk(item: &MediaItem) -> Option<&str> {
    item.abs_path.as_deref().filter(|path| !path.starts_with("demo://"))
}

fn signature(sigs: &FileSigs, path: &str, list: &str) -> String {
    sigs.with(path, &format!("{list}|{}", songs::EDITION))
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
    let list = soundtrack_of(state, item_id)?;
    let known = list.len();
    let heard = songs::heard(ctx, (&item, Path::new(path)), list)?;
    ctx.info(format!("songs {path}: {} heard, {known} known", heard.len()));
    crate::db::set_file_songs(&state.db, file_id, &heard)
}

fn soundtrack_of(state: &SharedState, item_id: &str) -> Result<Vec<SoundtrackSong>> {
    let Some(file) = soundtracks::open(state)? else {
        return Ok(Vec::new());
    };
    let number = crate::db::imdb_number(&state.db, item_id)?;
    number.map_or_else(|| Ok(Vec::new()), |number| file.of(&number))
}

#[cfg(test)]
mod tests;
