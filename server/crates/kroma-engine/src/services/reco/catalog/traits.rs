use crate::db::TitleFacts;

use super::super::genre;
use super::{person_key, Feature, RawTitle};

const LEADS: usize = 3;

/// How much each kind of feature counts in a title, before its rarity. A kind
/// at `0.0` is left out of every title.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Traits {
    pub genre: f32,
    pub director: f32,
    /// Each of the first three billed.
    pub lead: f32,
    /// Each of the others billed.
    pub support: f32,
    pub decade: f32,
    /// Whether the title is a film or a show.
    pub form: f32,
    /// All of a title's keywords together, shared out between them.
    pub keywords: f32,
    pub collection: f32,
    /// Each of the first two studios or networks.
    pub studio: f32,
}

impl Traits {
    /// What the home ranks with.
    pub const HOME: Self = Self {
        genre: 1.0,
        director: 0.9,
        lead: 0.7,
        support: 0.35,
        decade: 0.25,
        form: 0.2,
        keywords: 0.0,
        collection: 0.0,
        studio: 0.0,
    };

    /// What two titles are held side by side with. A saga is left out: what
    /// is offered beside a title already leads with it.
    pub const BESIDE: Self = Self {
        keywords: 0.8,
        studio: 0.3,
        ..Self::HOME
    };

    pub(super) fn of(&self, facts: &TitleFacts) -> RawTitle {
        let mut raw = Raw { traits: *self, features: Vec::new() };
        let genres = raw.genres(facts);
        raw.people(facts);
        raw.kinds(facts);
        raw.themes(facts);
        let mut features = raw.features;
        features.sort_by(|a, b| a.0.cmp(&b.0));
        features.dedup_by(|a, b| a.0 == b.0);
        (genres, features)
    }
}

struct Raw {
    traits: Traits,
    features: Vec<(Feature, f32)>,
}

impl Raw {
    fn add(&mut self, feature: Feature, weight: f32) {
        if weight > 0.0 {
            self.features.push((feature, weight));
        }
    }

    fn genres(&mut self, facts: &TitleFacts) -> Vec<u32> {
        let mut ids = facts.genre_ids.clone();
        if ids.is_empty() {
            for name in &facts.genre_names {
                match genre::id_of_name(name) {
                    Some(id) => ids.push(id),
                    None => self.add(Feature::NamedGenre(name.trim().to_lowercase()), self.traits.genre),
                }
            }
        }
        let genres = genre::canonical(&ids);
        for id in &genres {
            self.add(Feature::Genre(*id), self.traits.genre);
        }
        genres
    }

    fn people(&mut self, facts: &TitleFacts) {
        for name in &facts.directors {
            self.add(Feature::Director(person_key(name)), self.traits.director);
        }
        for (billing, name) in facts.cast.iter().enumerate() {
            let weight = if billing < LEADS { self.traits.lead } else { self.traits.support };
            self.add(Feature::Cast(person_key(name)), weight);
        }
    }

    fn kinds(&mut self, facts: &TitleFacts) {
        if let Some(year) = facts.year {
            self.add(Feature::Decade(year / 10 * 10), self.traits.decade);
        }
        self.add(Feature::Show(facts.show), self.traits.form);
    }

    fn themes(&mut self, facts: &TitleFacts) {
        if let Some(id) = facts.collection {
            self.add(Feature::Collection(id), self.traits.collection);
        }
        let each = self.traits.keywords / (facts.keywords.len() as f32).sqrt();
        for keyword in &facts.keywords {
            self.add(Feature::Keyword(keyword.trim().to_lowercase()), each);
        }
        for studio in &facts.studios {
            self.add(Feature::Studio(person_key(studio)), self.traits.studio);
        }
    }
}
