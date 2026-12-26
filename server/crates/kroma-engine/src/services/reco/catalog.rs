//! The catalogue as the recommender ranks it: each title as a weighted set of
//! features, rare ones counting for more than common ones.

use std::collections::HashMap;

use crate::db::TitleFacts;

mod traits;

pub use traits::Traits;

/// One thing a title is: a genre, somebody in it, somebody behind it, its
/// decade, whether it is a show, a theme, its saga and who made it.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Feature {
    Genre(u32),
    /// A genre the provider has no id for, by its stored name.
    NamedGenre(String),
    Cast(String),
    Director(String),
    Decade(u32),
    Show(bool),
    Keyword(String),
    Collection(u64),
    Studio(String),
}

/// The kinds of [`Feature`] a taste can be read apart by, each its place in
/// what [`super::Taste::by_kind`] answers.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Genre,
    Cast,
    Director,
    Decade,
    Form,
    Theme,
    Studio,
}

impl Kind {
    pub const COUNT: usize = 7;
}

impl Feature {
    /// A saga is a theme like another.
    pub fn kind(&self) -> Kind {
        match self {
            Self::Genre(_) | Self::NamedGenre(_) => Kind::Genre,
            Self::Cast(_) => Kind::Cast,
            Self::Director(_) => Kind::Director,
            Self::Decade(_) => Kind::Decade,
            Self::Show(_) => Kind::Form,
            Self::Keyword(_) | Self::Collection(_) => Kind::Theme,
            Self::Studio(_) => Kind::Studio,
        }
    }
}

#[derive(Debug, Clone)]
pub struct Title {
    pub facts: TitleFacts,
    pub genres: Vec<u32>,
    /// Unit-length, so a dot product between two titles is a cosine, and in
    /// the order of the features.
    pub features: Vec<(Feature, f32)>,
}

impl Title {
    pub fn has_genre(&self, id: u32) -> bool {
        self.genres.contains(&id)
    }

    pub fn weight_of(&self, feature: &Feature) -> f32 {
        self.features
            .iter()
            .find(|(f, _)| f == feature)
            .map_or(0.0, |(_, w)| *w)
    }

    /// Cosine of the two titles' features: 1.0 for twins, 0.0 for strangers.
    pub fn resemblance(&self, other: &Title) -> f32 {
        self.shared(other).map(|(_, weight)| weight).sum()
    }

    /// [`Self::resemblance`] read apart for each [`Kind`]: the cosine of what
    /// the two titles have of that kind, 0.0 where one of them has nothing.
    pub fn resemblance_by_kind(&self, other: &Title) -> [f32; Kind::COUNT] {
        let mut alike = [0.0; Kind::COUNT];
        for (feature, weight) in self.shared(other) {
            alike[feature.kind() as usize] += weight;
        }
        let (mine, theirs) = (self.held_by_kind(), other.held_by_kind());
        std::array::from_fn(|k| alike[k] / (mine[k] * theirs[k]).sqrt().max(f32::MIN_POSITIVE))
    }

    // Both titles hold their features in order, so one walk meets them all.
    fn shared<'t>(&'t self, other: &'t Title) -> impl Iterator<Item = (&'t Feature, f32)> {
        let mut theirs = other.features.iter().peekable();
        self.features.iter().filter_map(move |(feature, weight)| {
            while theirs.next_if(|(other, _)| other < feature).is_some() {}
            theirs
                .next_if(|(other, _)| other == feature)
                .map(|(_, other)| (feature, weight * other))
        })
    }

    fn held_by_kind(&self) -> [f32; Kind::COUNT] {
        let mut held = [0.0; Kind::COUNT];
        for (feature, weight) in &self.features {
            held[feature.kind() as usize] += weight * weight;
        }
        held
    }
}

#[derive(Debug, Default)]
pub struct Catalog {
    pub titles: Vec<Title>,
    by_id: HashMap<String, usize>,
    by_provider: HashMap<(bool, u64), usize>,
}

impl Catalog {
    /// The catalogue as the home ranks it.
    pub fn build(facts: Vec<TitleFacts>) -> Self {
        Self::build_with(facts, &Traits::HOME)
    }

    /// The catalogue with each kind of feature weighed by `traits`.
    pub fn build_with(facts: Vec<TitleFacts>, traits: &Traits) -> Self {
        let raw: Vec<RawTitle> = facts.iter().map(|title| traits.of(title)).collect();
        let rarity = rarity(&raw, facts.len());
        let titles: Vec<Title> = facts
            .into_iter()
            .zip(raw)
            .map(|(facts, (genres, features))| Title {
                facts,
                genres,
                features: unit(
                    features
                        .into_iter()
                        .map(|(feature, weight)| {
                            let rare = rarity.get(&feature).copied().unwrap_or(1.0);
                            (feature, weight * rare)
                        })
                        .collect(),
                ),
            })
            .collect();
        Self::index(titles)
    }

    fn index(titles: Vec<Title>) -> Self {
        let by_id = titles
            .iter()
            .enumerate()
            .map(|(index, title)| (title.facts.id.clone(), index))
            .collect();
        let mut by_provider = HashMap::new();
        for (index, title) in titles.iter().enumerate() {
            if let Some(tmdb) = title.facts.tmdb_id {
                by_provider.entry((title.facts.show, tmdb)).or_insert(index);
            }
        }
        Self {
            titles,
            by_id,
            by_provider,
        }
    }

    /// The library's title for a provider id, when it holds one.
    pub fn by_provider(&self, show: bool, tmdb_id: u64) -> Option<&Title> {
        self.by_provider
            .get(&(show, tmdb_id))
            .map(|index| &self.titles[*index])
    }

    pub fn get(&self, id: &str) -> Option<&Title> {
        self.by_id.get(id).map(|index| &self.titles[*index])
    }

    pub fn is_empty(&self) -> bool {
        self.titles.is_empty()
    }
}

type RawTitle = (Vec<u32>, Vec<(Feature, f32)>);

fn rarity(raw: &[RawTitle], total: usize) -> HashMap<Feature, f32> {
    let mut seen_in: HashMap<&Feature, usize> = HashMap::new();
    for (feature, _) in raw.iter().flat_map(|(_, features)| features) {
        *seen_in.entry(feature).or_default() += 1;
    }
    let total = total as f32;
    seen_in
        .into_iter()
        .map(|(feature, count)| (feature.clone(), (1.0 + total / count as f32).ln()))
        .collect()
}

/// How a credited name is keyed, so two spellings of one casing fold together.
pub fn person_key(name: &str) -> String {
    name.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

pub(super) fn unit(mut features: Vec<(Feature, f32)>) -> Vec<(Feature, f32)> {
    let norm = features.iter().map(|(_, w)| w * w).sum::<f32>().sqrt();
    for (_, weight) in &mut features {
        *weight /= norm.max(f32::MIN_POSITIVE);
    }
    features
}

#[cfg(test)]
pub(crate) mod test_support;
#[cfg(test)]
mod tests;
