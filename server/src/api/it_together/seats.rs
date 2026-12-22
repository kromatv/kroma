use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{household, Household, Member};

async fn sit(h: &Household, room: &Value, by: &Member, seat: &str) -> (StatusCode, Value) {
    let uri = format!("/api/together/rooms/{}/seat", room["id"].as_str().unwrap());
    h.call(("PUT", &uri), by, Some(json!({ "seat": seat }))).await
}

fn seat_of(room: &Value, member: &Member) -> Value {
    let members = room["members"].as_array().unwrap();
    let found = members.iter().find(|m| m["userId"] == json!(member.id));
    found.map_or(Value::Null, |m| m["seat"].clone())
}

async fn after_leaving(h: &Household, room: &Value, by: &Member, body: Option<Value>) -> Value {
    let (status, _) = h.on_room(room, ("/leave", by), body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let uri = format!("/api/together/rooms/{}", room["id"].as_str().unwrap());
    h.call(("GET", &uri), &h.owner(), None).await.1
}

#[tokio::test]
async fn the_device_someone_watches_on_is_the_last_that_sat_down() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    sit(&h, &room, &ana, "phone").await;

    let (status, after) = sit(&h, &room, &ana, "tv").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(seat_of(&after, &ana), json!("tv"));
    assert_eq!(seat_of(&after, &h.owner()), Value::Null);
}

#[tokio::test]
async fn closing_the_phone_after_moving_to_the_television_takes_nobody_out() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    sit(&h, &room, &ana, "phone").await;
    sit(&h, &room, &ana, "tv").await;

    let closed = Some(json!({ "seat": "phone" }));
    let after = after_leaving(&h, &room, &ana, closed).await;

    assert_eq!(seat_of(&after, &ana), json!("tv"));
}

#[tokio::test]
async fn leaving_without_a_body_leaves_from_wherever_someone_watches() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    sit(&h, &room, &ana, "tv").await;

    let after = after_leaving(&h, &room, &ana, None).await;

    assert_eq!(after["members"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn a_seat_that_is_no_device_name_is_refused() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;

    let (status, _) = sit(&h, &room, &ana, "not a name").await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}
