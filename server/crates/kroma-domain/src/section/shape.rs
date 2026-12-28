//! How a home section asks to be drawn, and what it says beside its entries.

use serde::Serialize;

use super::{SectionCard, SectionItem};

/// How a section asks to be drawn. A client names the layouts it draws and is
/// served rails for the others (see `GET /api/home`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Layout {
    /// A row of posters.
    #[default]
    Rail,
    /// A row of landscape cards, each with room for a line under its title.
    Wide,
    /// A row whose order is the point: the entries are numbered.
    Ranked,
    /// One title, given the width of the page.
    Spotlight,
    /// Several titles under one name, given the width of the page.
    Collection,
    /// The few titles the page opens on, one at a time.
    Hero,
    /// Shows that gained episodes, day by day, each with the episode's number.
    Episodes,
    /// One poster at a time, with why it was picked.
    Stage,
    /// What a title the viewer watched leads to, that title beside them.
    Because,
    /// One person's titles along the years.
    Person,
    /// Tiles of several sizes.
    Mosaic,
    /// Small posters, on two rows.
    Dense,
    /// Each title behind its own line, in large type.
    Lines,
    /// Each title with the time it would end.
    Ends,
    /// Boxes on a shelf, seen from the side.
    Shelf,
}

impl Layout {
    pub const ALL: [Layout; 15] = [
        Layout::Rail,
        Layout::Wide,
        Layout::Ranked,
        Layout::Spotlight,
        Layout::Collection,
        Layout::Hero,
        Layout::Episodes,
        Layout::Stage,
        Layout::Because,
        Layout::Person,
        Layout::Mosaic,
        Layout::Dense,
        Layout::Lines,
        Layout::Ends,
        Layout::Shelf,
    ];

    /// The name it goes by in `?layouts=` and in a section.
    pub fn name(self) -> &'static str {
        match self {
            Layout::Rail => "rail",
            Layout::Wide => "wide",
            Layout::Ranked => "ranked",
            Layout::Spotlight => "spotlight",
            Layout::Collection => "collection",
            Layout::Hero => "hero",
            Layout::Episodes => "episodes",
            Layout::Stage => "stage",
            Layout::Because => "because",
            Layout::Person => "person",
            Layout::Mosaic => "mosaic",
            Layout::Dense => "dense",
            Layout::Lines => "lines",
            Layout::Ends => "ends",
            Layout::Shelf => "shelf",
        }
    }

    /// Whether the section still reads as a row of posters: a hero is not a row
    /// of five, and a spotlight has one title.
    pub fn is_a_row(self) -> bool {
        !matches!(self, Layout::Hero | Layout::Spotlight)
    }
}

/// The episodes a show gained: the latest of them, how many, and when.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Arrival {
    pub season: u32,
    pub episode: u32,
    pub count: u32,
    pub at: String,
}

/// Who a section is about.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeadPerson {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tmdb_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub photo: Option<String>,
    /// Whether they made these titles rather than played in them.
    pub directs: bool,
    /// How many of their titles the library holds, seen or not.
    pub held: usize,
    pub seen: usize,
}

/// What a section starts from: a title the viewer watched, or somebody.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Lead {
    Title { entry: SectionItem },
    Person(LeadPerson),
}

/// A [`Lead`] as a card draws it.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum LeadCard {
    Title { entry: SectionCard },
    Person(LeadPerson),
}

impl From<Lead> for LeadCard {
    fn from(lead: Lead) -> Self {
        match lead {
            Lead::Title { entry } => Self::Title {
                entry: SectionCard::from(entry),
            },
            Lead::Person(person) => Self::Person(person),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_layout_is_asked_for_by_the_name_a_section_carries() {
        for layout in Layout::ALL {
            assert_eq!(json!(layout), json!(layout.name()));
        }
    }

    #[test]
    fn only_a_hero_and_a_spotlight_do_not_read_as_a_row() {
        let not_rows: Vec<Layout> = Layout::ALL.into_iter().filter(|layout| !layout.is_a_row()).collect();

        assert_eq!(not_rows, [Layout::Spotlight, Layout::Hero]);
    }
}
