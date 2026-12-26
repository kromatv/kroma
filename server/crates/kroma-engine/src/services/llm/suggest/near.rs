//! The titles the model chooses among, each under the number it answers with.

use anyhow::Result;
use serde_json::Value;

use crate::db::TitleFacts;
use crate::services::recommend;
use crate::state::SharedState;

const LISTED: usize = 60;
const LEAD: usize = 8;

/// The titles of the library near one title, in the order the model reads them.
pub(super) struct Near(Vec<TitleFacts>);

impl Near {
    /// The titles nearest to `id`, less the first few: "More like this" opens
    /// with those. A library too small to spare them keeps `least` titles.
    pub(super) fn to(state: &SharedState, id: &str, least: usize) -> Result<Self> {
        let mut titles = recommend::nearest(state, id, LEAD + LISTED)?;
        titles.drain(..LEAD.min(titles.len().saturating_sub(least)));
        Ok(Self(titles))
    }

    pub(super) fn len(&self) -> usize {
        self.0.len()
    }

    pub(super) fn listed(&self) -> String {
        let lines = self.0.iter().zip(1..);
        lines
            .map(|(title, number)| format!("{number}. {}\n", described(title)))
            .collect()
    }

    /// The ids behind the numbers of an answer, each once. One that is on no
    /// line is left out.
    pub(super) fn chosen(&self, numbers: &[Value]) -> Vec<String> {
        let mut ids: Vec<String> = Vec::new();
        for title in numbers
            .iter()
            .filter_map(|number| self.0.get(place(number)?))
        {
            if !ids.contains(&title.id) {
                ids.push(title.id.clone());
            }
        }
        ids
    }
}

fn place(number: &Value) -> Option<usize> {
    let number = number
        .as_u64()
        .or_else(|| number.as_str()?.trim().parse().ok())?;
    usize::try_from(number).ok()?.checked_sub(1)
}

fn described(title: &TitleFacts) -> String {
    let year = title
        .year
        .map(|year| format!(" ({year})"))
        .unwrap_or_default();
    let known = [
        if title.show { "series" } else { "film" }.to_string(),
        title.genre_names.join(", "),
        some_of(&title.directors, 1),
        some_of(&title.cast, 2),
    ];
    let known: Vec<String> = known.into_iter().filter(|part| !part.is_empty()).collect();
    format!("{}{year}: {}", title.title, known.join("; "))
}

fn some_of(names: &[String], most: usize) -> String {
    names[..names.len().min(most)].join(", ")
}
