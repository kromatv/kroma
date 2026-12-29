//! What a title is made of, by number: two titles of one catalogue are held
//! against each other without a name being read.

use std::collections::HashMap;

use super::{Feature, Kind};

#[derive(Debug, Clone, Copy)]
struct Term {
    place: u32,
    kind: Kind,
    weight: f32,
}

/// The features of one title, in the order of their places.
#[derive(Debug, Clone, Default)]
pub(super) struct Terms {
    listed: Vec<Term>,
    held: [f32; Kind::COUNT],
}

/// How alike two titles are, 1.0 for twins and 0.0 for strangers: as a whole,
/// and apart for each [`Kind`], 0.0 where one of them has nothing of it.
#[derive(Debug, Clone, Copy)]
pub struct Likeness {
    pub whole: f32,
    pub by_kind: [f32; Kind::COUNT],
}

impl Terms {
    pub(super) fn of(features: &[(Feature, f32)], places: &HashMap<&Feature, u32>) -> Self {
        let mut held = [0.0; Kind::COUNT];
        let listed = features.iter().map(|(feature, weight)| {
            let (place, kind) = (places[feature], feature.kind());
            held[kind as usize] += weight * weight;
            Term { place, kind, weight: *weight }
        });
        Self { listed: listed.collect(), held }
    }

    pub(super) fn likeness(&self, other: &Self) -> Likeness {
        let (mut whole, mut by_kind) = (0.0, [0.0; Kind::COUNT]);
        for (term, weight) in self.shared(other) {
            whole += weight;
            by_kind[term.kind as usize] += weight;
        }
        for (kind, alike) in by_kind.iter_mut().enumerate() {
            *alike /= (self.held[kind] * other.held[kind]).sqrt().max(f32::MIN_POSITIVE);
        }
        Likeness { whole, by_kind }
    }

    // Both titles hold their features in order, so one walk meets them all.
    fn shared<'t>(&'t self, other: &'t Self) -> impl Iterator<Item = (&'t Term, f32)> {
        let mut theirs = other.listed.iter().peekable();
        self.listed.iter().filter_map(move |mine| {
            while theirs.next_if(|one| one.place < mine.place).is_some() {}
            let same = theirs.next_if(|one| one.place == mine.place)?;
            Some((mine, mine.weight * same.weight))
        })
    }
}

/// The place of each of `features` once they are in order.
pub(super) fn places<'f>(features: impl Iterator<Item = &'f Feature>) -> HashMap<&'f Feature, u32> {
    let mut ordered: Vec<&Feature> = features.collect();
    ordered.sort();
    ordered.into_iter().zip(0..).collect()
}
