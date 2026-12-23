use kroma::points::{home_row::Provider, HomeRowAsk};
use kroma::prelude::*;
use kroma::serde_json::{json, Value};
use kroma::testing::{FakeUpstream, Received, TestApp};

use crate::kept::Kept;
use crate::row::FitsYourEvening;
use crate::Tonight;

const MINUTE: i64 = 60_000;

fn app() -> TestApp {
    TestApp::new(Tonight)
        .signed_in(User::fixture())
        .with_core_rows(
            "items",
            json!([
                { "id": "sintel", "title": "Sintel",
                  "kind": "movie", "duration_ms": 15 * MINUTE },
                { "id": "nosferatu", "title": "Nosferatu",
                  "kind": "movie", "duration_ms": 94 * MINUTE },
            ]),
        )
}

fn film(id: &str) -> Value {
    json!({ "slot": "title.actions", "kind": "movie", "id": id })
}

#[kroma::test]
async fn a_kept_film_is_listed_with_who_kept_it() {
    let app = app();

    app.post("/keep", film("sintel")).await.expect(200);
    let kept: Vec<Kept> = app.get("/kept").await.json();

    assert_eq!(kept[0].title, "Sintel");
    assert_eq!(kept[0].kept_by, "ana");
}

#[kroma::test]
async fn nobody_keeps_a_film_without_an_account() {
    let visitor = app().anonymous();

    visitor.post("/keep", film("sintel")).await.expect(401);
}

#[kroma::test]
async fn the_webhook_hears_which_film_was_picked() {
    let house =
        FakeUpstream::new().post("/film", |_: &Received| json!({}));
    let webhook = format!("{}/film", house.url());
    let app = app().with_settings(json!({ "webhook": webhook }));
    app.post("/keep", film("sintel")).await.expect(200);

    app.run_job("tonight.pick").await.unwrap();

    let heard: Value = house.requests()[0].json();
    assert_eq!(heard, json!({ "film": "Sintel" }));
    assert_eq!(app.host().notifications().len(), 1);
}

#[kroma::test]
async fn a_film_leaves_the_list_once_it_was_watched() {
    let app = app();
    app.post("/keep", film("sintel")).await.expect(200);

    let film = json!({ "itemId": "sintel" });
    app.emit("viewing.ended", film).await.unwrap();

    let kept: Vec<Kept> = app.get("/kept").await.json();
    assert!(kept.is_empty());
}

#[kroma::test]
async fn the_home_row_holds_what_fits_the_evening() {
    let app = app().with_settings(json!({ "minutes": 20 }));

    let ask = HomeRowAsk::default();
    let row = FitsYourEvening.rows(app.ctx(), ask).await.unwrap();

    assert_eq!(row.rows[0].ids, ["sintel"]);
}
