use serde_json::{Value, json};

use crate::api::test_support::{
    EventSocket, TestApp, demo_item_id, get, household_where_the_viewer_is_held_at_ten,
    household_where_the_viewer_only_sees_films, send, serve,
};

const TV: &str = "tv-salon-01";

fn playback(item: &str) -> Value {
    json!({ "itemId": item, "positionMs": 0, "state": "playing" })
}

async fn announce_playing(t: &TestApp, token: &str, item: &str) {
    let body =
        json!({ "receiverId": TV, "name": "Salon", "platform": "web", "playback": playback(item) });
    send(
        &t.app,
        "POST",
        "/api/cast/announce",
        Some(token),
        Some(body),
    )
    .await;
}

async fn now_playing(t: &TestApp, token: &str) -> Value {
    let (_, list) = get(&t.app, "/api/cast/receivers", Some(token)).await;
    list[0]["nowPlaying"].clone()
}

#[tokio::test]
async fn a_receiver_playing_a_title_outside_its_libraries_shows_nothing_playing() {
    let h = household_where_the_viewer_only_sees_films();
    announce_playing(&h.app, &h.viewer, &h.episode).await;

    let playing = now_playing(&h.app, &h.viewer).await;

    assert!(playing.is_null(), "{playing}");
}

#[tokio::test]
async fn a_receiver_playing_a_title_above_its_ceiling_shows_nothing_playing() {
    let h = household_where_the_viewer_is_held_at_ten();
    announce_playing(&h.app, &h.viewer, &h.old_film).await;

    let playing = now_playing(&h.app, &h.viewer).await;

    assert!(playing.is_null(), "{playing}");
}

#[tokio::test]
async fn a_receiver_playing_a_title_its_account_sees_shows_it() {
    let h = household_where_the_viewer_only_sees_films();
    announce_playing(&h.app, &h.viewer, &demo_item_id("The Matrix")).await;

    let playing = now_playing(&h.app, &h.viewer).await;

    assert_eq!(playing["item"]["title"], "The Matrix");
}

#[tokio::test]
async fn a_socket_receiver_reporting_a_hidden_title_is_not_shown_playing_it() {
    let h = household_where_the_viewer_only_sees_films();
    let film = demo_item_id("The Matrix");
    let mut tv = EventSocket::open(serve(&h.app).await, &h.viewer).await;
    tv.say_json(&json!({ "type": "cast.hello", "receiverId": TV, "name": "Salon" }))
        .await;
    tv.next_of("cast.receiver").await;

    tv.say_json(&json!({ "type": "cast.state", "playback": playback(&h.episode) }))
        .await;
    tv.say_json(&json!({ "type": "cast.state", "playback": playback(&film) }))
        .await;

    let row = tv.next_of("cast.receiver").await;
    assert_eq!(row["receiver"]["nowPlaying"]["item"]["id"], film.as_str());
}
