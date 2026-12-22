use super::*;

use kroma::testing::{temp_dir, FakeUpstream};
use serde_json::json;

#[test]
fn a_question_is_posted_as_json_with_its_headers() {
    let youtube = FakeUpstream::new().post("/player", |_| json!({ "answer": 1 }));
    let headers = [("X-Goog-Visitor-Id", "v1".to_string())];

    let answer = Live.post_json(
        &format!("{}/player", youtube.url()),
        &headers,
        &json!({ "video": 2 }),
    );

    let call = &youtube.requests()[0];
    assert_eq!(answer.unwrap(), json!({ "answer": 1 }));
    assert_eq!(call.header("X-Goog-Visitor-Id"), Some("v1"));
    assert_eq!(call.json::<Value>(), json!({ "video": 2 }));
}

#[test]
fn a_question_answered_with_an_error_page_is_a_failure() {
    let youtube = FakeUpstream::new().post("/player", |_| (403, "{}"));

    let answer = Live.post_json(&format!("{}/player", youtube.url()), &[], &json!({}));

    assert!(answer.is_err());
}

#[test]
fn a_download_is_written_to_its_file_under_the_clients_user_agent() {
    let videos = FakeUpstream::new().get("/play", |_| "bytes");
    let dir = temp_dir("trailers-web");
    let dest = dir.path().join("part");

    Live.download(&format!("{}/play", videos.url()), "UA", &dest)
        .unwrap();

    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "bytes");
    assert_eq!(videos.requests()[0].header("User-Agent"), Some("UA"));
}

#[test]
fn a_download_answered_with_an_error_page_is_a_failure() {
    let videos = FakeUpstream::new().get("/play", |_| (403, "no"));
    let dir = temp_dir("trailers-web");

    let downloaded = Live.download(
        &format!("{}/play", videos.url()),
        "UA",
        &dir.path().join("part"),
    );

    assert!(downloaded.is_err());
}

#[test]
fn the_profiles_are_read_as_text() {
    let github = FakeUpstream::new().get("/clients.json", |_| "profiles");

    let text = Live.profiles(&format!("{}/clients.json", github.url()));

    assert_eq!(text.unwrap(), "profiles");
}

#[test]
fn profiles_that_are_missing_are_a_failure() {
    let github = FakeUpstream::new();

    let text = Live.profiles(&format!("{}/clients.json", github.url()));

    assert!(text.is_err());
}
