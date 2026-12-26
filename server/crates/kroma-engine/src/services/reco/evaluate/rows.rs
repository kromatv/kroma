//! What each kind of row led to: a title at its head that the viewer played
//! the day it was shown and had left alone for a month, beside what its place
//! on the page would bring any row.

use std::collections::{BTreeMap, HashMap, HashSet};

use crate::db::{RowShown, ViewingEvent};

const DAY: i64 = 86_400;
const LEFT_ALONE_DAYS: i64 = 30;
const REACHED: f64 = 5.0;
const HELD_TO: f64 = 6.0;
const LEADS: [&str; 3] = ["hero", "new-episodes", "for-you"];

/// The plays the rows of the household's pages led to, by viewer and by kind
/// of row.
#[derive(Debug, Default)]
pub struct RowsTaken {
    viewers: BTreeMap<String, Kinds>,
    pages: usize,
}

type Kinds = BTreeMap<String, Taken>;

#[derive(Debug, Clone, Default)]
struct Taken {
    shown: usize,
    places: usize,
    reached: f64,
    plays: f64,
    hoped: f64,
}

type Offer<'a> = (&'a str, i64, &'a str);

impl RowsTaken {
    pub fn of(shown: &[RowShown], events: &[ViewingEvent]) -> Self {
        let (picked, held) = (picked(events), held(shown));
        let mut viewers: BTreeMap<String, Kinds> = BTreeMap::new();
        for row in shown {
            let theirs = viewers.entry(row.on.user_id.clone()).or_default();
            let taken = theirs
                .entry(kind_of(&row.row.section).to_string())
                .or_default();
            taken.shown += 1;
            taken.places += row.slot + 1;
            taken.reached += REACHED / (REACHED + row.slot as f64);
            taken.plays += offers(row)
                .filter(|offer| picked.contains(offer))
                .map(|offer| 1.0 / held[&offer] as f64)
                .sum::<f64>();
        }
        viewers.values_mut().for_each(hope);
        let pages: HashSet<_> = shown.iter().map(|row| &row.on).collect();
        Self {
            viewers,
            pages: pages.len(),
        }
    }

    /// What was counted as the line a job logs, the kind that did best for its
    /// place first.
    pub fn line(&self) -> String {
        if self.pages == 0 {
            return "No page was noted yet: the record starts with the first home served by this version.".to_string();
        }
        let household = self.household();
        let mut kinds: Vec<(&String, &Taken)> = household.iter().collect();
        kinds.sort_by(|(_, a), (_, b)| b.lift().total_cmp(&a.lift()));
        let told: Vec<String> = kinds.iter().map(|(kind, taken)| taken.told(kind)).collect();
        format!(
            "Titles first played the day a row showed them, beside what its place would bring, over {} pages: {}.",
            self.pages,
            told.join(", ")
        )
    }

    fn household(&self) -> Kinds {
        let mut all = Kinds::new();
        for (kind, taken) in self.viewers.values().flatten() {
            let so_far = all.remove(kind).unwrap_or_default();
            all.insert(kind.clone(), so_far.and(taken));
        }
        all
    }
}

impl Taken {
    fn and(self, more: &Self) -> Self {
        Self {
            shown: self.shown + more.shown,
            places: self.places + more.places,
            reached: self.reached + more.reached,
            plays: self.plays + more.plays,
            hoped: self.hoped + more.hoped,
        }
    }

    fn lift(&self) -> f64 {
        (self.plays + HELD_TO) / (self.hoped + HELD_TO)
    }

    fn told(&self, kind: &str) -> String {
        let place = self.places as f64 / self.shown as f64;
        format!(
            "{kind} {:.1} for {:.1} (shown {}, place {place:.0})",
            self.plays, self.hoped, self.shown
        )
    }
}

fn hope(kinds: &mut Kinds) {
    let (plays, reached) = kinds
        .iter()
        .filter(|(kind, _)| !LEADS.contains(&kind.as_str()))
        .fold((0.0, 0.0), |(plays, reached), (_, taken)| {
            (plays + taken.plays, reached + taken.reached)
        });
    for taken in kinds.values_mut().filter(|_| reached > 0.0) {
        taken.hoped = plays / reached * taken.reached;
    }
}

fn kind_of(section: &str) -> &str {
    section.split(':').next().unwrap_or(section)
}

fn offers(row: &RowShown) -> impl Iterator<Item = Offer<'_>> {
    let titles = row.row.titles.iter();
    titles.map(|title| (row.on.user_id.as_str(), row.on.day, title.as_str()))
}

fn held(shown: &[RowShown]) -> HashMap<Offer<'_>, usize> {
    let mut held = HashMap::new();
    for offer in shown.iter().flat_map(offers) {
        *held.entry(offer).or_default() += 1;
    }
    held
}

fn picked(events: &[ViewingEvent]) -> HashSet<Offer<'_>> {
    let played: BTreeMap<(&str, &str), Vec<i64>> = days_played(events);
    played
        .iter()
        .flat_map(|((user, title), days)| {
            let after_a_rest = days.iter().enumerate().filter(|(turn, day)| {
                let before = turn.checked_sub(1).and_then(|last| days.get(last));
                before.is_none_or(|last| *day - last > LEFT_ALONE_DAYS)
            });
            after_a_rest.map(|(_, day)| (*user, *day, *title))
        })
        .collect()
}

fn days_played(events: &[ViewingEvent]) -> BTreeMap<(&str, &str), Vec<i64>> {
    let mut played: BTreeMap<(&str, &str), Vec<i64>> = BTreeMap::new();
    for event in events.iter().filter(|event| event.what.is_watching()) {
        let whose = (event.user_id.as_str(), event.title.as_str());
        played
            .entry(whose)
            .or_default()
            .push(event.at.div_euclid(DAY));
    }
    for days in played.values_mut() {
        days.sort_unstable();
        days.dedup();
    }
    played
}

#[cfg(test)]
mod tests;
