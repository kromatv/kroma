//! How a value is put on 0..1, so that signals read on scales of their own can
//! be weighed together.

use super::catalog::Title;

const MANY_VOTES: f32 = 30_000.0;

/// The lowest of `values` and how far above it the highest is, `None` when
/// they do not differ.
pub fn span(values: impl Iterator<Item = f32>) -> Option<(f32, f32)> {
    let (low, high) = values.fold((f32::MAX, f32::MIN), |(l, h), v| (l.min(v), h.max(v)));
    (high - low > f32::EPSILON).then_some((low, high - low))
}

/// `values` from 0 for the lowest to 1 for the highest, an absent one where
/// the others are on average. All 0 when they do not differ.
pub fn stretched(values: impl Iterator<Item = Option<f32>>) -> Vec<f32> {
    let values: Vec<Option<f32>> = values.collect();
    let told = || values.iter().flatten().copied();
    let Some((low, spread)) = span(told()) else {
        return vec![0.0; values.len()];
    };
    let middle = told().sum::<f32>() / told().count() as f32;
    values
        .iter()
        .map(|value| (value.unwrap_or(middle) - low) / spread)
        .collect()
}

/// How many people rated the title, from 0 for nobody to 1 for 30,000 or more.
pub fn fame(title: &Title) -> f32 {
    let votes = title.facts.votes.unwrap_or(0) as f32;
    (votes.ln_1p() / MANY_VOTES.ln_1p()).min(1.0)
}

#[cfg(test)]
mod tests;
