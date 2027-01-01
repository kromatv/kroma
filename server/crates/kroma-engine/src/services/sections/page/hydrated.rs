//! Which titles a page can lay, and the rows it kept turned into the sections
//! a client renders: every title on the page read once, however many rows
//! show it.

use std::collections::{HashMap, HashSet};

use crate::db;
use crate::domain::metadata::Metadata;
use crate::i18n;
use crate::infra::or_warn::OrWarn as _;
use crate::model::{Lead, LeadPerson, Section, SectionItem};
use crate::services::reco::order::{kind_of, LEADS};
use crate::services::settings;

use super::super::board::{Board, Draft, Starts};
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
        let enough = items.len() >= self.draft.min;
        enough.then(|| Section {
            id: self.draft.id.clone(),
            title: self.draft.title.clone(),
            reason: self.draft.reason.clone(),
            layout: self.draft.layout,
            lead: lead(&self.draft.starts, read, &items),
            notes: said_of(&items, &self.draft.notes),
            arrivals: said_of(&items, &self.draft.arrivals),
            items,
        })
    }

    fn reads(&self) -> impl Iterator<Item = &str> {
        let start = match &self.draft.starts {
            Starts::Title(id) => Some(id.as_str()),
            _ => None,
        };
        self.kept.iter().copied().chain(start)
    }
}

fn said_of<T: Clone>(items: &[SectionItem], said: &HashMap<String, T>) -> HashMap<String, T> {
    items
        .iter()
        .filter_map(|item| Some((item.id().to_string(), said.get(item.id())?.clone())))
        .collect()
}

fn lead(starts: &Starts, read: &HashMap<&str, &SectionItem>, items: &[SectionItem]) -> Option<Lead> {
    match starts {
        Starts::Nowhere => None,
        Starts::Title(id) => read.get(id.as_str()).map(|entry| Lead::Title {
            entry: (*entry).clone(),
        }),
        Starts::Person(person) => Some(Lead::Person(pictured(person, items))),
    }
}

fn pictured(person: &LeadPerson, items: &[SectionItem]) -> LeadPerson {
    let credits: Vec<(Option<u64>, Option<String>)> =
        items.iter().filter_map(metadata_of).filter_map(|meta| credit(meta, &person.name)).collect();
    LeadPerson {
        tmdb_id: credits.iter().find_map(|(id, _)| *id),
        photo: credits.into_iter().find_map(|(_, photo)| photo),
        ..person.clone()
    }
}

pub(super) fn metadata_of(item: &SectionItem) -> Option<&Metadata> {
    match item {
        SectionItem::Movie { item } => item.metadata.as_ref(),
        SectionItem::Show { show } => show.metadata.as_ref(),
    }
}

fn credit(meta: &Metadata, name: &str) -> Option<(Option<u64>, Option<String>)> {
    let cast = meta.cast.iter().map(|member| (&member.name, member.tmdb_id, &member.profile_url));
    let crew = meta.crew.iter().map(|member| (&member.name, member.tmdb_id, &member.profile_url));
    cast.chain(crew)
        .find(|(credited, ..)| credited.as_str() == name)
        .map(|(_, id, photo)| (id, photo.clone()))
}

fn distinct<'d>(ids: impl Iterator<Item = &'d str>) -> Vec<&'d str> {
    let mut seen = HashSet::new();
    ids.filter(|id| seen.insert(*id)).collect()
}

pub(super) fn on_disk(board: &Board, mut drafts: Vec<Draft>) -> Vec<Draft> {
    let ids = distinct(drafts.iter().flat_map(|draft| draft.ids.iter().map(String::as_str)));
    let hydratable = db::hydratable_ids(board.pool, &ids)
        .or_warn("the page's titles did not read; it lays no row")
        .unwrap_or_default();
    for draft in &mut drafts {
        draft.ids.retain(|id| hydratable.contains(id));
    }
    drafts
}

#[tracing::instrument(level = "trace", skip_all)]
pub(super) fn hydrated(board: &Board, rows: Vec<Row>) -> Vec<Section> {
    let ids = distinct(rows.iter().flat_map(Row::reads));
    let mut items = db::entities_by_ids(board.pool, &ids)
        .or_warn("the page's rows did not hydrate")
        .unwrap_or_default();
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{CrewMember, Show};

    #[test]
    fn a_person_is_pictured_from_a_series_they_made() {
        let made = CrewMember {
            name: "Ada".into(),
            tmdb_id: Some(9),
            job: "Creator".into(),
            profile_url: Some("/ada.webp".into()),
        };
        let metadata = Metadata { crew: vec![made], ..Metadata::default() };
        let show = Show { metadata: Some(metadata), ..Show::default() };
        let ada = LeadPerson {
            name: "Ada".into(),
            tmdb_id: None,
            photo: None,
            directs: true,
            held: 1,
            seen: 0,
        };

        let pictured = pictured(&ada, &[SectionItem::Show { show: Box::new(show) }]);

        assert_eq!((pictured.tmdb_id, pictured.photo.as_deref()), (Some(9), Some("/ada.webp")));
    }
}
