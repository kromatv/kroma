//! The layouts a client draws, and the page as a client that draws fewer can
//! show it.

use std::collections::HashSet;

use crate::model::{Layout, Section};

/// The layouts a client says it can draw, beyond a rail.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Accepts {
    pub hero: bool,
    pub spotlight: bool,
    pub collection: bool,
    pub ranked: bool,
    pub wide: bool,
}

const MIN_RAIL: usize = 3;

impl Accepts {
    /// Reads `hero,spotlight,collection,ranked,wide`. A client that names none draws
    /// rails only, which is every client released before layouts existed.
    pub fn parse(raw: Option<&str>) -> Self {
        let named: HashSet<&str> = raw.unwrap_or_default().split(',').map(str::trim).collect();
        Self {
            hero: named.contains("hero"),
            spotlight: named.contains("spotlight"),
            collection: named.contains("collection"),
            ranked: named.contains("ranked"),
            wide: named.contains("wide"),
        }
    }

    fn draws(&self, layout: Layout) -> bool {
        match layout {
            Layout::Rail => true,
            Layout::Hero => self.hero,
            Layout::Spotlight => self.spotlight,
            Layout::Collection => self.collection,
            Layout::Ranked => self.ranked,
            Layout::Wide => self.wide,
        }
    }
}

/// `sections` as a client that draws `accepts` can show them: a layout it does
/// not draw becomes a rail when the row still reads as one, and is left out
/// when it does not (a hero is not a row of five posters).
pub fn adapt(sections: &[Section], accepts: Accepts) -> Vec<Section> {
    sections
        .iter()
        .filter_map(|section| {
            if accepts.draws(section.layout) {
                return Some(section.clone());
            }
            let reads_as_a_rail = matches!(section.layout, Layout::Ranked | Layout::Wide | Layout::Collection)
                && section.items.len() >= MIN_RAIL;
            reads_as_a_rail.then(|| Section {
                layout: Layout::Rail,
                ..section.clone()
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::SectionItem;

    #[test]
    fn a_client_names_the_layouts_it_draws() {
        let all = Accepts::parse(Some("hero, spotlight,collection,ranked,wide"));
        let some = Accepts::parse(Some("ranked,carousel"));

        assert!(all.hero && all.spotlight && all.collection && all.ranked && all.wide);
        assert_eq!(some, Accepts { ranked: true, ..Accepts::default() });
        assert_eq!(Accepts::parse(None), Accepts::default());
    }

    fn drawn(layout: Layout, titles: usize) -> Section {
        let item = SectionItem::Show { show: Box::default() };
        Section { layout, ..Section::rail("row", "Row".into(), None, vec![item; titles]) }
    }

    #[test]
    fn a_layout_a_client_does_not_draw_is_a_rail_from_three_titles_and_a_hero_never_is() {
        let sections = [drawn(Layout::Ranked, 3), drawn(Layout::Wide, 2), drawn(Layout::Hero, 5)];

        let served = adapt(&sections, Accepts::default());

        assert_eq!(served.len(), 1);
        assert_eq!((served[0].layout, served[0].items.len()), (Layout::Rail, 3));
    }
}
