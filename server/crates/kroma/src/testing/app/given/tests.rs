use serde_json::json;

use super::*;
use crate::testing::{Declared, StubHost};

struct Notes;

impl Module for Notes {
    fn jobs(&self) -> Jobs {
        Jobs::new().cron("notes.count", "0 4 * * *", count)
    }

    fn events(&self) -> Events {
        Events::new().on("viewing.ended", ended)
    }
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Settings {
    limit: i64,
    title: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Ended {
    r#type: String,
    item_id: String,
}

async fn count(ctx: Ctx) -> Result {
    let titles: Vec<String> = ctx
        .db()
        .all("SELECT title FROM items ORDER BY title", ())
        .await?;
    ctx.publish(crate::host::Event::new(titles.join("+"), json!({})));
    Ok(())
}

async fn ended(ctx: Ctx, event: Ended) -> Result {
    if event.item_id.is_empty() {
        return Err(Error::bad_request("item.missing"));
    }
    let heard = format!("{} {}", event.r#type, event.item_id);
    ctx.publish(crate::host::Event::new(heard, json!({})));
    Ok(())
}

fn app() -> TestApp {
    let manifest = json!({
        "id": "tv.acme.notes",
        "name": "Notes",
        "version": "0.1.0",
        "config": [
            { "key": "limit", "label": "Limit", "type": "number", "default": "10" },
            { "key": "title", "label": "Title", "type": "string" }
        ],
        "storage": { "core": { "read": ["items.id", "items.title"] } }
    });
    let manifest = serde_json::from_value(manifest).expect("a valid manifest");
    let host = StubHost::with_db("kroma-given");
    TestApp::declared(Notes, host, Some(Declared::of(manifest)))
}

#[crate::test]
async fn settings_start_at_their_defaults_and_hold_what_was_saved() {
    let untouched: Settings = app().ctx().settings().await.unwrap();
    let saved = app().with_settings(json!({ "title": "Tonight" }));
    let settings: Settings = saved.ctx().settings().await.unwrap();

    assert_eq!((untouched.limit, untouched.title), (10, None));
    assert_eq!(
        (settings.limit, settings.title.as_deref()),
        (10, Some("Tonight"))
    );
}

#[crate::test]
async fn settings_that_do_not_fit_the_struct_are_an_error() {
    let read = app().ctx().settings::<Vec<String>>().await;

    assert!(format!("{:?}", read.unwrap_err()).contains("do not fit"));
}

#[crate::test]
#[should_panic(expected = "has no setting `limits`")]
async fn a_setting_the_manifest_lacks_cannot_be_saved() {
    drop(app().with_settings(json!({ "limits": 3 })));
}

#[crate::test]
#[should_panic(expected = "are an object")]
async fn settings_are_given_as_an_object() {
    drop(app().with_settings(3));
}

#[crate::test]
async fn a_job_reads_the_core_rows_a_test_gave_it() {
    let app = app().with_core_rows("items", json!([{ "id": "heat", "title": "Heat" }]));
    let app = app.with_core_rows("items", json!([{ "title": "Dune" }]));

    app.run_job("notes.count").await.unwrap();

    assert_eq!(app.host().topics(), ["Dune+Heat"]);
}

#[crate::test]
#[should_panic(expected = "may not read `items.kind`")]
async fn a_core_column_the_manifest_lacks_is_refused() {
    drop(app().with_core_rows("items", json!([{ "kind": "movie" }])));
}

#[crate::test]
async fn a_module_with_no_manifest_takes_the_columns_it_is_given() {
    let app = TestApp::new(Notes).with_core_rows("items", json!([{ "title": "Heat" }]));

    app.run_job("notes.count").await.unwrap();

    assert_eq!(app.host().topics(), ["Heat"]);
}

#[crate::test]
#[should_panic(expected = "items could not be filled")]
async fn a_column_a_table_does_not_have_fails_naming_the_table() {
    let app = TestApp::new(Notes).with_core_rows("items", json!([{ "title": "Heat" }]));

    drop(app.with_core_rows("items", json!([{ "kind": "movie" }])));
}

#[crate::test]
async fn a_job_the_module_lacks_fails_naming_the_ones_it_has() {
    let failed = app().run_job("notes.prune").await.unwrap_err();

    assert!(format!("{failed:?}").contains(r#"no job notes.prune, only ["notes.count"]"#));
}

#[crate::test]
async fn an_event_reaches_its_handler_whole() {
    let app = app();

    app.emit("viewing.ended", json!({ "itemId": "heat" }))
        .await
        .unwrap();

    assert_eq!(app.host().topics(), ["viewing.ended heat"]);
}

#[crate::test]
async fn an_event_handler_that_fails_fails_the_test() {
    let failed = app()
        .emit("viewing.ended", json!({ "itemId": "" }))
        .await
        .unwrap_err();

    assert_eq!(failed.status(), StatusCode::BAD_REQUEST);
}

#[crate::test]
#[should_panic(expected = "does not listen to viewing.started")]
async fn an_event_the_module_does_not_listen_to_is_refused() {
    drop(app().emit("viewing.started", json!({})).await);
}
