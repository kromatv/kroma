//! The shape each section of a page is drawn in: its own where the shape says
//! what the section is, and for the others one dealt for the day.

use std::collections::{HashMap, HashSet};

use crate::domain::metadata::Metadata;
use crate::model::{Layout, Section};
use crate::services::reco::rank::{hash, salt};

use super::super::worn::Shapes;
use super::hydrated::metadata_of;

#[cfg(test)]
mod tests;

const DEALT: [(Layout, usize); 5] = [
    (Layout::Stage, 1),
    (Layout::Shelf, 2),
    (Layout::Mosaic, 1),
    (Layout::Lines, 1),
    (Layout::Dense, 1),
];
const RAIL_EVERY: u64 = 3;
const TWO_ROWS: usize = 8;
const FEWEST: usize = 3;
const IN_VIEW: usize = 6;

/// Gives each section its shape. The first section to ask for a shape that says
/// what it is (a rank, a person, the viewer's own list) keeps it. The others go
/// round the shapes that suit their titles, one further each day, and one day in
/// three they are a rail, but for the first of them. A section no shape is left
/// for is a rail too. One that has been on the page that day keeps what it `worn`.
pub(super) fn dress(sections: &mut [Section], whose: (&str, i64), worn: &Shapes) {
    let open = keep_their_own(sections);
    let mut deck = Deck(HashMap::from(DEALT));
    let mut come = Vec::new();
    for &at in &open {
        let section = &mut sections[at];
        match worn.get(&section.id).filter(|shape| **shape == Layout::Rail || deck.0.contains_key(shape)) {
            Some(shape) => deck.deal(section, *shape),
            None => come.push(at),
        }
    }
    for (at, turn) in turns(sections, &open, whose) {
        let shape = next_shapes(sections, at, turn).find(|shape| deck.holds(*shape));
        if let Some(shape) = shape.filter(|_| come.contains(&at)) {
            deck.deal(&mut sections[at], shape);
        }
    }
}

struct Deck(HashMap<Layout, usize>);

impl Deck {
    fn holds(&self, shape: Layout) -> bool {
        self.0.get(&shape).is_some_and(|count| *count > 0)
    }

    fn deal(&mut self, section: &mut Section, shape: Layout) {
        self.0.entry(shape).and_modify(|count| *count = count.saturating_sub(1));
        section.layout = shape;
    }
}

fn turns(sections: &[Section], open: &[usize], (viewer, day): (&str, i64)) -> Vec<(usize, u64)> {
    let today = salt(viewer, day);
    let turn = |at: usize| hash(salt(viewer, 0), &sections[at].id).wrapping_add_signed(day);
    let Some((&first, others)) = open.split_first() else { return Vec::new() };
    let mut turns: Vec<(usize, u64)> = others.iter().map(|at| (*at, turn(*at))).collect();
    turns.retain(|(_, turn)| turn % RAIL_EVERY != 0);
    turns.sort_by_key(|(at, turn)| (turn % RAIL_EVERY, hash(today, &sections[*at].id)));
    turns.insert(0, (first, turn(first)));
    turns
}

fn next_shapes(sections: &[Section], at: usize, turn: u64) -> impl Iterator<Item = Layout> + use<'_> {
    let suited: Vec<Layout> =
        DEALT.iter().map(|(shape, _)| *shape).filter(|shape| suits(&sections[at], *shape)).collect();
    let skipped = turn.checked_rem(suited.len() as u64).unwrap_or_default() as usize;
    let count = suited.len();
    suited.into_iter().cycle().skip(skipped).take(count).filter(move |shape| stands_clear(sections, at, *shape))
}

fn keep_their_own(sections: &mut [Section]) -> Vec<usize> {
    let mut drawn = HashSet::new();
    let mut open = Vec::new();
    for (at, section) in sections.iter_mut().enumerate() {
        let keeps = section.layout == Layout::Wide || (is_telling(section.layout) && drawn.insert(section.layout));
        if !keeps {
            section.layout = Layout::Rail;
            section.lead = None;
            open.push(at);
        }
    }
    open
}

fn is_telling(shape: Layout) -> bool {
    !matches!(
        shape,
        Layout::Rail | Layout::Stage | Layout::Mosaic | Layout::Dense | Layout::Lines
    )
}

fn stands_clear(sections: &[Section], at: usize, shape: Layout) -> bool {
    let around = &sections[at.saturating_sub(1)..sections.len().min(at + 2)];
    !is_tall(shape) || !around.iter().any(|section| is_tall(section.layout))
}

fn is_tall(shape: Layout) -> bool {
    matches!(
        shape,
        Layout::Stage | Layout::Shelf | Layout::Lines | Layout::Spotlight | Layout::Collection
    )
}

fn suits(section: &Section, shape: Layout) -> bool {
    has_room(section, shape) && has_the_art(section, shape)
}

fn has_room(section: &Section, shape: Layout) -> bool {
    let named = section.reason.is_none() || matches!(shape, Layout::Mosaic | Layout::Lines);
    let noted = section.notes.is_empty() || !matches!(shape, Layout::Dense | Layout::Lines);
    let fewest = if shape == Layout::Dense { TWO_ROWS } else { FEWEST };
    named && noted && section.items.len() >= fewest
}

fn has_the_art(section: &Section, shape: Layout) -> bool {
    let wants_words = shape == Layout::Lines;
    let shown = |metadata: &Metadata| {
        let told = metadata.tagline.is_some() || metadata.overview.is_some();
        metadata.backdrop_url.is_some() && (told || !wants_words)
    };
    matches!(shape, Layout::Stage | Layout::Dense)
        || section.items.iter().take(IN_VIEW).all(|title| metadata_of(title).is_some_and(shown))
}
