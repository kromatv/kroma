use kroma::prelude::Module;
use kroma::testing::TestApp;
use kroma::User;
use serde_json::{json, Value};

use super::test_support::{admin, row, seed, stored, with_definition, with_yaml, DEFINITION};
use crate::admin::{definition_store, KIND_BUILTIN, SYNC_JOB};
use crate::store::SyncRecord;
use crate::IndexersModule;

mod engine_kind;

#[test]
fn every_route_requires_the_settings_permission() {
    let table = IndexersModule.routes().api().unwrap();

    let requires: Vec<Option<&str>> = table.routes.iter().map(|r| r.requires.as_deref()).collect();

    assert_eq!(requires, [Some("settings.manage"); 7]);
}

#[kroma::test]
async fn an_account_without_the_settings_permission_is_refused() {
    let app = TestApp::new(IndexersModule).signed_in(User::fixture());

    let listed = app.get("/indexers").await;

    assert_eq!(listed.status().as_u16(), 403);
}

#[kroma::test]
async fn listing_shows_rows_without_their_secrets() {
    let app = admin();
    seed(&app, &row("a", "torznab"));

    let body: Value = app.get("/indexers").await.expect(200).json();

    assert_eq!(body["indexers"][0]["id"], "a");
    assert_eq!(body["indexers"][0]["hasApiKey"], true);
    assert_eq!(
        body["indexers"][0]["configuredSettings"],
        json!(["password", "username"])
    );
    assert!(!body.to_string().contains("SECRET"));
}

#[kroma::test]
async fn creating_a_torznab_indexer_stores_a_trimmed_row() {
    let app = admin();

    let body: Value = app
        .post(
            "/indexers",
            json!({ "name": "  Jack  ", "url": " http://jackett.example/api ", "apiKey": " k " }),
        )
        .await
        .expect(200)
        .json();

    assert_eq!(body["name"], "Jack");
    let stored = stored(&app, body["id"].as_str().unwrap());
    assert_eq!(stored.url, "http://jackett.example/api");
    assert_eq!(stored.api_key, "k");
    assert_eq!(stored.categories, vec![2000, 5000]);
    assert!(stored.enabled);
}

#[kroma::test]
async fn creating_a_torznab_indexer_without_a_url_is_refused() {
    let app = admin();

    let created = app.post("/indexers", json!({ "name": "Jack" })).await;

    assert_eq!(created.status().as_u16(), 400);
}

#[kroma::test]
async fn creating_a_builtin_indexer_takes_its_link_and_name_from_the_definition() {
    let app = with_definition(admin());

    let body: Value = app
        .post(
            "/indexers",
            json!({ "kind": "builtin", "definitionId": "demo", "settings": { "username": "ana" } }),
        )
        .await
        .expect(200)
        .json();

    assert_eq!(body["kind"], KIND_BUILTIN);
    assert_eq!(body["name"], "Demo Tracker");
    assert_eq!(body["url"], "http://127.0.0.1:1/");
    assert_eq!(body["configuredSettings"], json!(["username"]));
}

#[kroma::test]
async fn creating_a_builtin_indexer_lets_the_admin_override_the_link_and_name() {
    let app = with_definition(admin());

    let body: Value = app
        .post(
            "/indexers",
            json!({
                "kind": "builtin",
                "definitionId": "demo",
                "name": "Mine",
                "url": "http://mirror.example/",
                "enabled": false,
                "priority": 7,
                "categories": [5000],
            }),
        )
        .await
        .json();

    assert_eq!(body["name"], "Mine");
    assert_eq!(body["url"], "http://mirror.example/");
    assert_eq!(body["enabled"], false);
    assert_eq!(body["priority"], 7);
    assert_eq!(body["categories"], json!([5000]));
}

#[kroma::test]
async fn creating_a_builtin_indexer_needs_a_known_definition() {
    let app = admin();

    let missing = app.post("/indexers", json!({ "kind": "builtin" })).await;
    let unknown = app
        .post("/indexers", json!({ "kind": "builtin", "definitionId": "../etc" }))
        .await;

    assert_eq!(missing.status().as_u16(), 400);
    assert_eq!(unknown.status().as_u16(), 400);
}

#[kroma::test]
async fn updating_an_indexer_changes_only_the_given_fields() {
    let app = admin();
    seed(&app, &row("a", "torznab"));

    let body: Value = app
        .put("/indexers/a", json!({ "name": " Renamed ", "priority": 3 }))
        .await
        .expect(200)
        .json();

    assert_eq!(body["name"], "Renamed");
    assert_eq!(body["priority"], 3);
    assert_eq!(body["url"], "http://127.0.0.1:1/");
}

#[kroma::test]
async fn updating_settings_clears_an_empty_field_but_never_a_stored_password() {
    let app = with_definition(admin());
    seed(&app, &row("b", KIND_BUILTIN));

    app.put(
        "/indexers/b",
        json!({ "settings": { "password": "", "username": "", "sort": "added" } }),
    )
    .await
    .expect(200);

    let settings: Value = serde_json::from_str(&stored(&app, "b").settings).unwrap();
    assert_eq!(
        settings,
        json!({ "username": "", "password": "hunter2", "sort": "added" })
    );
}

#[kroma::test]
async fn updating_an_indexer_that_is_gone_is_not_found() {
    let app = admin();

    let plain = app.put("/indexers/ghost", json!({ "name": "x" })).await;
    let merge = app
        .put("/indexers/ghost", json!({ "settings": { "a": "b" } }))
        .await;

    assert_eq!(plain.status().as_u16(), 404);
    assert_eq!(merge.status().as_u16(), 404);
}

