//! The shape each section of a viewer's home wore today. A home is put together
//! again whenever they watch something, and a section that stays on it keeps its
//! shape until the next day's home.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};

use crate::model::{Layout, Section};

pub(super) type Shapes = HashMap<String, Layout>;

#[derive(Default)]
pub(super) struct Worn(Mutex<HashMap<String, (i64, Shapes)>>);

impl Worn {
    /// What the home of `viewer` wore so far on `day`.
    pub(super) fn on(&self, (viewer, day): (&str, i64)) -> Shapes {
        let held = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        held.get(viewer).filter(|(worn_on, _)| *worn_on == day).map(|(_, shapes)| shapes.clone()).unwrap_or_default()
    }

    /// Keeps what `sections` wear, and what those that left the home that day wore.
    pub(super) fn keep(&self, (viewer, day): (&str, i64), sections: &[Section]) {
        let mut shapes = self.on((viewer, day));
        shapes.extend(sections.iter().map(|section| (section.id.clone(), section.layout)));
        let mut held = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        held.insert(viewer.to_string(), (day, shapes));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wearing(id: &str, layout: Layout) -> Section {
        Section { layout, ..Section::rail(id, id.to_string(), None, Vec::new()) }
    }

    #[test]
    fn a_section_that_left_the_home_during_the_day_finds_its_shape_again() {
        let worn = Worn::default();
        worn.keep(("ada", 7), &[wearing("recent", Layout::Dense), wearing("genre:35", Layout::Shelf)]);

        worn.keep(("ada", 7), &[wearing("recent", Layout::Dense)]);

        let both = Shapes::from([("recent".into(), Layout::Dense), ("genre:35".into(), Layout::Shelf)]);
        assert_eq!(worn.on(("ada", 7)), both);
    }

    #[test]
    fn what_a_home_wore_counts_for_its_viewer_and_its_day_alone() {
        let worn = Worn::default();
        worn.keep(("ada", 7), &[wearing("recent", Layout::Dense)]);

        worn.keep(("bob", 7), &[wearing("recent", Layout::Stage)]);
        worn.keep(("ada", 8), &[wearing("for-you", Layout::Mosaic)]);

        assert_eq!(worn.on(("bob", 7)), Shapes::from([("recent".into(), Layout::Stage)]));
        assert_eq!(worn.on(("ada", 8)), Shapes::from([("for-you".into(), Layout::Mosaic)]));
        assert!(worn.on(("ada", 9)).is_empty());
    }
}
