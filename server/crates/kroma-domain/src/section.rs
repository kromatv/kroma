//! A home-screen section: a titled, ranked rail of entries produced by the
//! section generator (`crate::services::sections`). The client renders these
//! generically it doesn't know what each section *means*, just how to draw a
//! titled row of cards. Adding/retuning sections is therefore a server-only change.

use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::media::{show_card, MediaCard, MediaItem, Show};

mod shape;

pub use shape::{Arrival, Layout, Lead, LeadCard, LeadPerson};

#[derive(Debug, Clone, Serialize)]
pub struct Section {
    // Stable-ish key for list rendering / focus restoration (e.g.
    // `"themed:heist"`, `"for-you"`).
    pub id: String,
    // Localized, ready-to-display heading (the server resolves i18n, so clients
    // stay generic).
    pub title: String,
    // Optional secondary line, e.g. "Parce que vous avez regardé Mad Max".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub layout: Layout,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lead: Option<Lead>,
    #[serde(skip_serializing_if = "HashMap::is_empty")]
    pub notes: HashMap<String, String>,
    #[serde(skip_serializing_if = "HashMap::is_empty")]
    pub arrivals: HashMap<String, Arrival>,
    // The rail's entries — movies *or* shows — already capped and de-duplicated
    // against earlier rows. A `type`-tagged union so the client switches on it
    // (mirrors `SearchHit`): a movie carries a `MediaItem`, a show a `Show`.
    pub items: Vec<SectionItem>,
}

/// One rail entry: a movie/video (a [`MediaItem`]) or a whole show (a [`Show`]).
/// Both are embedded + ranked by the recommender, so a row can mix them.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum SectionItem {
    Movie { item: Box<MediaItem> },
    Show { show: Box<Show> },
}

impl Section {
    /// A plain row of posters with nothing said about its entries.
    pub fn rail(id: &str, title: String, reason: Option<String>, items: Vec<SectionItem>) -> Self {
        Self {
            id: id.to_string(),
            title,
            reason,
            layout: Layout::Rail,
            lead: None,
            notes: HashMap::new(),
            arrivals: HashMap::new(),
            items,
        }
    }

    /// Leaves out the entries `keep` refuses, with what was said of them, and
    /// all of them when it refuses the title the section starts from: its
    /// heading names that title. Whether the section still stands: one that
    /// loses its last entry does not, one built with none does.
    pub fn keep(&mut self, keep: impl Fn(&SectionItem) -> bool) -> bool {
        let bare = self.items.is_empty();
        if matches!(&self.lead, Some(Lead::Title { entry }) if !keep(entry)) {
            self.lead = None;
            self.items.clear();
        }
        self.items.retain(keep);
        let shown: HashSet<&str> = self.items.iter().map(SectionItem::id).collect();
        self.notes.retain(|id, _| shown.contains(id.as_str()));
        self.arrivals.retain(|id, _| shown.contains(id.as_str()));
        bare || !self.items.is_empty()
    }
}

impl SectionItem {
    /// The entry's stable id (item or show id) used for cross-row de-dup.
    pub fn id(&self) -> &str {
        match self {
            SectionItem::Movie { item } => &item.id,
            SectionItem::Show { show } => &show.id,
        }
    }
}

/// A [`Section`] as a grid of posters draws it (`GET /api/home?view=card`): a
/// movie is its [`MediaCard`], a show keeps its shape without cast or crew.
#[derive(Debug, Clone, Serialize)]
pub struct CardSection {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub layout: Layout,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lead: Option<LeadCard>,
    #[serde(skip_serializing_if = "HashMap::is_empty")]
    pub notes: HashMap<String, String>,
    #[serde(skip_serializing_if = "HashMap::is_empty")]
    pub arrivals: HashMap<String, Arrival>,
    pub items: Vec<SectionCard>,
}

/// One [`CardSection`] entry, tagged like [`SectionItem`].
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum SectionCard {
    Movie { item: Box<MediaCard> },
    Show { show: Box<Show> },
}

impl From<SectionItem> for SectionCard {
    fn from(entry: SectionItem) -> Self {
        match entry {
            SectionItem::Movie { item } => Self::Movie {
                item: Box::map(item, MediaCard::from),
            },
            SectionItem::Show { show } => Self::Show {
                show: Box::map(show, show_card),
            },
        }
    }
}

