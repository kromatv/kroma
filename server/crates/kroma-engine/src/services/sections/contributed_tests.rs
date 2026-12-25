use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use time::Weekday;

use super::board::Board;
use super::build_home;
use super::context::{Context, PartOfDay};
use super::fixtures::{ids_of, row, seed_many, viewer};
use crate::db::{CuratedRow, NewKidsProfile};
use crate::domain::{LibraryScope, MaturityLevel};
use crate::point::{Point, StubFn};
use crate::services::home_rows::{Catalogs, HomeRows, POINT};
use crate::services::reco::Viewer;
use crate::services::reco::genre::COMEDY;
use crate::state::SharedState;
use crate::test_support;
use kroma_primitives::now_secs;

const PICKS: &str = "tv.x.picks";
const TONIGHT: &str = "module:tv.x.picks:tonight";

type Asked = Arc<Mutex<Vec<Value>>>;

fn picking(ids: Vec<String>, asked: &Asked) -> StubFn {
    let asked = asked.clone();
    Arc::new(move |_, body| {
        asked.lock().unwrap().push(body.clone());
        Some(json!({ "Ok": { "rows": [{
            "id": "tonight",
            "title": { "key": "rows.tonight" },
            "reason": { "key": "rows.why" },
            "ids": ids
        }] } }))
    })
}

fn with_picks(ids: Vec<String>, asked: &Asked) -> SharedState {
    let catalogs: Catalogs = Arc::new(|_| {
        vec![(
            "en".into(),
            r#"{ "rows.tonight": "Tonight", "rows.why": "Picked for your evening." }"#.into(),
        )]
    });
    let point = Point::stubs(POINT, vec![(PICKS, picking(ids, asked))]);
    test_support::test_state_with_service(HomeRows::new(point, catalogs))
}

fn in_english(text: &str) -> HashMap<String, String> {
    HashMap::from([("en".to_string(), text.to_string())])
}

fn curate(state: &SharedState, ids: &[String]) {
    let picked = CuratedRow {
        key: "picked".into(),
        source: "director".into(),
        item_ids: ids.to_vec(),
        titles: in_english("Picked"),
        ..CuratedRow::default()
    };
    crate::db::set_curated(&state.db, &[picked]).unwrap();
}

fn contributed_to(state: &SharedState, user: &str) -> Vec<Vec<String>> {
    let catalog = state.home.catalog.get(state, &state.db);
    let reader = Viewer::read(state, &state.db, &catalog, user, now_secs());
    let ctx = Context {
        month: 6,
        weekday: Weekday::Tuesday,
        part_of_day: PartOfDay::Evening,
        in_progress: Vec::new(),
    };
    let board = Board::new(state, &state.db, "en", &catalog, &reader, &ctx);
    board
        .contributed()
        .into_iter()
        .map(|draft| draft.ids)
        .collect()
}

#[test]
fn a_modules_row_is_laid_right_after_the_curated_ones_in_its_own_words() {
    let asked = Asked::default();
    let ids: Vec<String> = (0..14).map(|n| format!("m{n}")).collect();
    let state = with_picks(ids.clone(), &asked);
    seed_many(&state, "m", 14, &[COMEDY]);
    curate(&state, &ids[6..]);
    let user = viewer(&state, "evening");

    let sections = build_home(&state, &state.db, "en", &user);

    let laid: Vec<&str> = sections.iter().map(|section| section.id.as_str()).collect();
    let curated = laid.iter().position(|id| *id == "curated:picked").unwrap();
    assert_eq!(laid.get(curated + 1), Some(&TONIGHT));
    let tonight = row(&sections, TONIGHT).unwrap();
    assert_eq!(tonight.title, "Tonight");
    assert_eq!(tonight.reason.as_deref(), Some("Picked for your evening."));
    assert!(ids_of(tonight).len() >= 5);
}

#[test]
fn a_modules_row_keeps_only_the_titles_the_catalogue_holds() {
    let asked = Asked::default();
    let named = ["gone", "m0", "m1", "elsewhere", "m2"]
        .map(String::from)
        .to_vec();
    let state = with_picks(named, &asked);
    seed_many(&state, "m", 3, &[COMEDY]);
    let user = viewer(&state, "picky");

    let drafted = contributed_to(&state, &user);

    assert_eq!(drafted, [["m0", "m1", "m2"]]);
}

#[test]
fn the_viewer_and_their_language_are_what_a_module_is_asked_for() {
    let asked = Asked::default();
    let state = with_picks(Vec::new(), &asked);
    let user = viewer(&state, "asking");

    build_home(&state, &state.db, "fr", &user);

    let sent = asked.lock().unwrap().clone();
    assert_eq!(
        sent,
        [json!({ "userId": user, "locale": "fr", "page": "home", "limit": 2 })]
    );
}

#[test]
fn a_kids_profile_asks_no_module() {
    let asked = Asked::default();
    let state = with_picks(Vec::new(), &asked);
    let kid = crate::db::create_kids_profile(
        &state.db,
        &NewKidsProfile {
            username: "kid",
            level: MaturityLevel::Ten,
            libraries: &LibraryScope::All,
        },
    )
    .unwrap();

    build_home(&state, &state.db, "en", &kid.id);

    assert!(asked.lock().unwrap().is_empty());
}

#[test]
fn a_module_the_admin_hid_from_the_home_is_not_asked() {
    let asked = Asked::default();
    let state = with_picks(Vec::new(), &asked);
    let user = viewer(&state, "hiding");
    let hidden = crate::modules::Arrangement {
        order: Vec::new(),
        hidden: vec![PICKS.to_string()],
    };
    crate::modules::set_arrangements(
        &state.settings,
        &state.db,
        &crate::modules::Arrangements::from([(POINT.to_string(), hidden)]),
    );

    let rows = contributed_to(&state, &user);

    assert!(rows.is_empty());
    assert!(asked.lock().unwrap().is_empty());
}
