use kroma_http::Fetch;
use serde_json::json;

use super::*;

#[test]
fn a_call_is_answered_by_the_route_of_its_method_and_path() {
    let server = FakeUpstream::new()
        .get("/api", |call: &Received| json!({ "mode": call.query("mode") }))
        .post("/api", |_: &Received| (201, "created"));

    let read = Fetch::new()
        .query("mode", "version")
        .get(&format!("{}/api", server.url()))
        .unwrap();
    let posted = Fetch::new()
        .post_json(&format!("{}/api", server.url()), &json!({}))
        .unwrap();

    assert_eq!(read.text(), r#"{"mode":"version"}"#);
    assert_eq!((posted.status, posted.text()), (201, "created".to_string()));
}

#[test]
fn a_call_no_route_matches_is_a_404_naming_it_unless_a_fallback_answers() {
    let bare = FakeUpstream::new().get("/api", |_: &Received| "");
    let caught = FakeUpstream::new().fallback(|call: &Received| call.path().to_string());

    let missed = Fetch::new().delete(&format!("{}/api", bare.url())).unwrap();
    let fell_back = Fetch::new().get(&format!("{}/other?x=1", caught.url())).unwrap();

    assert_eq!((missed.status, missed.text()), (404, "no route for DELETE /api".to_string()));
    assert_eq!(fell_back.text(), "/other");
}

#[test]
fn every_call_is_recorded_in_order() {
    let server = FakeUpstream::new().fallback(|_: &Received| "");
    let url = server.url();

    Fetch::new().get(&format!("{url}/a")).unwrap();
    Fetch::new().put_json(&format!("{url}/b"), &json!({ "n": 1 })).unwrap();
    let paths: Vec<String> = server.requests().iter().map(|call| call.path().to_string()).collect();

    assert_eq!(paths, ["/a", "/b"]);
}

#[test]
fn two_servers_have_two_origins() {
    let first = FakeUpstream::new();
    let second = FakeUpstream::default();

    assert_ne!(first.url(), second.url());
}

#[test]
fn a_server_at_home_answers_a_call_from_home_and_no_public_only_call() {
    let home = FakeUpstream::local().post("/hook", |_: &Received| json!({}));
    let hook = format!("{}/hook", home.url());

    let from_home = Fetch::new().post_json(&hook, &json!({}));
    let public_only = Fetch::new().public_only().post_json(&hook, &json!({}));

    assert_eq!(from_home.unwrap().status, 200);
    assert!(public_only.is_err());
    assert_eq!(home.requests().len(), 1);
}
