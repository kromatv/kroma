use std::collections::HashSet;
use std::path::Path;

use crate::db::imports::{Elsewhere, Lead};
use crate::db::metadata_core;
use crate::infra::metadata::Target;
use crate::model::{Kind, MediaItem, Metadata, Show};

use super::episodes::art_gone;
use super::pins::Pins;

pub(super) struct Job {
    pub(super) id: String,
    pub(super) target: Target,
    pub(super) title: String,
    pub(super) year: Option<u32>,
    pub(super) is_show: bool,
    // Set means "already enriched": skip the rate-limited title re-lookup.
    pub(super) resolved_tmdb: Option<u64>,
    // Set means "fetch THIS id" (operator correction or acquisition import);
    // checked before `resolved_tmdb` and always performs the detail fetch.
    pub(super) pin: Option<u64>,
    // Set means "fetch the id on file again": its cached art was cleared from
    // disk, and the same URLs hash to the same names, so a fresh fetch brings
    // every stored reference back. Unlike a pin it is not a correction, so it
    // never renames the row.
    pub(super) refetch: Option<u64>,
    pub(super) unasked: Option<Elsewhere>,
}

pub(super) struct Title<'a> {
    id: &'a str,
    target: Target,
    title: &'a str,
    year: Option<u32>,
    metadata: Option<&'a Metadata>,
}

macro_rules! titled {
    ($row:ty, $target:expr) => {
        impl<'a> From<&'a $row> for Title<'a> {
            fn from(row: &'a $row) -> Self {
                Self {
                    id: &row.id,
                    target: $target,
                    title: &row.title,
                    year: row.year,
                    metadata: row.metadata.as_ref(),
                }
            }
        }
    };
}

titled!(MediaItem, Target::Movie);
titled!(Show, Target::Tv);

impl Job {
    pub(super) fn led<'a>(
        title: impl Into<Title<'a>>,
        lead: Option<Lead>,
        data_dir: &Path,
    ) -> Self {
        let pin = lead.as_ref().and_then(Lead::tmdb);
        Self::held_to(title, pin, data_dir).asking(lead.and_then(Lead::unasked))
    }

    fn held_to<'a>(title: impl Into<Title<'a>>, pin: Option<u64>, data_dir: &Path) -> Self {
        let title = title.into();
        let on_file = title.metadata.map(|m| m.tmdb_id).filter(|&id| id != 0);
        let correction = pin.filter(|&pin| Some(pin) != on_file);
        let settled = on_file.filter(|_| correction.is_none());
        let intact = art_intact(data_dir, title.metadata);
        Self {
            id: title.id.to_string(),
            target: title.target,
            title: title.title.to_string(),
            year: title.year,
            is_show: matches!(title.target, Target::Tv),
            resolved_tmdb: settled.filter(|_| intact),
            pin: correction,
            refetch: settled.filter(|_| !intact),
            unasked: None,
        }
    }

    pub(super) fn fetches(&self, changed_shows: &HashSet<String>) -> bool {
        self.resolved_tmdb.is_none() || (self.is_show && changed_shows.contains(&self.id))
    }

    pub(super) fn kind(&self) -> &'static str {
        if self.is_show {
            metadata_core::SHOW
        } else {
            metadata_core::ITEM
        }
    }

    fn asking(mut self, unasked: Option<Elsewhere>) -> Self {
        if unasked.is_some() {
            self.refetch = self.refetch.or(self.resolved_tmdb.take());
        }
        self.unasked = unasked;
        self
    }
}

// A title already matched is queued too, carrying its id: a language added
// since, or the new season of a show, is noticed nowhere else.
pub(super) fn build_jobs(
    items: &[MediaItem],
    shows: &[Show],
    pins: &Pins,
    data_dir: &Path,
) -> Vec<Job> {
    let movies = items
        .iter()
        .filter(|item| matches!(item.kind, Kind::Movie | Kind::Video))
        .map(|movie| {
            let pin = pins.items.get(&movie.id).copied();
            let unasked = pins.unasked_items.get(&movie.id).cloned();
            let job = Job::held_to(movie, pin, data_dir).asking(unasked);
            Job { pin, ..job }
        });
    let shows = shows.iter().map(|show| {
        let pin = pins.shows.get(&show.id).copied();
        let unasked = pins.unasked_shows.get(&show.id).cloned();
        Job::held_to(show, pin, data_dir).asking(unasked)
    });
    movies.chain(shows).collect()
}

fn art_intact(data_dir: &Path, meta: Option<&Metadata>) -> bool {
    meta.is_none_or(|m| {
        let urls = [&m.poster_url, &m.backdrop_url, &m.logo_url];
        !art_gone(data_dir, urls.into_iter().map(Option::as_deref))
    })
}
