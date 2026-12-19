use std::io::Read;

use axum::http::{StatusCode, header};
use serde_json::Value;

use crate::api::test_support::{
    TestApp, demo_item_id, fetch, hold_at, rate_item, seed_session, test_app,
};
use crate::model::{MaturityLevel, Permission};

const LIST: &str = "/api/movies?view=card";

fn gunzipped(bytes: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    flate2::read::GzDecoder::new(bytes)
        .read_to_end(&mut out)
        .unwrap();
    out
}

fn unbrotlied(bytes: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    brotli::Decompressor::new(bytes, 4096)
        .read_to_end(&mut out)
        .unwrap();
    out
}

async fn as_it_is(t: &TestApp, token: &str) -> Vec<u8> {
    let accepting = [("accept-encoding", "identity")];
    let (_, _, json) = fetch(&t.app, LIST, Some(token), &accepting).await;
    json.to_vec()
}

#[tokio::test]
async fn the_whole_film_list_comes_in_brotli_and_unpacks_to_the_json_itself() {
    let t = test_app();
    let json = as_it_is(&t, &t.token).await;

    let browser = [("accept-encoding", "gzip, deflate, br")];
    let (status, headers, body) = fetch(&t.app, LIST, Some(&t.token), &browser).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_ENCODING], "br");
    assert_eq!(headers[header::CONTENT_TYPE], "application/json");
    assert_eq!(unbrotlied(&body), json);
    assert!(
        serde_json::from_slice::<Value>(&json)
            .unwrap()
            .as_array()
            .is_some_and(|cards| !cards.is_empty())
    );
}

#[tokio::test]
async fn a_client_offering_only_gzip_gets_the_list_in_gzip() {
    let t = test_app();
    let json = as_it_is(&t, &t.token).await;

    let accepting = [("accept-encoding", "gzip")];
    let (_, headers, body) = fetch(&t.app, LIST, Some(&t.token), &accepting).await;

    assert_eq!(headers[header::CONTENT_ENCODING], "gzip");
    assert_eq!(gunzipped(&body), json);
}

#[tokio::test]
async fn every_form_of_the_list_says_it_varies_with_what_the_caller_accepts() {
    let t = test_app();

    let mut varies = Vec::new();
    for offered in ["identity", "gzip", "br"] {
        let accepting = [("accept-encoding", offered)];
        let (_, headers, _) = fetch(&t.app, LIST, Some(&t.token), &accepting).await;
        varies.push(headers[header::VARY].to_str().unwrap().to_ascii_lowercase());
    }

    assert!(
        varies.iter().all(|vary| vary.contains("accept-encoding")),
        "{varies:?}"
    );
}

#[tokio::test]
async fn a_revisit_holding_the_tag_of_the_compressed_list_is_answered_without_a_body() {
    let t = test_app();
    let accepting = [("accept-encoding", "br")];
    let (_, first, _) = fetch(&t.app, LIST, Some(&t.token), &accepting).await;
    let tag = first[header::ETAG].to_str().unwrap().to_string();

    let revisit = [("accept-encoding", "br"), ("if-none-match", tag.as_str())];
    let (status, headers, body) = fetch(&t.app, LIST, Some(&t.token), &revisit).await;

    assert_eq!(status, StatusCode::NOT_MODIFIED);
    assert!(body.is_empty());
    assert!(headers.get(header::CONTENT_ENCODING).is_none());
}

#[tokio::test]
async fn a_profile_held_to_a_ceiling_still_gets_its_own_cards_compressed() {
    let t = test_app();
    let (kid_id, kid) = seed_session(&t.state, "kid@test.dev", "kid", &[Permission::Playback]);
    hold_at(&t.state.db, &kid_id, MaturityLevel::Seven);
    rate_item(&t.state.db, &demo_item_id("Spirited Away"), &[("US", "G")]);
    let whole: Value = serde_json::from_slice(&as_it_is(&t, &t.token).await).unwrap();

    let accepting = [("accept-encoding", "br")];
    let (_, headers, body) = fetch(&t.app, LIST, Some(&kid), &accepting).await;
    let kept: Value = serde_json::from_slice(&unbrotlied(&body)).unwrap();

    assert_eq!(headers[header::CONTENT_ENCODING], "br");
    let kept = kept.as_array().unwrap();
    assert!(!kept.is_empty() && kept.len() < whole.as_array().unwrap().len());
}
