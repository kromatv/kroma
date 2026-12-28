//! Which sections keep the shape they ask for.

use std::collections::HashSet;

use crate::model::{Layout, Section};

/// Leaves each shape to the first section that asks for it: a later one is a
/// rail, so a page never shows the same shape twice.
pub(super) fn draw_each_shape_once(sections: &mut [Section]) {
    let mut drawn = HashSet::new();
    for section in sections {
        let plain = matches!(section.layout, Layout::Rail | Layout::Wide);
        if !plain && !drawn.insert(section.layout) {
            section.layout = Layout::Rail;
            section.lead = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn drawn(id: &str, layout: Layout) -> Section {
        Section {
            layout,
            ..Section::rail(id, id.to_string(), None, Vec::new())
        }
    }

    #[test]
    fn a_page_draws_a_shape_once_and_the_rows_that_ask_for_it_again_as_rails() {
        let mut sections = vec![
            drawn("strip", Layout::Wide),
            drawn("themed:christmas", Layout::Collection),
            drawn("genre:35", Layout::Mosaic),
            drawn("curated:nolan", Layout::Collection),
            drawn("genre:18", Layout::Mosaic),
            drawn("another", Layout::Wide),
        ];

        draw_each_shape_once(&mut sections);

        let layouts: Vec<Layout> = sections.iter().map(|section| section.layout).collect();
        assert_eq!(
            layouts,
            [Layout::Wide, Layout::Collection, Layout::Mosaic, Layout::Rail, Layout::Rail, Layout::Wide]
        );
    }
}
