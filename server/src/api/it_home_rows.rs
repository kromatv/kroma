use std::sync::Arc;

use kroma_engine::point::Point;
use kroma_engine::services::home_rows::POINT;
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, demo_library_ids, grant_libraries, hold_at, installed_module, raw, seed_session,
    test_app_with_home_rows,
};
use crate::model::{Kind, MaturityLevel, Permission};
use crate::services::demo::demo_data;

const PICKS: &str = "tv.x.picks";
const TONIGHT: &str = "module:tv.x.picks:tonight";
const EN: &str = r#"{ "rows.tonight": "Tonight", "rows.why": "{count} picked for {who}" }"#;
const FR: &str = r#"{ "rows.tonight": "Ce soir" }"#;

fn every_demo_title() -> Vec<String> {
    let data = demo_data();
    let films = data
        .items
        .into_iter()
        .filter(|item| item.kind == Kind::Movie);
    let shows = data.shows.into_iter().map(|show| show.id);
    films.map(|item| item.id).chain(shows).collect()
}

fn picking_every_title() -> TestApp {
    let answer = json!({ "Ok": { "rows": [{
        "id": "tonight",
        "title": { "key": "rows.tonight" },
        "reason": { "key": "rows.why", "params": { "count": 8, "who": "you" } },
        "ids": every_demo_title()
    }] } });
    let t = test_app_with_home_rows(Point::stubs(
        POINT,
        vec![(PICKS, Arc::new(move |_, _| Some(answer.clone())))],
    ));
    installed_module(&t, PICKS, "");
    let locales = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(PICKS)
        .join("locales");
    std::fs::create_dir_all(&locales).unwrap();
    std::fs::write(locales.join("en.json"), EN).unwrap();
    std::fs::write(locales.join("fr.json"), FR).unwrap();
    t
}

async fn home_of(t: &TestApp, token: &str, language: &str) -> Value {
    let headers = [("accept-language", language)];
    let (_, _, home) = raw(&t.app, "GET", "/api/home", Some(token), None, &headers).await;
    home
}

fn tonight(home: &Value) -> Option<&Value> {
    home.as_array()?
        .iter()
        .find(|section| section["id"] == TONIGHT)
}

fn films_in(row: Option<&Value>) -> Vec<&Value> {
    row.and_then(|row| row["items"].as_array())
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.get("item"))
        .collect()
}

#[tokio::test]
async fn a_modules_row_reaches_the_home_in_the_viewers_language() {
    let t = picking_every_title();

    let home = home_of(&t, &t.token, "fr").await;

    let row = tonight(&home).expect("the module's row");
    assert_eq!(row["title"], "Ce soir");
    assert_eq!(row["reason"], "8 picked for you");
    assert!(row["items"].as_array().unwrap().len() >= 5);
}

#[tokio::test]
async fn a_modules_row_holds_no_title_of_a_library_the_viewer_may_not_see() {
    let t = picking_every_title();
    let (viewer_id, viewer) = seed_session(&t.state, "v@test.dev", "v", &[Permission::Playback]);
    let (_movies_lib, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);

    let owners = home_of(&t, &t.token, "en").await;
    let viewers = home_of(&t, &viewer, "en").await;

    assert!(!films_in(tonight(&owners)).is_empty());
    assert!(films_in(tonight(&viewers)).is_empty());
}

#[tokio::test]
async fn a_modules_row_holds_no_title_above_the_viewers_ceiling() {
    let t = picking_every_title();
    let (viewer_id, viewer) =
        seed_session(&t.state, "kid@test.dev", "kid", &[Permission::Playback]);
    hold_at(&t.state.db, &viewer_id, MaturityLevel::Ten);

    let owners = home_of(&t, &t.token, "en").await;
    let viewers = home_of(&t, &viewer, "en").await;

    assert!(!films_in(tonight(&owners)).is_empty());
    assert!(films_in(tonight(&viewers)).is_empty());
}
