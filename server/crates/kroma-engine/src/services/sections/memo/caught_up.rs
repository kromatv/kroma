//! What is held for a viewer, brought up to what they watched since it was
//! built, so a page is served at once when they come back from a title and is
//! still true of it: nothing recommends what they have begun, their list drops
//! what they finished, and a show's card says how far they are.

use std::collections::HashMap;
use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::{Lead, Section, SectionItem};
use crate::services::sections::Served;
use crate::services::sections::shelves::still_shows;

use super::Inputs;

/// An entry only what may lag, or what the viewer watched, has moved past.
pub(super) struct Stale<V> {
    pub(super) value: V,
    pub(super) watched_past: Option<Box<Inputs>>,
}

impl<V: CatchUp> Stale<V> {
    /// The entry as it may be served now, `None` when it must be built again.
    pub(super) fn caught_up(self, pool: &Pool, user_id: &str) -> Option<V> {
        let Some(built_from) = self.watched_past else {
            return Some(self.value);
        };
        let watched = WatchedOn::since(pool, user_id, &built_from)
            .inspect_err(|e| {
                tracing::warn!(target: "sections", "what a viewer watched since their home was built failed to read: {e:#}");
            })
            .ok()?;
        self.value.caught_up(&watched)
    }
}

/// The titles a viewer watched since an entry was built, by id.
pub(super) struct WatchedOn {
    finished: HashMap<String, bool>,
    progress: HashMap<String, Option<u8>>,
}

impl WatchedOn {
    #[tracing::instrument(level = "trace", skip_all, name = "watched_since_built")]
    fn since(pool: &Pool, user_id: &str, built_from: &Inputs) -> Result<Self> {
        let titles = db::watched_since(pool, user_id, &built_from.activity)?;
        let mut progress = HashMap::new();
        for show in titles.iter().filter(|title| title.show) {
            let through = db::show_progress_one(pool, (user_id, &show.id), built_from.thresholds)?;
            progress.insert(show.id.clone(), through);
        }
        let finished = titles.into_iter().map(|title| (title.id, title.finished)).collect();
        Ok(Self { finished, progress })
    }

    fn leaves(&self, row: &str, entry: &SectionItem) -> bool {
        self.finished
            .get(entry.id())
            .is_some_and(|finished| !still_shows(row, *finished))
    }

    fn changes(&self, section: &Section) -> bool {
        let mut entries = section.items.iter();
        entries.any(|entry| self.leaves(&section.id, entry) || self.is_further(entry))
    }

    fn is_further(&self, entry: &SectionItem) -> bool {
        let SectionItem::Show { show } = entry else {
            return false;
        };
        self.progress
            .get(&show.id)
            .is_some_and(|through| *through != show.progress)
    }

    fn bring_up(&self, section: &mut Section) -> bool {
        let row = section.id.clone();
        let start = section
            .lead
            .as_ref()
            .and_then(Lead::title)
            .map(str::to_string);
        let stands =
            section.keep(|entry| start.as_deref() == Some(entry.id()) || !self.leaves(&row, entry));
        section.items.iter_mut().for_each(|entry| self.dress(entry));
        stands
    }

    fn dress(&self, entry: &mut SectionItem) {
        if let SectionItem::Show { show } = entry {
            if let Some(through) = self.progress.get(&show.id) {
                show.progress = *through;
            }
        }
    }
}

pub(super) trait CatchUp: Sized {
    fn caught_up(&self, watched: &WatchedOn) -> Option<Self>;
}

impl CatchUp for Arc<Served> {
    fn caught_up(&self, watched: &WatchedOn) -> Option<Self> {
        if !self.iter().any(|section| watched.changes(section)) {
            return Some(Arc::clone(self));
        }
        let mut sections: Vec<Section> = self.to_vec();
        sections.retain_mut(|section| watched.bring_up(section));
        Some(Arc::new(sections.into()))
    }
}

impl CatchUp for Arc<Vec<String>> {
    fn caught_up(&self, watched: &WatchedOn) -> Option<Self> {
        let left = self.iter().filter(|id| !watched.finished.contains_key(*id));
        Some(Arc::new(left.cloned().collect()))
    }
}

impl CatchUp for SectionItem {
    fn caught_up(&self, watched: &WatchedOn) -> Option<Self> {
        (!watched.finished.contains_key(self.id())).then(|| self.clone())
    }
}

#[cfg(test)]
mod tests;
