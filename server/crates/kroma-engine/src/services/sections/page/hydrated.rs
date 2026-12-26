//! Which titles a page can lay, and the rows it kept turned into the sections
//! a client renders: every title on the page read once, however many rows
//! show it.

use std::collections::{HashMap, HashSet};

use crate::db;
use crate::i18n;
use crate::model::{Section, SectionItem};
use crate::services::reco::order::{kind_of, LEADS};
use crate::services::settings;

use super::super::board::{Board, Draft};
use super::super::shown::HEAD;

pub(super) struct Row<'d> {
    pub draft: &'d Draft,
    pub kept: Vec<&'d str>,
}

impl Row<'_> {
    pub(super) fn leads(&self) -> bool {
        LEADS.contains(&self.draft.id.as_str())
    }

    pub(super) fn head(self) -> (String, Vec<String>) {
        let titles = self.kept.iter().take(HEAD).map(ToString::to_string);
        (kind_of(&self.draft.id).to_string(), titles.collect())
    }

    fn section(self, read: &HashMap<&str, &SectionItem>) -> Option<Section> {
        let items: Vec<SectionItem> = self
            .kept
            .iter()
            .filter_map(|id| read.get(id).map(|item| (*item).clone()))
            .collect();
        if items.len() < self.draft.min {
            return None;
        }
        let notes = items
            .iter()
            .filter_map(|item| Some((item.id().to_string(), self.draft.notes.get(item.id())?.clone())))
            .collect();
        Some(Section {
            id: self.draft.id.clone(),
            title: self.draft.title.clone(),
            reason: self.draft.reason.clone(),
            layout: self.draft.layout,
            notes,
            items,
        })
    }
}

fn distinct<'d>(ids: impl Iterator<Item = &'d str>) -> Vec<&'d str> {
    let mut seen = HashSet::new();
    ids.filter(|id| seen.insert(*id)).collect()
}

pub(super) fn on_disk(board: &Board, mut drafts: Vec<Draft>) -> Vec<Draft> {
    let ids = distinct(drafts.iter().flat_map(|draft| draft.ids.iter().map(String::as_str)));
    let hydratable = db::hydratable_ids(board.pool, &ids).unwrap_or_else(|error| {
        tracing::warn!(target: "sections", %error, "the page's titles did not read; it lays no row");
        HashSet::new()
    });
    for draft in &mut drafts {
        draft.ids.retain(|id| hydratable.contains(id));
    }
    drafts
}

#[tracing::instrument(level = "trace", skip_all)]
pub(super) fn hydrated(board: &Board, rows: Vec<Row>) -> Vec<Section> {
    let ids = distinct(rows.iter().flat_map(|row| row.kept.iter().copied()));
    let mut items = db::entities_by_ids(board.pool, &ids).unwrap_or_else(|error| {
        tracing::warn!(target: "sections", %error, "the page's rows did not hydrate");
        Vec::new()
    });
    dress(board, &mut items);
    let read: HashMap<&str, &SectionItem> = items.iter().map(|item| (item.id(), item)).collect();
    rows.into_iter().filter_map(|row| row.section(&read)).collect()
}

fn dress(board: &Board, items: &mut [SectionItem]) {
    let thresholds = settings::watch_thresholds(&board.state.settings);
    let progress =
        db::show_progress(board.pool, &board.viewer.user_id, thresholds).unwrap_or_default();
    for item in items.iter_mut() {
        if let SectionItem::Show { show } = item {
            show.progress = progress.get(&show.id).copied();
        }
    }
    let content_locale = i18n::content_locale(board.locale);
    let _ = db::localize::overlay_section_items(board.pool, items, content_locale);
}
