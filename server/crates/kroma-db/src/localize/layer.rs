use std::collections::HashMap;

use kroma_domain::title_edit::TitleEdit;
use kroma_domain::{MediaItem, Metadata, Show, SplashEntry};

use super::chosen::{libraries, Chosen};
use super::{apply, apply_show};
use crate::art_beside::{wear, Art};
use crate::people_found::People;
use crate::title_edits;
use crate::translations::{self, Subjects, TransData};
use crate::{metadata_core, Connection, Result};

pub(super) struct Ask<'a> {
    pub conn: &'a Connection,
    locale: &'a str,
    chosen: Chosen,
}

impl<'a> Ask<'a> {
    pub(super) fn new(conn: &'a Connection, locale: &'a str) -> Result<Self> {
        Ok(Self {
            conn,
            locale,
            chosen: Chosen::load(conn)?,
        })
    }

    pub(super) fn layer(&self, kind: &str, ids: &[&str]) -> Result<Layer> {
        let edits = title_edits::shown(self.conn, kind, ids)?;
        Ok(Layer {
            text: self.text(kind, ids)?,
            people: People::written_in(self.conn, edits.values())?,
            edits,
            art: Art::load(self.conn, kind, ids)?,
        })
    }

    pub(super) fn episodes(&self, ids: &[&str]) -> Result<Layer> {
        Ok(Layer {
            text: self.text("episode", ids)?,
            edits: title_edits::shown(self.conn, metadata_core::ITEM, ids)?,
            people: People::default(),
            art: Art::load(self.conn, metadata_core::ITEM, ids)?,
        })
    }

    pub(super) fn languages_of_show(&self, show_id: &str) -> Result<Vec<&str>> {
        if self.chosen.is_empty() {
            return Ok(vec![self.locale]);
        }
        let held = libraries(self.conn, metadata_core::SHOW, &[show_id])?;
        Ok(self.chosen.of(held.get(show_id), self.locale))
    }

    fn text(&self, kind: &str, ids: &[&str]) -> Result<HashMap<String, TransData>> {
        if self.chosen.is_empty() {
            return translations::resolve_many(self.conn, kind, ids, self.locale);
        }
        let mut text = HashMap::new();
        for (languages, ids) in self.by_languages(kind, ids)? {
            let subjects = Subjects { kind, ids: &ids };
            text.extend(translations::resolve_in(self.conn, subjects, &languages)?);
        }
        Ok(text)
    }

    fn by_languages<'i>(
        &self,
        kind: &str,
        ids: &[&'i str],
    ) -> Result<HashMap<Vec<&str>, Vec<&'i str>>> {
        let held = libraries(self.conn, kind, ids)?;
        let mut alike: HashMap<Vec<&str>, Vec<&str>> = HashMap::new();
        for id in ids {
            let languages = self.chosen.of(held.get(*id), self.locale);
            alike.entry(languages).or_default().push(id);
        }
        Ok(alike)
    }
}

pub(super) struct Layer {
    text: HashMap<String, TransData>,
    edits: HashMap<String, TitleEdit>,
    people: People,
    art: Art,
}

impl Layer {
    pub(super) fn on_item(&self, item: &mut MediaItem) {
        self.text_onto(item);
        self.art.paint(&item.id, item.metadata.as_mut());
    }

    pub(super) fn on_episode(&self, episode: &mut MediaItem) {
        self.text_onto(episode);
        self.art.paint_still(&episode.id, &mut episode.metadata);
    }

    fn text_onto(&self, item: &mut MediaItem) {
        if let Some(tr) = self.text.get(&item.id) {
            apply_item(item, tr);
        }
        if let Some(edit) = self.edits.get(&item.id) {
            edit.onto(item);
            self.people.onto(item.metadata.as_mut());
            rename(item, edit.title.as_deref());
        }
    }

    pub(super) fn on_show(&self, show: &mut Show) {
        if let Some(tr) = self.text.get(&show.id) {
            apply_show(show, tr);
        }
        if let Some(edit) = self.edits.get(&show.id) {
            edit.onto(show);
            self.people.onto(show.metadata.as_mut());
        }
        self.art.paint(&show.id, show.metadata.as_mut());
    }

    pub(super) fn on_metadata(&self, id: &str, meta: &mut Metadata) {
        if let Some(tr) = self.text.get(id) {
            apply(Some(meta), tr);
        }
        if let Some(edit) = self.edits.get(id) {
            edit.onto_metadata(meta);
            self.people.onto(Some(meta));
        }
        self.art.paint(id, Some(meta));
    }

    pub(super) fn title(&self, id: &str) -> Option<&str> {
        let edited = self.edits.get(id).and_then(|edit| edit.title.as_deref());
        edited.or_else(|| self.text.get(id).and_then(|tr| tr.title.as_deref()))
    }

    pub(super) fn on_splash(&self, id: &str, entry: &mut SplashEntry) {
        if let Some(title) = self.title(id) {
            title.clone_into(&mut entry.title);
        }
        if let Some(year) = self.edits.get(id).and_then(|edit| edit.year) {
            entry.year = Some(year);
        }
        let Some(kept) = self.art.urls(id) else {
            return;
        };
        if let Some(backdrop) = &kept.backdrop {
            entry.backdrop_url.clone_from(backdrop);
        }
        wear(&mut entry.poster_url, &kept.poster);
    }

    pub(super) fn poster_onto(&self, id: &str, meta: Option<&mut Metadata>) {
        self.art.paint_poster(id, meta);
    }
}

pub(super) fn apply_item(item: &mut MediaItem, tr: &TransData) {
    apply(item.metadata.as_mut(), tr);
    rename(item, tr.title.as_deref());
}

fn rename(item: &mut MediaItem, title: Option<&str>) {
    let Some(title) = title else {
        return;
    };
    title.clone_into(&mut item.title);
    // An episode row prints `episodeTitle ?? title`, so leaving the scan's
    // name here keeps the filename's language on a card whose title has
    // just been translated or written.
    if item.episode_title.is_some() {
        item.episode_title = Some(title.to_string());
    }
}

#[cfg(test)]
mod tests;
