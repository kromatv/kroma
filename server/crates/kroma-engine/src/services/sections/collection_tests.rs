use std::collections::HashMap;

use time::Weekday;

use super::board::Board;
use super::context::{Context, PartOfDay};
use super::fixtures::{film, row, seed, seed_many, viewer, Film};
use super::{adapt, build_home, Accepts};
use crate::db::CuratedRow;
use crate::model::Layout;
use crate::services::reco::genre::{COMEDY, FAMILY};
use crate::services::reco::Viewer;
use crate::test_support;
use kroma_primitives::now_secs;

fn in_english(text: &str) -> HashMap<String, String> {
    HashMap::from([("en".to_string(), text.to_string())])
}

#[test]
fn the_season_is_drawn_as_a_collection_and_says_what_it_holds() {
    let state = test_support::test_state();
    for n in 0..7 {
        let id = format!("xmas{n}");
        seed(&state, Film { overview: "A family saves Christmas with Santa Claus.", ..film(&id, &[FAMILY, COMEDY]) });
    }
    seed_many(&state, "family", 8, &[FAMILY, COMEDY]);
    state.search.reindex_from_db(&state.db).unwrap();
    let user = viewer(&state, "noel");
    let catalog = state.home.catalog.get(&state, &state.db);
    let reader = Viewer::read(&state, &state.db, &catalog, &user, now_secs());
    let ctx = Context {
        month: 12,
        weekday: Weekday::Saturday,
        part_of_day: PartOfDay::Afternoon,
        in_progress: Vec::new(),
    };
    let board = Board::new(&state, &state.db, "en", &catalog, &reader, &ctx);

    let themed = board.themes();

    let christmas = themed.iter().find(|d| d.id == "themed:christmas").expect("a christmas row");
    assert_eq!(christmas.layout, Layout::Collection);
    assert!(christmas.reason.as_deref().is_some_and(|line| line.contains("Christmas")));
    let others: Vec<&Layout> = themed.iter().filter(|d| d.id != "themed:christmas").map(|d| &d.layout).collect();
    assert!(!others.is_empty() && others.iter().all(|layout| **layout == Layout::Rail));
}

#[test]
fn a_curated_collection_is_drawn_as_one_only_for_a_client_that_asks() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let nolan = CuratedRow {
        key: "nolan".into(),
        source: "director".into(),
        item_ids: (6..14).map(|n| format!("m{n}")).collect(),
        titles: in_english("Christopher Nolan"),
        reasons: in_english("The films and series by Christopher Nolan in your library."),
        ..CuratedRow::default()
    };
    crate::db::set_curated(&state.db, &[nolan]).unwrap();
    let user = viewer(&state, "fan");

    let sections = build_home(&state, &state.db, "en", &user);
    let drawn = adapt(&sections, &Accepts::parse(Some("hero,spotlight,collection,ranked,wide")));
    let older = adapt(&sections, &Accepts::parse(Some("hero,spotlight,ranked,wide")));

    let collection = row(&drawn, "curated:nolan").expect("the collection");
    assert_eq!(collection.layout, Layout::Collection);
    assert_eq!(collection.title, "Christopher Nolan");
    assert!(collection.reason.as_deref().is_some_and(|line| line.contains("Nolan")));
    assert_eq!(row(&older, "curated:nolan").unwrap().layout, Layout::Rail);
}
