use serde_json::{json, Value};

use super::super::test_support::{admin, stored};
use crate::admin::KIND_TORZNAB;

#[kroma::test]
async fn a_row_saved_with_no_kind_is_a_torznab_one() {
    let app = admin();

    let body: Value = app
        .post(
            "/indexers",
            json!({ "name": "Jack", "url": "http://jackett.example/api" }),
        )
        .await
        .expect(200)
        .json();

    assert_eq!(body["kind"], KIND_TORZNAB);
    assert_eq!(
        stored(&app, body["id"].as_str().unwrap()).kind,
        KIND_TORZNAB
    );
}

#[kroma::test]
async fn an_engine_another_module_contributes_keeps_its_kind_and_its_fields() {
    let app = admin();

    let body: Value = app
        .post(
            "/indexers",
            json!({
                "kind": " tamilmv ",
                "name": " 1TamilMV ",
                "url": " https://www.1tamilmv.example/ ",
                "apiKey": " k ",
                "categories": [2000],
            }),
        )
        .await
        .expect(200)
        .json();

    assert_eq!(body["kind"], "tamilmv");
    let stored = stored(&app, body["id"].as_str().unwrap());
    assert_eq!(stored.name, "1TamilMV");
    assert_eq!(stored.url, "https://www.1tamilmv.example/");
    assert_eq!(stored.api_key, "k");
    assert_eq!(stored.categories, vec![2000]);
    assert_eq!(stored.definition_id, None);
}

#[kroma::test]
async fn an_engine_row_needs_no_url() {
    let app = admin();

    let body: Value = app
        .post(
            "/indexers",
            json!({ "kind": "tamilmv", "name": "1TamilMV" }),
        )
        .await
        .expect(200)
        .json();

    assert_eq!(stored(&app, body["id"].as_str().unwrap()).url, "");
}

#[kroma::test]
async fn an_engine_row_without_a_name_is_refused() {
    let app = admin();

    let created = app
        .post("/indexers", json!({ "kind": "tamilmv", "name": "  " }))
        .await;

    assert_eq!(created.status().as_u16(), 400);
}

#[kroma::test]
async fn a_padded_builtin_kind_still_asks_for_its_definition() {
    let app = admin();

    let created = app
        .post("/indexers", json!({ "kind": " builtin ", "name": "X" }))
        .await;

    assert_eq!(created.status().as_u16(), 400);
}
