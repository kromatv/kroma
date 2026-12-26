//! The order of the rows of a page, learnt from the kinds of row that held what
//! viewers went on to finish. A kind stands where it was written until there is
//! enough to say it does better or worse than its place.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::rank::swayed;

/// The kinds of row a home opens on, always and in this order.
pub const LEADS: [&str; 3] = ["hero", "new-episodes", "for-you"];

const REACHED: f64 = 5.0;
const SWAY: f32 = 0.3;

/// How much of a page's visitors get as far as its row `slot`, the first being
/// `0` and reached by all of them.
pub fn reached(slot: usize) -> f64 {
    REACHED / (REACHED + slot as f64)
}

/// The kind of row a section is: `genre` for `genre:35`.
pub fn kind_of(section: &str) -> &str {
    section.split(':').next().unwrap_or(section)
}

/// The rows a viewer would have found on a page, in their order: the kind of
/// each and whether it held the title they went on to finish.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    pub viewer: String,
    pub rows: Vec<(String, bool)>,
}

/// How often each kind of row held what was finished next, in the household
/// and for each viewer.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct RowOrder {
    hold: f64,
    usual: f64,
    household: Kinds,
    viewers: BTreeMap<String, Kinds>,
}

type Kinds = BTreeMap<String, Tally>;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
struct Tally {
    found: f64,
    held: f64,
}

impl Tally {
    fn count(&mut self, held: bool) {
        self.found += 1.0;
        self.held += f64::from(u8::from(held));
    }

    fn share(&self) -> f64 {
        self.held / self.found
    }

    fn rate(self, (usual, hold): (f64, f64)) -> f64 {
        (self.held + hold * usual) / (self.found + hold)
    }
}

impl RowOrder {
    /// The order `pages` make, each kind of row held to what its place on the
    /// page brings as if `hold` pages had said so.
    pub fn learn(pages: &[Found], hold: f64) -> Self {
        let mut order = Self {
            hold,
            ..Self::default()
        };
        let (mut held, mut reach) = (0.0, 0.0);
        for page in pages {
            let theirs = order.viewers.entry(page.viewer.clone()).or_default();
            for (slot, (kind, holds)) in page.rows.iter().enumerate() {
                reach += reached(slot);
                held += f64::from(u8::from(*holds));
                for kinds in [&mut order.household, &mut *theirs] {
                    kinds.entry(kind.clone()).or_default().count(*holds);
                }
            }
        }
        order.usual = if reach > 0.0 { held / reach } else { 0.0 };
        order
    }

    /// The same order, every viewer's rows laid as the household's are.
    pub fn for_all_alike(&self) -> Self {
        Self {
            viewers: BTreeMap::new(),
            ..self.clone()
        }
    }

    /// `rows` in the order that would have held the most for `viewer`, swayed
    /// from one day to the next by `salt`, and no two of one `kind` in a row
    /// while another is left.
    pub fn arrange<T>(
        &self,
        (viewer, salt): (&str, u64),
        rows: Vec<T>,
        kind: impl Fn(&T) -> &str,
    ) -> Vec<T> {
        let mut left: Vec<(f64, T)> = rows
            .into_iter()
            .enumerate()
            .map(|(slot, row)| {
                let of = kind_of(kind(&row));
                let sway = f64::from(swayed(1.0, SWAY, (salt, of)));
                (sway * self.worth(viewer, (slot, of)), row)
            })
            .collect();
        left.sort_by(|a, b| b.0.total_cmp(&a.0));
        let mut laid: Vec<T> = Vec::with_capacity(left.len());
        while !left.is_empty() {
            let last = laid.last().map(|row| kind_of(kind(row)));
            let next = left
                .iter()
                .position(|(_, row)| last != Some(kind_of(kind(row))))
                .unwrap_or(0);
            laid.push(left.remove(next).1);
        }
        laid
    }

    /// What was learnt of every kind of row of the household, as the line a job
    /// logs, the kind that held the most first.
    pub fn line(&self) -> String {
        let mut kinds: Vec<(&String, &Tally)> = self.household.iter().collect();
        kinds.sort_by(|(_, a), (_, b)| b.share().total_cmp(&a.share()));
        let told: Vec<String> = kinds
            .iter()
            .map(|(kind, tally)| format!("{kind} {} of {}", tally.held, tally.found))
            .collect();
        format!(
            "How many times each kind of row held at its head what was finished next: {}.",
            told.join(", ")
        )
    }

    fn worth(&self, viewer: &str, (slot, kind): (usize, &str)) -> f64 {
        let tally = |kinds: &Kinds| kinds.get(kind).copied().unwrap_or_default();
        let placed = self.usual * reached(slot);
        let household = tally(&self.household).rate((placed, self.hold));
        self.viewers.get(viewer).map_or(household, |theirs| {
            tally(theirs).rate((household, self.hold))
        })
    }
}

#[cfg(test)]
mod tests;
