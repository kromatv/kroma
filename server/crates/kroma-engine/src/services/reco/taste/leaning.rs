use std::collections::HashMap;

use super::super::catalog::{Feature, Kind, Title};

/// What some titles have in common, as weights over the catalogue's features.
#[derive(Debug, Default)]
pub struct Leaning {
    features: HashMap<Feature, f32>,
    norm: f32,
}

impl Leaning {
    /// The leaning of `titles`, each counting for its weight, or against it
    /// when that is below zero.
    pub fn of<'a>(titles: impl IntoIterator<Item = (&'a Title, f32)>) -> Self {
        let mut features: HashMap<Feature, f32> = HashMap::new();
        for (title, weight) in titles {
            for (feature, value) in &title.features {
                *features.entry(feature.clone()).or_default() += weight * value;
            }
        }
        let norm = features.values().map(|w| w * w).sum::<f32>().sqrt();
        Self { features, norm }
    }

    pub fn is_blank(&self) -> bool {
        self.norm == 0.0
    }

    pub fn weight(&self, feature: &Feature) -> f32 {
        self.features.get(feature).copied().unwrap_or(0.0)
    }

    pub fn features(&self) -> impl Iterator<Item = (&Feature, f32)> {
        self.features
            .iter()
            .map(|(feature, weight)| (feature, *weight))
    }

    /// How well a title fits, on -1..1: the cosine between the two. 0 for
    /// every title while the leaning is blank.
    pub fn fit(&self, title: &Title) -> f32 {
        if self.is_blank() {
            return 0.0;
        }
        let dot: f32 = title
            .features
            .iter()
            .map(|(feature, value)| value * self.weight(feature))
            .sum();
        dot / self.norm
    }

    /// [`Self::fit`] in the share each kind of feature has of it: their sum is
    /// the whole.
    pub fn fit_by_kind(&self, title: &Title) -> [f32; Kind::COUNT] {
        let mut fits = [0.0; Kind::COUNT];
        if !self.is_blank() {
            for (feature, value) in &title.features {
                fits[feature.kind() as usize] += value * self.weight(feature) / self.norm;
            }
        }
        fits
    }
}
