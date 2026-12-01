use anyhow::Result;
use kroma_http::Response;

use super::{get, keep_connections, send, Ask};
use crate::testing::serve_json;

fn answered_on_the_kept_connection(ask: &Ask<'_>) -> Option<Result<Response>> {
    Some(Ok(Response {
        status: 200,
        headers: Vec::new(),
        body: format!("{} {}", ask.purpose, ask.url).into_bytes(),
    }))
}

fn left_to_fetch(_: &Ask<'_>) -> Option<Result<Response>> {
    None
}

fn ask<'a>(url: &'a str, query: &'a [(&'a str, String)]) -> Ask<'a> {
    Ask {
        purpose: "metadata",
        url,
        headers: &[],
        query,
        max_time_secs: 5,
    }
}

#[test]
fn a_kept_transport_answers_the_lookup_itself() {
    let query = [("language", "fr-FR".to_string())];

    let response = send(
        Some(answered_on_the_kept_connection),
        &ask("https://tmdb.test/3/movie/603", &query),
    );

    assert_eq!(
        response.unwrap().text(),
        "metadata https://tmdb.test/3/movie/603"
    );
}

#[test]
fn a_lookup_the_kept_transport_declines_goes_through_fetch_with_its_query() {
    let (base, seen) = serve_json(|_| (200, serde_json::json!({ "id": 603 })));
    let url = format!("{base}/movie/603");
    let query = [
        ("api_key", "k".to_string()),
        ("language", "fr-FR".to_string()),
    ];

    let response = send(Some(left_to_fetch), &ask(&url, &query)).unwrap();

    assert_eq!(response.status, 200);
    assert_eq!(
        seen.lock().unwrap().as_slice(),
        ["/movie/603?api_key=k&language=fr-FR"]
    );
}

#[test]
fn with_no_kept_transport_every_lookup_goes_through_fetch() {
    let (base, seen) = serve_json(|_| (404, serde_json::json!({ "status_code": 34 })));
    let url = format!("{base}/person/1");

    let response = send(None, &ask(&url, &[])).unwrap();

    assert_eq!(response.status, 404);
    assert_eq!(seen.lock().unwrap().len(), 1);
}

#[test]
fn an_installed_transport_that_declines_leaves_every_lookup_to_fetch() {
    let (base, seen) = serve_json(|_| (200, serde_json::json!({ "id": 1 })));
    let url = format!("{base}/person/1");
    keep_connections(left_to_fetch);

    let response = get(&ask(&url, &[])).unwrap();

    assert_eq!(response.status, 200);
    assert_eq!(seen.lock().unwrap().as_slice(), ["/person/1"]);
}
