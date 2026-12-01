mod conformance;

use kroma::axum::http::StatusCode;
use kroma::serde_json::{Value, json};
use kroma::testing::{FakeUpstream, TestApp, TestResponse};

use crate::TorznabModule;

const ONE_ITEM: &str = r#"<rss xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel><item>
  <title>The.Matrix.1999.1080p</title><guid>g1</guid><link>magnet:?xt=urn:btih:AB</link>
  <torznab:attr name="seeders" value="9" />
</item></channel></rss>"#;

async fn ask(method: &str, body: Value) -> TestResponse {
    let app = TestApp::new(TorznabModule);
    app.post(&format!("/_port/tv.kroma.indexer/engine/{method}"), body)
        .await
}

#[kroma::test]
async fn a_search_answers_the_releases_the_indexer_lists() {
    let jackett = FakeUpstream::new().get("/api", |_| ONE_ITEM);
    let body = json!({
        "endpoint": { "url": format!("{}/api", jackett.url()), "api_key": "k" },
        "query": { "Movie": { "title": "The Matrix", "year": 1999 } },
    });

    let answer = ask("search", body).await.json::<Value>();

    assert_eq!(answer["Ok"][0]["title"], "The.Matrix.1999.1080p");
    assert_eq!(answer["Ok"][0]["protocol"], "torrent");
    assert_eq!(answer["Ok"][0]["seeders"], 9);
    assert_eq!(
        jackett.requests()[0].query("q").as_deref(),
        Some("The Matrix 1999")
    );
}

#[kroma::test]
async fn an_endpoint_that_cannot_be_reached_fails_caps_inside_the_envelope() {
    let body = json!({ "url": "http://127.0.0.1:1/api", "api_key": "k" });

    let answer = ask("caps", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert!(
        answer.json::<Value>()["Err"].is_string(),
        "{}",
        answer.text()
    );
}
