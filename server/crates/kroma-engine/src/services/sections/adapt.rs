//! The layouts a client draws, and the page as a client that draws fewer can
//! show it.

use std::collections::{HashMap, HashSet};

use crate::model::{Layout, Section};

/// The layouts a client says it can draw, beyond a rail.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Accepts(HashSet<Layout>);

const MIN_RAIL: usize = 3;

impl Accepts {
    /// Reads `hero,spotlight,ranked`, the names of [`Layout`]. A client that
    /// names none draws rails only, which is every client released before
    /// layouts existed.
    pub fn parse(raw: Option<&str>) -> Self {
        let named: HashSet<&str> = raw.unwrap_or_default().split(',').map(str::trim).collect();
        Self(Layout::ALL.into_iter().filter(|layout| named.contains(layout.name())).collect())
    }

    fn draws(&self, layout: Layout) -> bool {
        layout == Layout::Rail || self.0.contains(&layout)
    }

    /// New episodes were a wide rail before they had a shape of their own.
    fn instead_of(&self, layout: Layout) -> Layout {
        if layout == Layout::Episodes && self.draws(Layout::Wide) {
            return Layout::Wide;
        }
        Layout::Rail
    }
}

/// `sections` as a client that draws `accepts` can show them: a layout it does
/// not draw becomes the plainer one it does when the row still reads as one,
/// and is left out when it does not (a hero is not a row of five posters).
pub fn adapt(sections: &[Section], accepts: &Accepts) -> Vec<Section> {
    sections
        .iter()
        .filter_map(|section| {
            if accepts.draws(section.layout) {
                return Some(section.clone());
            }
            let plainer = accepts.instead_of(section.layout);
            let reads = plainer == Layout::Wide || section.items.len() >= fewest(section.layout);
            (section.layout.is_a_row() && reads).then(|| drawn_as(plainer, section))
        })
        .collect()
}

/// How many titles a row needs to be drawn plainer than it asked: one that says
/// something a rail does not say needs more than one that was always a rail.
fn fewest(layout: Layout) -> usize {
    match layout {
        Layout::Ranked | Layout::Wide | Layout::Collection | Layout::Episodes => MIN_RAIL,
        _ => 1,
    }
}

fn drawn_as(layout: Layout, section: &Section) -> Section {
    Section {
        layout,
        lead: None,
        arrivals: HashMap::new(),
        ..section.clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::SectionItem;

    #[test]
    fn a_client_names_the_layouts_it_draws() {
        let every = Layout::ALL.map(Layout::name).join(", ");
        let all = Accepts::parse(Some(&every));
        let some = Accepts::parse(Some("ranked,carousel"));

        assert!(Layout::ALL.into_iter().all(|layout| all.draws(layout)));
        assert_eq!(some, Accepts(HashSet::from([Layout::Ranked])));
        assert_eq!(Accepts::parse(None), Accepts::default());
    }

    fn drawn(layout: Layout, titles: usize) -> Section {
        let item = SectionItem::Show { show: Box::default() };
        Section { layout, ..Section::rail("row", "Row".into(), None, vec![item; titles]) }
    }

    #[test]
    fn a_layout_a_client_does_not_draw_is_a_rail_from_three_titles_and_a_hero_never_is() {
        let sections = [drawn(Layout::Ranked, 3), drawn(Layout::Wide, 2), drawn(Layout::Hero, 5)];

        let served = adapt(&sections, &Accepts::default());

        assert_eq!(served.len(), 1);
        assert_eq!((served[0].layout, served[0].items.len()), (Layout::Rail, 3));
    }

    #[test]
    fn the_row_of_one_show_that_gained_an_episode_is_a_wide_rail_or_nothing_to_an_older_client() {
        let sections = [drawn(Layout::Episodes, 1)];

        let wide = adapt(&sections, &Accepts::parse(Some("wide")));

        assert_eq!(wide[0].layout, Layout::Wide);
        assert!(adapt(&sections, &Accepts::default()).is_empty());
    }

    #[test]
    fn a_shelf_of_two_titles_is_still_a_rail_to_an_older_client() {
        let served = adapt(&[drawn(Layout::Shelf, 2)], &Accepts::default());

        assert_eq!((served[0].layout, served[0].items.len()), (Layout::Rail, 2));
    }
}
