use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::it_screens::roster_becomes;
use crate::api::test_support::{
    EventSocket, TestApp, demo_item_id, half_a_minute_passes, serve, test_app,
};
use crate::model::Permission;

const TELEVISION: &str = "tv-salon-01";

struct LivingRoom {
    t: TestApp,
    television: EventSocket,
    phone: EventSocket,
}

async fn living_room() -> LivingRoom {
    let t = test_app();
    let addr = serve(&t).await;
    let mut phone = EventSocket::open(addr, &t.token).await;
    let mut television = EventSocket::open(addr, &t.token).await;
    television
        .say_json(&json!({
            "type": "cast.hello", "receiverId": TELEVISION, "name": "Salon", "platform": "Tizen"
        }))
        .await;
    let row = phone.next_of("cast.receiver").await;
    assert_eq!(row["receiver"]["name"], "Salon");
    LivingRoom {
        t,
        television,
        phone,
    }
}

impl LivingRoom {
    async fn take_the_remote(&mut self) -> Value {
        self.phone
            .say_json(&json!({ "type": "cast.control", "receiverId": TELEVISION, "name": "Phone" }))
            .await;
        self.phone.next_of("cast.receiver").await["receiver"]["controllers"].clone()
    }

    async fn plays(&mut self, position_ms: i64) {
        let playback = json!({
            "itemId": demo_item_id("The Matrix"),
            "positionMs": position_ms,
            "durationMs": 8_160_000,
            "state": "playing",
        });
        self.television
            .say_json(&json!({ "type": "cast.state", "playback": playback }))
            .await;
    }

    async fn pause(&self) -> StatusCode {
        let uri = format!("/api/cast/receivers/{TELEVISION}/command");
        let pause = Some(json!({ "type": "pause" }));
        self.t.owner().post(&uri, pause).await.0
    }
}

#[tokio::test]
async fn a_phone_that_takes_the_remote_is_named_on_the_television_until_it_lets_go() {
    let mut room = living_room().await;

    let held = room.take_the_remote().await;
    room.phone
        .say_json(&json!({ "type": "cast.release" }))
        .await;
    let let_go = room.phone.next_of("cast.receiver").await;

    assert_eq!(held.as_array().map(Vec::len), Some(1));
    assert_eq!(held[0]["name"], "Phone");
    assert_eq!(let_go["receiver"]["controllers"], json!([]));
}

#[tokio::test]
async fn a_phone_the_television_kicks_is_told_so() {
    let mut room = living_room().await;
    let held = room.take_the_remote().await;

    let kick = json!({ "type": "cast.kick", "controllerId": held[0]["id"] });
    room.television.say_json(&kick).await;
    let kicked = room.phone.next_of("cast.kicked").await;

    assert_eq!(kicked["receiverId"], TELEVISION);
}

#[tokio::test]
async fn a_phone_that_goes_away_leaves_the_remote_behind() {
    let mut room = living_room().await;
    room.take_the_remote().await;
    room.television.next_of("cast.receiver").await;
    let held = room.television.next_of("cast.receiver").await;

    drop(room.phone);
    let left = room.television.next_of("cast.receiver").await;

    assert_eq!(held["receiver"]["controllers"][0]["name"], "Phone");
    assert_eq!(left["receiver"]["controllers"], json!([]));
}

#[tokio::test]
async fn a_television_that_goes_away_leaves_the_roster() {
    let mut room = living_room().await;

    drop(room.television);
    let gone = room.phone.next_of("cast.receiver.gone").await;

    assert_eq!(gone["receiverId"], TELEVISION);
}

#[tokio::test]
async fn a_television_paused_for_minutes_stays_on_the_roster() {
    let mut room = living_room().await;

    for _ in 0..4 {
        half_a_minute_passes().await;
        room.television.pinged().await;
        room.television.pong().await;
    }

    assert!(room.t.state.cast.row(TELEVISION).is_some());
}

#[tokio::test]
async fn a_television_another_account_already_is_cannot_be_taken_from_it() {
    let mut room = living_room().await;
    let (_, token) = room.t.member("guest");
    let mut guest = EventSocket::open(serve(&room.t).await, &token).await;
    let hello = json!({ "type": "cast.hello", "receiverId": TELEVISION, "name": "Fake" });

    guest.say_json(&hello).await;
    guest.pong().await;
    drop(guest);
    room.take_the_remote().await;

    assert_eq!(room.t.state.cast.row(TELEVISION).unwrap().name, "Salon");
}

#[tokio::test]
async fn an_order_about_nobody_the_roster_knows_changes_nothing() {
    let mut room = living_room().await;
    let elsewhere = json!({ "type": "cast.control", "receiverId": "tv-unknown-1", "name": "P" });
    let nobody = json!({ "type": "cast.kick", "controllerId": "nobody" });

    room.phone.say_json(&elsewhere).await;
    room.phone.pong().await;
    room.television.say_json(&nobody).await;
    room.television.pong().await;

    assert_eq!(
        room.t.state.cast.row(TELEVISION).unwrap().controllers.len(),
        0
    );
    assert!(room.t.state.cast.row("tv-unknown-1").is_none());
}

#[tokio::test]
async fn a_television_says_what_it_plays_and_then_only_where_it_is() {
    let mut room = living_room().await;

    let nothing = json!({ "type": "cast.state" });
    room.television.say_json(&nothing).await;
    room.plays(60_000).await;
    let row = room.phone.next_of("cast.receiver").await;
    room.plays(65_000).await;
    let moved = room.phone.next_of("cast.position").await;

    assert_eq!(row["receiver"]["nowPlaying"]["item"]["title"], "The Matrix");
    assert_eq!(moved["positionMs"], 65_000);
}

#[tokio::test]
async fn a_command_the_television_acknowledged_is_not_given_to_it_again() {
    let mut room = living_room().await;
    let hello = json!({
        "type": "cast.hello", "receiverId": TELEVISION, "name": "Salon", "platform": "Tizen"
    });

    room.pause().await;
    let given = room.television.next_of("cast.command").await;
    room.television.say_json(&hello).await;
    let repeated = room.television.next_of("cast.command").await;
    room.television
        .say_json(&json!({ "type": "cast.ack", "seq": given["seq"] }))
        .await;
    room.television.say_json(&hello).await;
    room.television.next_of("cast.receiver").await;
    room.pause().await;
    let next = room.television.next_of("cast.command").await;

    assert_eq!(given["command"]["type"], "pause");
    assert_eq!(repeated["seq"], given["seq"]);
    assert_ne!(next["seq"], given["seq"]);
}

#[tokio::test]
async fn an_account_that_may_not_cast_moves_nothing_from_its_socket() {
    let room = living_room().await;
    let (_, token) = room.t.account("guest", &[Permission::UsersManage]);
    let mut guest = EventSocket::open(serve(&room.t).await, &token).await;

    for message in [
        json!({ "type": "cast.control", "receiverId": TELEVISION, "name": "Guest" }),
        json!({ "type": "cast.hello", "receiverId": "tv-guest-01", "name": "Guest" }),
        json!({ "type": "cast.state" }),
        json!({ "type": "cast.ack", "seq": 1 }),
        json!({ "type": "cast.kick", "controllerId": "anyone" }),
        json!({ "type": "screen.hello", "screenId": "guest-screen-01" }),
    ] {
        guest.say_json(&message).await;
    }
    roster_becomes(&room.t, &token, &["guest-screen-01"]).await;

    let roster = &room.t.state.cast;
    assert!(roster.row(TELEVISION).unwrap().controllers.is_empty());
    assert!(roster.row("tv-guest-01").is_none());
}
