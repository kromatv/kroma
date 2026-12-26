//! The backtest of what is offered beside a film: each film a viewer finished,
//! looked for beside the one they had finished just before it.

use std::collections::{HashMap, HashSet};

use super::super::beside::{copy_of, Nearness, Seed, Tie};
use super::super::catalog::{Catalog, Title, Traits};
use super::super::replay::{self, Target};
use super::{Found, Replay, Taught};

const DAY: i64 = 86_400;
const SAME_MOOD_DAYS: i64 = 14;

#[derive(Debug, Clone, Copy)]
struct Rail {
    name: &'static str,
    nearness: Nearness,
    traits: Traits,
}

const RAILS: [Rail; 11] = [
    rail("as offered", Nearness::RAIL, Traits::BESIDE),
    rail(
        "without its saga leading",
        Nearness {
            saga: 0,
            ..Nearness::RAIL
        },
        Traits::BESIDE,
    ),
    rail(
        "without traits",
        Nearness::RAIL.with(Tie::Traits, 0.0),
        Traits::BESIDE,
    ),
    rail(
        "without TMDB's list",
        Nearness {
            listed: 0.0,
            ..Nearness::RAIL
        },
        Traits::BESIDE,
    ),
    rail(
        "without embeddings",
        Nearness::RAIL.with(Tie::Embeddings, 0.0),
        Traits::BESIDE,
    ),
    rail(
        "without the rating",
        Nearness::RAIL.with(Tie::Rating, 0.0),
        Traits::BESIDE,
    ),
    rail("without keywords and studios", Nearness::RAIL, Traits::HOME),
    rail(
        "with TMDB's list counting twice",
        Nearness {
            listed: 2.0 * Nearness::RAIL.listed,
            ..Nearness::RAIL
        },
        Traits::BESIDE,
    ),
    rail(
        "with embeddings counting twice",
        twice(Tie::Embeddings),
        Traits::BESIDE,
    ),
    rail(
        "with the rating counting twice",
        twice(Tie::Rating),
        Traits::BESIDE,
    ),
    rail(
        "with keywords counting twice",
        Nearness::RAIL,
        Traits {
            keywords: 2.0 * Traits::BESIDE.keywords,
            ..Traits::BESIDE
        },
    ),
];

const fn twice(tie: Tie) -> Nearness {
    Nearness::RAIL.with(tie, 2.0 * Nearness::RAIL.ties[tie as usize])
}

const fn rail(name: &'static str, nearness: Nearness, traits: Traits) -> Rail {
    Rail {
        name,
        nearness,
        traits,
    }
}

struct Pair<'t> {
    before: String,
    next: &'t Target,
    seen: HashSet<String>,
}

impl Pair<'_> {
    fn leaves_open(&self, title: &Title) -> bool {
        !title.facts.show
            && title.facts.added_at <= self.next.at
            && !self.seen.contains(&title.facts.id)
    }
}

impl Replay<'_> {
    /// The rails, and one more that weighs the ties as `taught`, as the lines a
    /// job logs. Empty when nobody finished two films within two weeks.
    pub fn beside(&self, targets: &[Target], taught: Option<&Taught>) -> Vec<String> {
        let taught =
            taught.map(|taught| rail("as TMDB's lists taught", taught.nearness(), Traits::BESIDE));
        let found = self.rails(targets, RAILS.into_iter().chain(taught));
        let pairs = found.first().map_or(0, |(_, found)| found.pairs);
        if pairs == 0 {
            return Vec::new();
        }
        let head = format!(
            "{pairs} films finished within {SAME_MOOD_DAYS} days of another, looked for beside it."
        );
        std::iter::once(head)
            .chain(
                found
                    .iter()
                    .map(|(rail, found)| found.line((rail.name, "the next one"))),
            )
            .collect()
    }

    fn rails(&self, targets: &[Target], rails: impl Iterator<Item = Rail>) -> Vec<(Rail, Found)> {
        let mut found: Vec<(Rail, Found)> = rails.map(|rail| (rail, Found::default())).collect();
        let pairs: Vec<Pair> = targets
            .iter()
            .filter_map(|target| self.pair(target))
            .collect();
        for traits in distinct_traits() {
            let catalog = Catalog::build_with(self.library.to_vec(), &traits);
            for pair in &pairs {
                self.look(
                    &catalog,
                    pair,
                    found.iter_mut().filter(|(rail, _)| rail.traits == traits),
                );
            }
        }
        found
    }

    fn pair<'t>(&self, next: &'t Target) -> Option<Pair<'t>> {
        let films: HashMap<&str, bool> = self
            .library
            .iter()
            .map(|f| (f.id.as_str(), !f.show))
            .collect();
        let film = |id: &str| films.get(id).copied().unwrap_or(false);
        if !film(&next.title) {
            return None;
        }
        let history = replay::history_before(self.events, &next.user_id, next.at);
        let (before, _) = history
            .iter()
            .filter(|(id, e)| {
                film(id) && e.finished > 0 && next.at - e.last_at <= SAME_MOOD_DAYS * DAY
            })
            .max_by(|a, b| a.1.last_at.cmp(&b.1.last_at).then_with(|| b.0.cmp(a.0)))?;
        Some(Pair {
            before: before.clone(),
            next,
            seen: history
                .into_iter()
                .filter(|(_, e)| e.started > 0 || e.plays > 0)
                .map(|(id, _)| id)
                .collect(),
        })
    }

    fn look<'f>(
        &self,
        catalog: &Catalog,
        pair: &Pair,
        rails: impl Iterator<Item = &'f mut (Rail, Found)>,
    ) {
        let (Some(title), Some(next)) = (catalog.get(&pair.before), catalog.get(&pair.next.title))
        else {
            return;
        };
        let vectors = self
            .vectors
            .nearest_to_any(std::slice::from_ref(&pair.before));
        let nothing = HashSet::new();
        let seed = Seed {
            title,
            vectors: &vectors,
            seen: &nothing,
        };
        let read = seed.read(catalog, |title| pair.leaves_open(title));
        for (rail, found) in rails {
            let offered = seed.offer(&read, &rail.nearness);
            if let Some(place) = offered
                .iter()
                .position(|title| copy_of(title) == copy_of(next))
            {
                found.record(place);
            }
        }
    }
}

fn distinct_traits() -> Vec<Traits> {
    let mut distinct: Vec<Traits> = Vec::new();
    for rail in &RAILS {
        if !distinct.contains(&rail.traits) {
            distinct.push(rail.traits);
        }
    }
    distinct
}

#[cfg(test)]
mod tests;