impl From<Section> for CardSection {
    fn from(section: Section) -> Self {
        Self {
            id: section.id,
            title: section.title,
            reason: section.reason,
            layout: section.layout,
            lead: section.lead.map(LeadCard::from),
            notes: section.notes,
            arrivals: section.arrivals,
            items: section.items.into_iter().map(SectionCard::from).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::*;

    const METADATA: &str = r#"{
        "tmdbId": 1, "title": "T", "overview": "O", "genres": ["Crime"],
        "posterUrl": "/p.webp", "tmdbUrl": "x",
        "cast": [{ "name": "Al Pacino" }], "crew": [{ "name": "Michael Mann", "job": "Director" }]
    }"#;

    fn rail() -> Section {
        let metadata: Value = serde_json::from_str(METADATA).unwrap();
        let movie: MediaItem = serde_json::from_value(json!({
            "id": "m1", "title": "Heat", "kind": "movie", "year": 1995, "durationMs": 1,
            "container": "mkv", "subtitles": [], "library": "lib", "addedAt": "t",
            "metadata": metadata,
            "files": [{ "id": "f1", "container": "mkv", "subtitles": [], "probed": true }]
        }))
        .unwrap();
        let show: Show = serde_json::from_value(json!({
            "id": "s1", "title": "Wire", "library": "lib", "seasonCount": 5,
            "episodeCount": 60, "addedAt": "t", "metadata": metadata
        }))
        .unwrap();
        Section {
            id: "for-you".into(),
            title: "Pour vous".into(),
            reason: None,
            layout: Layout::Wide,
            lead: None,
            notes: HashMap::from([("s1".to_string(), "3 nouveaux épisodes".to_string())]),
            arrivals: HashMap::from([(
                "s1".to_string(),
                Arrival {
                    season: 2,
                    episode: 7,
                    count: 3,
                    at: "2026-12-28T20:00:00Z".into(),
                },
            )]),
            items: vec![
                SectionItem::Movie {
                    item: Box::new(movie),
                },
                SectionItem::Show {
                    show: Box::new(show),
                },
            ],
        }
    }

    #[test]
    fn a_card_rail_keeps_what_a_poster_draws_of_both_kinds() {
        let section = rail();

        let cards = serde_json::to_value(CardSection::from(section)).unwrap();

        assert_eq!(cards["items"][0]["type"], json!("movie"));
        assert_eq!(cards["items"][0]["item"]["metadata"]["posterUrl"], json!("/p.webp"));
        assert_eq!(cards["items"][1]["show"]["seasonCount"], json!(5));
        assert_eq!(cards["items"][1]["show"]["metadata"]["genres"], json!(["Crime"]));
    }

    #[test]
    fn a_card_rail_keeps_how_it_is_drawn_and_what_is_said_of_its_entries() {
        let section = rail();

        let cards = serde_json::to_value(CardSection::from(section)).unwrap();

        assert_eq!(cards["layout"], json!("wide"));
        assert_eq!(cards["notes"]["s1"], json!("3 nouveaux épisodes"));
        assert_eq!(
            cards["arrivals"]["s1"],
            json!({ "season": 2, "episode": 7, "count": 3, "at": "2026-12-28T20:00:00Z" })
        );
    }

    #[test]
    fn a_section_that_starts_from_a_title_sends_its_card_and_empties_when_it_is_refused() {
        let mut because = rail();
        because.lead = Some(Lead::Title {
            entry: because.items[0].clone(),
        });
        let mut hidden = because.clone();

        because.keep(|_| true);
        hidden.keep(|entry| entry.id() != "m1");

        assert_eq!(because.lead.as_ref().and_then(Lead::title), Some("m1"));
        let lead = serde_json::to_value(CardSection::from(because)).unwrap()["lead"].clone();
        assert_eq!((&lead["type"], &lead["entry"]["type"]), (&json!("title"), &json!("movie")));
        assert_eq!(lead["entry"]["item"].get("files"), None);
        assert!(hidden.lead.is_none() && hidden.items.is_empty());
    }

    #[test]
    fn a_section_about_someone_keeps_them_whatever_titles_are_left_out() {
        let mut person = rail();
        person.lead = Some(Lead::Person(LeadPerson {
            name: "Michael Mann".into(),
            tmdb_id: Some(638),
            photo: None,
            directs: true,
            held: 4,
            seen: 2,
        }));

        person.keep(|_| false);

        assert_eq!(person.lead.as_ref().and_then(Lead::title), None);
        let lead = serde_json::to_value(CardSection::from(person)).unwrap()["lead"].clone();
        assert_eq!(
            lead,
            json!({ "type": "person", "name": "Michael Mann", "tmdbId": 638, "directs": true, "held": 4, "seen": 2 })
        );
    }

    #[test]
    fn a_section_that_loses_its_last_entry_no_longer_stands_and_one_built_with_none_does() {
        let bare = Section::rail("my-list", String::new(), None, Vec::new());
        let mut sections = vec![rail(), rail(), bare];

        sections.retain_mut(|section| section.keep(|entry| entry.id() == "m1"));
        let one_left = sections.len();
        sections.retain_mut(|section| section.keep(|_| false));

        assert_eq!(one_left, 3);
        assert_eq!(sections.iter().map(|section| section.id.as_str()).collect::<Vec<_>>(), ["my-list"]);
    }

    #[test]
    fn an_entry_left_out_takes_what_was_said_of_it_along() {
        let mut without_the_show = rail();
        let mut without_the_film = rail();

        without_the_show.keep(|entry| entry.id() != "s1");
        without_the_film.keep(|entry| entry.id() != "m1");

        let shown = |section: &Section| section.items.iter().map(|e| e.id().to_string()).collect::<Vec<_>>();
        assert_eq!(shown(&without_the_show), ["m1"]);
        assert!(without_the_show.notes.is_empty() && without_the_show.arrivals.is_empty());
        assert_eq!(shown(&without_the_film), ["s1"]);
        assert!(without_the_film.notes.contains_key("s1") && without_the_film.arrivals.contains_key("s1"));
    }

    #[test]
    fn a_plain_rail_says_it_is_one_and_carries_no_empty_notes() {
        let plain = Section::rail("recent", "Récents".into(), None, Vec::new());

        let wire = serde_json::to_value(plain).unwrap();

        assert_eq!(wire["layout"], json!("rail"));
        for unsaid in ["lead", "notes", "arrivals"] {
            assert_eq!(wire.get(unsaid), None, "{unsaid}");
        }
    }

    #[test]
    fn a_card_rail_drops_files_and_credits_from_both_kinds() {
        let section = rail();

        let cards = serde_json::to_value(CardSection::from(section)).unwrap();

        let movie = &cards["items"][0]["item"];
        let show = &cards["items"][1]["show"];
        assert_eq!(movie.get("files"), None);
        for entry in [movie, show] {
            assert_eq!(entry["metadata"].get("cast"), None, "{entry}");
            assert_eq!(entry["metadata"].get("crew"), None, "{entry}");
        }
    }
}