#[kroma::test]
async fn removing_an_indexer_deletes_it_once() {
    let app = admin();
    seed(&app, &row("a", "torznab"));
    seed(&app, &row("b", "torznab"));

    let first: Value = app.delete("/indexers/a").await.expect(200).json();
    let second = app.delete("/indexers/a").await;

    assert_eq!(first["indexers"][0]["id"], "b");
    assert_eq!(first["indexers"].as_array().unwrap().len(), 1);
    assert_eq!(second.status().as_u16(), 404);
}

#[kroma::test]
async fn testing_an_indexer_that_is_gone_is_not_found() {
    let app = admin();

    let tested = app.post("/indexers/ghost/test", json!({})).await;

    assert_eq!(tested.status().as_u16(), 404);
}

#[kroma::test]
async fn testing_a_torznab_indexer_nobody_answers_for_reports_the_failure() {
    let app = admin();
    seed(&app, &row("a", "torznab"));

    let body: Value = app
        .post("/indexers/a/test", json!({}))
        .await
        .expect(200)
        .json();

    assert_eq!(body["ok"], false);
    assert_eq!(body["supportsTmdb"], false);
    assert!(body["error"].as_str().is_some_and(|e| !e.is_empty()));
}

#[kroma::test]
async fn testing_a_builtin_indexer_whose_site_does_not_answer_its_login_reports_the_failure() {
    let login = "login: {method: post, path: /login, inputs: {user: ana}}\n";
    let app = with_yaml(admin(), &format!("{DEFINITION}{login}"));
    seed(&app, &row("silent", KIND_BUILTIN));

    let body: Value = app.post("/indexers/silent/test", json!({})).await.json();

    assert_eq!(body["ok"], false);
}

#[kroma::test]
async fn an_indexer_that_finds_films_by_their_tmdb_id_says_so() {
    let modes = "search: [q]\n    movie-search: [q, tmdbid]";
    let app = with_yaml(admin(), &DEFINITION.replace("search: [q]", modes));
    seed(&app, &row("by-tmdb", KIND_BUILTIN));

    let body: Value = app.post("/indexers/by-tmdb/test", json!({})).await.json();

    assert_eq!(body["supportsTmdb"], true);
}

#[kroma::test]
async fn testing_a_builtin_indexer_that_needs_no_login_reports_success() {
    let app = with_definition(admin());
    seed(&app, &row("open", KIND_BUILTIN));

    let body: Value = app
        .post("/indexers/open/test", json!({}))
        .await
        .expect(200)
        .json();

    assert_eq!(body["ok"], true);
    assert_eq!(body["serverTitle"], "Demo Tracker");
    assert_eq!(body["supportsTmdb"], false);
}

#[kroma::test]
async fn the_definition_catalog_is_empty_until_synced_then_lists_the_cache() {
    let app = admin();

    let before: Value = app.get("/indexers/definitions").await.json();
    let app = with_definition(app);
    let after: Value = app.get("/indexers/definitions").await.json();

    assert_eq!(before["synced"], false);
    assert_eq!(after["synced"], true);
    assert_eq!(after["definitions"][0]["id"], "demo");
    assert_eq!(after["definitions"][0]["name"], "Demo Tracker");
    assert_eq!(after["definitions"][0]["language"], "fr-FR");
}

#[kroma::test]
async fn opening_the_page_or_the_picker_on_an_empty_catalog_asks_for_one_sync() {
    let app = admin();

    app.get("/indexers").await.expect(200);
    app.get("/indexers/definitions").await.expect(200);

    assert_eq!(app.host().jobs(), vec![(SYNC_JOB, "catalog-empty")]);
}

#[kroma::test]
async fn a_catalog_already_on_disk_asks_for_no_sync() {
    let app = with_definition(admin());

    app.get("/indexers").await.expect(200);
    app.get("/indexers/definitions").await.expect(200);

    assert!(app.host().jobs().is_empty());
}

#[kroma::test]
async fn the_catalog_says_when_it_was_last_synced_and_why_the_last_sync_failed() {
    let app = with_definition(admin());
    definition_store(app.host()).write_record(&SyncRecord {
        attempted_at_ms: Some(2_000),
        synced_at_ms: Some(1_000),
        failure: Some("download definitions: 404".into()),
    });

    let body: Value = app.get("/indexers/definitions").await.json();

    assert_eq!(body["syncedAt"], 1_000);
    assert_eq!(body["failedAt"], 2_000);
    assert_eq!(body["failure"], "download definitions: 404");
}

#[kroma::test]
async fn a_definition_detail_carries_its_settings_form() {
    let app = with_definition(admin());

    let body: Value = app
        .get("/indexers/definitions/demo")
        .await
        .expect(200)
        .json();

    assert_eq!(body["settings"][0]["name"], "username");
    assert_eq!(body["settings"][0]["label"], "Login");
    assert_eq!(body["settings"][1]["label"], "password");
    assert_eq!(
        body["settings"][2]["options"],
        json!([
            { "value": "seeders", "label": "Seeders" },
            { "value": "added", "label": "Date added" },
        ])
    );
}

#[kroma::test]
async fn a_definition_nobody_has_is_not_found() {
    let app = admin();

    let detail = app.get("/indexers/definitions/nope").await;

    assert_eq!(detail.status().as_u16(), 404);
}
