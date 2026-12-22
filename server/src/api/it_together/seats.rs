use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{household, Household, Member};

struct Watching<'a> {
    h: &'a Household,
    room: &'a Value,
    who: &'a Member,
}

impl Watching<'_> {
    async fn sit(&self, seat: &str) -> (StatusCode, Value) {
        let uri = format!(
            "/api/together/rooms/{}/seat",
            self.room["id"].as_str().unwrap()
        );
        self.h
            .call(("PUT", &uri), self.who, Some(json!({ "seat": seat })))
            .await
    }

    async fn leave(&self, body: Option<Value>) -> Value {
        let (status, _) = self.h.on_room(self.room, ("/leave", self.who), body).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        let uri = format!("/api/together/rooms/{}", self.room["id"].as_str().unwrap());
        self.h.call(("GET", &uri), &self.h.owner(), None).await.1
    }
}

fn seat_of(room: &Value, member: &Member) -> Value {
    let members = room["members"].as_array().unwrap();
    let found = members.iter().find(|m| m["userId"] == json!(member.id));
    found.map_or(Value::Null, |m| m["seat"].clone())
}

#[tokio::test]
async fn the_device_someone_watches_on_is_the_last_that_sat_down() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    let watching = Watching {
        h: &h,
        room: &room,
        who: &ana,
    };
    watching.sit("phone").await;

    let (status, after) = watching.sit("tv").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(seat_of(&after, &ana), json!("tv"));
    assert_eq!(seat_of(&after, &h.owner()), Value::Null);
}

#[tokio::test]
async fn closing_the_phone_after_moving_to_the_television_takes_nobody_out() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    let watching = Watching {
        h: &h,
        room: &room,
        who: &ana,
    };
    watching.sit("phone").await;
    watching.sit("tv").await;

    let closed = Some(json!({ "seat": "phone" }));
    let after = watching.leave(closed).await;

    assert_eq!(seat_of(&after, &ana), json!("tv"));
}

#[tokio::test]
async fn leaving_without_a_body_leaves_from_wherever_someone_watches() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    let watching = Watching {
        h: &h,
        room: &room,
        who: &ana,
    };
    watching.sit("tv").await;

    let after = watching.leave(None).await;

    assert_eq!(after["members"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn a_seat_that_is_no_device_name_is_refused() {
    let h = household();
    let ana = h.member("ana");
    let room = h.watched_by(&ana).await;
    let watching = Watching {
        h: &h,
        room: &room,
        who: &ana,
    };

    let (status, _) = watching.sit("not a name").await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}
