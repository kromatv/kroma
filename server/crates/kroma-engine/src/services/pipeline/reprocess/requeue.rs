use anyhow::{bail, Result};

use super::element::Element;
use crate::db;
use crate::infra::subtitles;
use crate::services::jobs::now_ms;
use crate::services::pipeline::stages::{faces, preview, songs};
use crate::model::flags::Flag;
use crate::services::flags::is_offered;
use crate::state::SharedState;

// Reprocessed elements jump ahead of the nightly backlog.
const HIGH: i64 = 100;

type StageRequeue<'a> = fn(&mut Requeue<'a>) -> Result<()>;

pub(super) struct Requeue<'a> {
    state: &'a SharedState,
    element: &'a Element<'a>,
    now: i64,
    subjects: usize,
}

impl<'a> Requeue<'a> {
    const STAGES: [(&'static str, StageRequeue<'a>); 10] = [
        ("probe", Self::probe),
        ("metadata", Self::metadata),
        ("storyboard", Self::storyboard),
        ("preview", Self::preview),
        ("songs", Self::songs),
        ("faces", Self::faces),
        ("subtitles", Self::subtitles),
        ("markers", Self::markers),
        ("credits", Self::credits),
        ("embed", Self::embed),
    ];

    pub(super) fn new(state: &'a SharedState, element: &'a Element<'a>) -> Self {
        Self {
            state,
            element,
            now: now_ms(),
            subjects: 0,
        }
    }

    pub(super) fn subjects(&self) -> usize {
        self.subjects
    }

    pub(super) fn stage(&mut self, name: &str) -> Result<()> {
        match Self::STAGES.iter().find(|(stage, _)| *stage == name) {
            Some((_, requeue)) => requeue(self),
            None => bail!("unknown stage {name:?}"),
        }
    }

    fn metadata(&mut self) -> Result<()> {
        let (kind, id) = (self.element.metadata_kind(), self.element.id());
        db::clear_subject_metadata(&self.state.db, kind, id)?;
        self.enqueue("metadata", "item", id)
    }

    fn embed(&mut self) -> Result<()> {
        db::clear_item_vector(&self.state.db, self.element.id())?;
        self.enqueue("embed", "item", self.element.id())
    }

    fn storyboard(&mut self) -> Result<()> {
        for (id, video) in self.element.videos() {
            if let Some(video) = video {
                self.state.storyboard.invalidate(video);
            }
            self.enqueue("storyboard", "item", id)?;
        }
        Ok(())
    }

    fn preview(&mut self) -> Result<()> {
        if !is_offered(self.state, Flag::PreviewClips) {
            return Ok(());
        }
        let subjects = preview::subjects(self.state)?;
        for (id, _) in self.element.videos() {
            if subjects.iter().any(|item| item.id == id) {
                self.state.previews().invalidate(id);
                self.enqueue("preview", "item", id)?;
            }
        }
        Ok(())
    }

    fn songs(&mut self) -> Result<()> {
        if !is_offered(self.state, Flag::OnScreen) {
            return Ok(());
        }
        self.enqueue_those_of("songs", &songs::subjects(self.state)?)
    }

    fn faces(&mut self) -> Result<()> {
        self.enqueue_those_of("faces", &faces::subjects(self.state)?)
    }

    fn enqueue_those_of(&mut self, stage: &str, subjects: &[(String, String)]) -> Result<()> {
        for (id, _) in self.element.videos() {
            if subjects.iter().any(|(subject, _)| subject == id) {
                self.enqueue(stage, "item", id)?;
            }
        }
        Ok(())
    }

    fn subtitles(&mut self) -> Result<()> {
        for (id, video) in self.element.videos() {
            if let Some((video, path)) = video.and_then(|v| Some((v, v.abs_path.as_deref()?))) {
                subtitles::invalidate(&self.state.config.data_dir, path, &video.subtitles);
            }
            self.enqueue("subtitles", "item", id)?;
        }
        Ok(())
    }

    fn probe(&mut self) -> Result<()> {
        for (id, _) in self.element.videos() {
            db::unprobe_item_files(&self.state.db, id)?;
            for file_id in db::file_ids_for_item(&self.state.db, id)? {
                self.enqueue("probe", "file", &file_id)?;
            }
        }
        Ok(())
    }

    fn markers(&mut self) -> Result<()> {
        for season in self.element.season_keys() {
            self.enqueue("markers", "season", &season)?;
        }
        Ok(())
    }

    fn credits(&mut self) -> Result<()> {
        if self.element.is_film() {
            self.enqueue("credits", "item", self.element.id())?;
        }
        Ok(())
    }

    fn enqueue(&mut self, stage: &str, subject_kind: &str, id: &str) -> Result<()> {
        db::pipeline::enqueue(&self.state.db, stage, subject_kind, id, HIGH, self.now)?;
        self.subjects += 1;
        Ok(())
    }
}
