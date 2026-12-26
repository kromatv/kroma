//! One title a viewer would like, told to them shortly before the hour they
//! usually sit down to watch: at most once a week, less and less often while
//! they leave the suggestions alone, and never one they know of already.

use std::collections::{HashMap, HashSet};

use kroma_domain::{
    ActionSpec, ActionVerb, NotificationEvent, NotificationSpec, NotificationSubject, SectionItem,
};

use crate::db::{self, Suggested};
use crate::model::Reaction;
use crate::services::reco::{self, Appeal, Catalog, Title};
use crate::services::viewer::Viewer;
use crate::state::SharedState;

use super::digest::readers;

#[cfg(test)]
pub(crate) mod fixtures;
mod moment;

const HABIT: i64 = 30 * 86_400;
const WATCHING: i64 = 2 * 3_600;
const LIKED_NEEDED: usize = 5;
const CHECKED_AT_ONCE: usize = 24;

/// Tells every viewer whose usual hour comes next of one title, and returns how
/// many were told. `now` is in Unix seconds.
pub fn run(state: &SharedState, now: i64) -> anyhow::Result<usize> {
    let starts = by_viewer(db::starts_since(&state.db, now - HABIT)?);
    let told = by_viewer(
        db::titles_suggested(&state.db)?
            .into_iter()
            .map(|one| (one.user_id.clone(), one)),
    );
    let catalog = state.home.catalog.get(state, &state.db);
    let mut sent = 0;
    for reader in readers(state)? {
        let id = &reader.user.id;
        if !starts
            .get(id)
            .is_some_and(|starts| moment::is_near(starts, now))
        {
            continue;
        }
        let ask = Ask {
            state,
            catalog: &catalog,
            viewer: reco::Viewer::read(state, &state.db, &catalog, id, now),
            told: told.get(id).map_or(&[], Vec::as_slice),
            reader: &reader,
        };
        sent += ask.tell()?;
    }
    Ok(sent)
}

fn by_viewer<T>(of_each: impl IntoIterator<Item = (String, T)>) -> HashMap<String, Vec<T>> {
    let mut held: HashMap<String, Vec<T>> = HashMap::new();
    for (viewer, one) in of_each {
        held.entry(viewer).or_default().push(one);
    }
    held
}

struct Ask<'a> {
    state: &'a SharedState,
    catalog: &'a Catalog,
    reader: &'a Viewer,
    viewer: reco::Viewer,
    told: &'a [Suggested],
}

impl Ask<'_> {
    fn tell(&self) -> anyhow::Result<usize> {
        if !self.is_open() {
            return Ok(0);
        }
        let Some(title) = self.best()? else {
            return Ok(0);
        };
        let title_id = title.facts.id.clone();
        let Some(entry) = db::entities_by_ids(&self.state.db, &[&title_id])?.pop() else {
            return Ok(0);
        };
        let spec = spec_of(&entry, self.viewer.taste.appeal(title));
        let sent = super::emit_to(self.state, std::slice::from_ref(&self.reader.user), &spec);
        if sent > 0 {
            let user_id = self.reader.user.id.clone();
            db::note_suggested(
                &self.state.db,
                &Suggested {
                    user_id,
                    title_id,
                    at: self.viewer.now,
                },
            )?;
        }
        Ok(sent)
    }

    fn is_open(&self) -> bool {
        let latest = self
            .viewer
            .history
            .values()
            .map(|done| done.last_at)
            .max()
            .unwrap_or(0);
        self.viewer.taste.liked.len() >= LIKED_NEEDED
            && self.viewer.now - latest > WATCHING
            && moment::is_rested(self.told, |one| self.followed(one), self.viewer.now)
    }

    fn followed(&self, one: &Suggested) -> bool {
        let done = self.viewer.history.get(&one.title_id);
        done.is_some_and(|done| done.reaction != Some(Reaction::NotForMe))
    }

    fn best(&self) -> anyhow::Result<Option<&Title>> {
        let taste = &self.viewer.taste;
        let told: HashSet<&str> = self.told.iter().map(|one| one.title_id.as_str()).collect();
        let unknown = self.catalog.titles.iter().filter(|title| {
            let id = &title.facts.id;
            !taste.seen.contains(id) && !taste.saved.contains(id) && !told.contains(id.as_str())
        });
        let ranked = self.viewer.rank(unknown).into_iter().map(|one| one.title);
        let fits = |title: &&Title| taste.affinity(title) > 0.0 && taste.strongest(title).is_some();
        let fitting: Vec<&Title> = ranked.filter(fits).collect();
        for some in fitting.chunks(CHECKED_AT_ONCE) {
            let ids: Vec<String> = some.iter().map(|title| title.facts.id.clone()).collect();
            let access = db::subjects_access(&self.state.db, &ids)?;
            let seen = |title: &&&Title| {
                access
                    .get(&title.facts.id)
                    .is_some_and(|held| self.reader.sees(held))
            };
            if let Some(title) = some.iter().find(seen) {
                return Ok(Some(title));
            }
        }
        Ok(None)
    }
}

fn spec_of(entry: &SectionItem, appeal: Option<Appeal>) -> NotificationSpec {
    let (title, metadata, subject, page) = match entry {
        SectionItem::Movie { item } => (
            &item.title,
            &item.metadata,
            NotificationSubject::movie(&item.id),
            format!("/movies/{}", item.id),
        ),
        SectionItem::Show { show } => (
            &show.title,
            &show.metadata,
            NotificationSubject::show(&show.id),
            format!("/shows/{}", show.id),
        ),
    };
    saying_why(appeal)
        .param("title", title)
        .subject(subject)
        .link(&page)
        .image(metadata.as_ref().and_then(|told| told.poster_url.clone()))
        .action(ActionSpec::says(ActionVerb::Watch, page))
}

fn saying_why(appeal: Option<Appeal>) -> NotificationSpec {
    let words = |body: &str| {
        NotificationSpec::new(
            NotificationEvent::MediaSuggested,
            "notifications.media.suggested.title",
            &format!("notifications.media.suggested.{body}"),
        )
    };
    match appeal {
        Some(Appeal::With(name)) => words("with").param("name", name),
        Some(Appeal::From(name)) => words("from").param("name", name),
        Some(Appeal::Genre(slug)) => words("genre").param_key("genre", format!("genre.{slug}")),
        Some(Appeal::NamedGenre(genre)) => words("genre").param("genre", genre),
        None => words("body"),
    }
}

#[cfg(test)]
mod tests;
