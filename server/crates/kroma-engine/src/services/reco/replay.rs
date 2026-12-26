//! A viewer as they stood at an earlier moment, rebuilt from their dated
//! events, so a ranking can be replayed against what they went on to watch.

use std::collections::{HashMap, HashSet};

use crate::db::{Engagement, Viewing, ViewingEvent};
use crate::model::Reaction;

/// A title a viewer went on to finish, and the moment they first touched it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub user_id: String,
    pub title: String,
    pub at: i64,
}

#[derive(Default)]
struct Fold<'a> {
    started: HashSet<&'a str>,
    finished: HashSet<&'a str>,
    furthest: f32,
    plays: u32,
    last_at: i64,
    listed: bool,
    reaction: Option<Reaction>,
}

impl<'a> Fold<'a> {
    fn add(&mut self, event: &'a ViewingEvent) {
        self.last_at = self.last_at.max(event.at);
        match event.what {
            Viewing::Progress { finished: true, .. } => {
                self.started.insert(&event.item);
                self.finished.insert(&event.item);
            }
            Viewing::Progress { ratio, .. } => {
                self.started.insert(&event.item);
                self.furthest = self.furthest.max(ratio);
            }
            Viewing::Play => self.plays += 1,
            Viewing::Saved => self.listed = true,
            Viewing::Reacted(reaction) => self.reaction = Some(reaction),
        }
    }

    fn engagement(&self) -> Engagement {
        Engagement {
            started: self.started.len() as u32,
            finished: self.finished.len() as u32,
            furthest: self.furthest,
            plays: self.plays,
            last_at: self.last_at,
            listed: self.listed,
            reaction: self.reaction,
        }
    }
}

/// What `user_id` had done with each title before `cutoff`, folded as the home
/// folds it. A progress row keeps only its latest state, so an item last saved
/// after `cutoff` is missing from the past entirely rather than seen half-way.
pub fn history_before(events: &[ViewingEvent], user_id: &str, cutoff: i64) -> HashMap<String, Engagement> {
    let mut folds: HashMap<&str, Fold> = HashMap::new();
    for event in events.iter().filter(|e| e.user_id == user_id && e.at < cutoff) {
        folds.entry(&event.title).or_default().add(event);
    }
    folds
        .into_iter()
        .map(|(title, fold)| (title.to_string(), fold.engagement()))
        .collect()
}

/// Which titles each viewer had played before `cutoff`, as the household
/// signal reads them.
pub fn household_before(events: &[ViewingEvent], cutoff: i64) -> Vec<(String, String)> {
    let played: HashSet<(&str, &str)> = events
        .iter()
        .filter(|e| e.at < cutoff && e.what == Viewing::Play)
        .map(|e| (e.user_id.as_str(), e.title.as_str()))
        .collect();
    played
        .into_iter()
        .map(|(user, title)| (user.to_string(), title.to_string()))
        .collect()
}

/// The titles each viewer finished and first touched at or after `since`,
/// the earliest first. Saving a title or saying what they think of it does not
/// count as touching it.
pub fn targets(events: &[ViewingEvent], since: i64) -> Vec<Target> {
    let mut first: HashMap<(&str, &str), (i64, bool)> = HashMap::new();
    for event in events.iter().filter(|e| e.what.is_watching()) {
        let entry = first
            .entry((&event.user_id, &event.title))
            .or_insert((event.at, false));
        entry.0 = entry.0.min(event.at);
        entry.1 |= matches!(event.what, Viewing::Progress { finished: true, .. });
    }
    let mut out: Vec<Target> = first
        .into_iter()
        .filter(|(_, (at, finished))| *finished && *at >= since)
        .map(|((user, title), (at, _))| Target {
            user_id: user.to_string(),
            title: title.to_string(),
            at,
        })
        .collect();
    out.sort_by(|a, b| (a.at, &a.user_id, &a.title).cmp(&(b.at, &b.user_id, &b.title)));
    out
}

#[cfg(test)]
mod tests;
