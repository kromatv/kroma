use kroma::serde_json::{json, Value};
use kroma::testing::TestApp;

use crate::Week;

fn app(films: Value) -> TestApp {
    TestApp::new(Week).with_core_rows("items", films)
}

fn film(title: &str, added_at: &str) -> Value {
    json!({ "title": title, "kind": "movie", "added_at": added_at })
}

#[kroma::test]
async fn everyone_hears_how_many_films_are_new() {
    let app = app(json!([
        film("Sintel", "2999-01-02T10:00:00Z"),
        film("Charge", "2999-01-01T10:00:00Z"),
        film("Nosferatu", "1922-03-04T10:00:00Z"),
    ]));

    app.run_job("week.new-films").await.unwrap();

    let sent = app.host().notifications();
    assert_eq!(sent.len(), 1);
    assert_eq!(sent[0].1.params["count"], "2");
    assert_eq!(sent[0].1.params["title"], "Sintel");
}

#[kroma::test]
async fn a_week_with_nothing_new_stays_quiet() {
    let app = app(json!([film("Nosferatu", "1922-03-04T10:00:00Z")]));

    app.run_job("week.new-films").await.unwrap();

    assert!(app.host().notifications().is_empty());
}
