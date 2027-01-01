//! Pipeline stage `faces`: which members of the cast a film or an episode shows, and
//! when. Wraps [`crate::services::on_screen::cast`].

use std::collections::HashMap;

use anyhow::{anyhow, bail, Result};
use kroma_module_host::service;
use kroma_primitives::short_hash;

use crate::db::localize::cast_of;
use crate::db::pipeline::UNREADABLE_SIG;
use crate::model::flags::Flag;
use crate::model::{CastMember, MediaItem};
use crate::services::flags::is_offered;
use crate::services::jobs::{JobContext, JobKey, Trigger};
use crate::services::on_screen::cast::{self, Reader};
use crate::services::on_screen::faces::Faces;
use crate::state::SharedState;

use super::common::stage;

const LANGUAGE: &str = "en";

// The module reads one picture at a time, so a second film would only wait for it.
stage! {
    short: "faces",
    subject_kind: "item",
    concurrency: 1,
    pause_for_playback: true,
    schedule: Some("0 5 * * *"),
    triggers: &[Trigger::AfterJob(JobKey("pipeline.songs"))],
}

fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    subjects(state)
}

/// The films and episodes whose cast has a face on this server, with the signature of
/// each. None while the feature is off or no module reads faces.
pub(in crate::services::pipeline) fn subjects(
    state: &SharedState,
) -> Result<Vec<(String, String)>> {
    let faces = service::<Faces>(state.as_ref()).filter(|_| is_offered(state, Flag::OnScreen));
    let Some(model) = faces.and_then(|faces| faces.model()) else {
        return Ok(Vec::new());
    };
    let sigs = super::FileSigs::recorded(state)?;
    let mut casts = Casts::default();
    let mut subjects = Vec::new();
    for item in crate::db::list_items(&state.db, None)? {
        let path = item.abs_path.as_deref().filter(|path| !path.starts_with("demo://"));
        let Some(path) = path.filter(|_| item.duration_ms.unwrap_or(0) > 0) else {
            continue;
        };
        if let Some(cast) = casts.of(state, &item)? {
            let signature = signature(sigs.of(path), &cast, &model.name);
            subjects.push((item.id, signature));
        }
    }
    Ok(subjects)
}

#[derive(Default)]
struct Casts(HashMap<(String, Option<u32>), Option<String>>);

impl Casts {
    fn of(&mut self, state: &SharedState, item: &MediaItem) -> Result<Option<String>> {
        let whose = (item.show_id.clone().unwrap_or_else(|| item.id.clone()), item.season);
        if let Some(known) = self.0.get(&whose) {
            return Ok(known.clone());
        }
        let cast = with_a_face(cast_of(&state.db, item, LANGUAGE)?);
        let names: Vec<&str> = cast.iter().map(|member| member.name.as_str()).collect();
        let listed = (!names.is_empty()).then(|| names.join("|"));
        self.0.insert(whose, listed.clone());
        Ok(listed)
    }
}

fn with_a_face(mut cast: Vec<CastMember>) -> Vec<CastMember> {
    cast.retain(|member| cast::portrait_name(member).is_some());
    cast
}

fn signature(file: String, cast: &str, model: &str) -> String {
    if file == UNREADABLE_SIG {
        return file;
    }
    short_hash(&format!("{file}|{cast}|{model}|{}", cast::EDITION))
}

fn process(ctx: &JobContext, item_id: &str) -> Result<()> {
    let state = &ctx.state;
    if !is_offered(state, Flag::OnScreen) {
        state.jobs.cancel(SPEC.key);
        bail!("the faces of a film are turned off");
    }
    let faces = service::<Faces>(state.as_ref()).ok_or_else(|| anyhow!("nothing reads faces"))?;
    let model = faces.model().ok_or_else(|| anyhow!("no module reads faces"))?;
    let item = crate::db::get_item(&state.db, item_id)?
        .ok_or_else(|| anyhow!("item {item_id} no longer exists"))?;
    let file_id = item.default_file_id.as_deref().ok_or_else(|| anyhow!("no media file"))?;
    let cast = with_a_face(cast_of(&state.db, &item, LANGUAGE)?);
    let reader = Reader { faces: &faces, model };
    let people = cast::seen(ctx, (&item, &cast), &reader)?;
    ctx.info(format!("faces {}: {} seen of {}", item.title, people.len(), cast.len()));
    crate::db::set_file_cast(&state.db, file_id, &people)
}

#[cfg(test)]
mod tests;
