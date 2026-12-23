use kroma::prelude::*;
use kroma::serde_json::{json, Value};
use kroma::testing::{FakeUpstream, Received, TestApp};

use crate::kept::Kept;
use crate::settings::Settings;
use crate::{evening, row, Tonight};

const FILMS: &str = "
    CREATE TABLE items (id TEXT, title TEXT, kind TEXT, duration_ms INTEGER);
    INSERT INTO items VALUES
        ('sintel', 'Sintel', 'movie', 15 * 60000),
        ('heat', 'Heat', 'movie', 170 * 60000);
";

async fn app() -> TestApp {
    let app = TestApp::new(Tonight).signed_in(User::fixture());
    let library = app.ctx().db();
    library.run(|db| Ok(db.execute_batch(FILMS)?)).await.unwrap();
    app
}

fn film(id: &str) -> Value {
    json!({ "slot": "title.actions", "kind": "movie", "id": id })
}

#[kroma::test]
async fn a_kept_film_is_listed_with_who_kept_it() {
    let app = app().await;

    app.post("/keep", film("sintel")).await.expect(200);
    let kept: Vec<Kept> = app.get("/kept").await.json();

    assert_eq!(kept[0].title, "Sintel");
    assert_eq!(kept[0].kept_by, "ana");
}

#[kroma::test]
async fn nobody_keeps_a_film_without_an_account() {
    let visitor = app().await.anonymous();

    visitor.post("/keep", film("sintel")).await.expect(401);
}

#[kroma::test]
async fn the_webhook_hears_which_film_was_picked() {
    let app = app().await;
    app.post("/keep", film("sintel")).await.expect(200);
    let house =
        FakeUpstream::new().post("/film", |_: &Received| json!({}));
    let settings = Settings {
        webhook: Some(format!("{}/film", house.url())),
        ..Settings::default()
    };

    evening::pick_with(app.ctx(), settings).await.unwrap();

    let heard: Value = house.requests()[0].json();
    assert_eq!(heard, json!({ "film": "Sintel" }));
    assert_eq!(app.host().notifications().len(), 1);
}

#[kroma::test]
async fn the_home_row_holds_what_fits_the_evening() {
    let app = app().await;

    let films = row::shorter_than(&app.ctx(), 110).await.unwrap();

    assert_eq!(films, ["sintel"]);
}
