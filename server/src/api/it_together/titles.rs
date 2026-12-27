use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{heard, household, Household, Member};
use crate::api::test_support::demo_item_id;

async fn watched_with(h: &Household, member: &Member) -> Value {
    let room = h.start(&demo_item_id("Big Buck Bunny"), &[member]).await;
    h.on_room(&room, ("/join", member), None).await.1
}

fn next(item: &str, room: &Value) -> Option<Value> {
    Some(json!({ "itemId": demo_item_id(item), "seq": room["seq"] }))
}

fn member_ids(room: &Value) -> Vec<&str> {
    room["members"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|member| member["userId"].as_str())
        .collect()
}

#[tokio::test]
async fn every_member_hears_the_room_move_on_to_the_next_title_from_its_start() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_with(&h, &ana).await;
    let mut seen = h.t.state.events.subscribe();

    let (status, after) = h
        .on_room(&room, ("/watch", &ana), next("Spirited Away", &room))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(after["itemId"], json!(demo_item_id("Spirited Away")));
    assert_eq!(after["phase"], json!("starting"));
    assert_eq!(after["anchor"]["positionMs"], json!(0));
    assert_eq!(
        heard(&mut seen, &h.owner(), "together.room"),
        [json!({
            "type": "together.room",
            "room": after,
            "change": {
                "by": { "userId": ana.id, "name": "ana", "avatarUrl": h.picture_of(&ana) },
                "kind": "watch"
            }
        })]
    );
}

#[tokio::test]
async fn a_watch_based_on_an_older_seq_leaves_the_room_as_it_is() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_with(&h, &ana).await;
    let pause = json!({ "type": "pause", "seq": room["seq"], "positionMs": 1000 });
    h.on_room(&room, ("/commands", &h.owner()), Some(pause))
        .await;

    let (status, after) = h
        .on_room(&room, ("/watch", &ana), next("Spirited Away", &room))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(after["itemId"], json!(demo_item_id("Big Buck Bunny")));
    assert_eq!(after["phase"], json!("paused"));
}

#[tokio::test]
async fn a_member_who_may_not_see_the_next_title_is_taken_out_and_hears_why() {
    let h = household();
    let bob = h.film_watcher("bob");
    let room = watched_with(&h, &bob).await;
    let mut seen = h.t.state.events.subscribe();

    let (_, after) = h
        .on_room(&room, ("/watch", &h.owner()), next("Islands", &room))
        .await;

    let told = heard(&mut seen, &bob, "together.room");
    assert_eq!(member_ids(&after), [h.t.user_id.as_str()]);
    assert_eq!(told.len(), 1);
    assert_eq!(told[0]["change"]["kind"], json!("watch"));
    assert_eq!(member_ids(&told[0]["room"]), [h.t.user_id.as_str()]);
}

#[tokio::test]
async fn a_watch_of_a_title_the_caller_may_not_see_is_a_room_not_found() {
    let h = household();
    let bob = h.film_watcher("bob");
    let room = watched_with(&h, &bob).await;
    let uri = format!("/api/together/rooms/{}", room["id"].as_str().unwrap());

    let (status, refused) = h
        .on_room(&room, ("/watch", &bob), next("Islands", &room))
        .await;

    let (_, kept) = h.t.owner().get(&uri).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(refused["error"], json!("room not found"));
    assert_eq!(kept["itemId"], json!(demo_item_id("Big Buck Bunny")));
}

#[tokio::test]
async fn a_watch_by_someone_not_in_the_room_is_a_room_not_found() {
    let h = household();
    let (ana, zoe) = (h.member("ana"), h.member("zoe"));
    let room = watched_with(&h, &ana).await;

    let (status, _) = h
        .on_room(&room, ("/watch", &zoe), next("Spirited Away", &room))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_next_title_that_cannot_be_read_is_the_servers_failure_and_not_a_missing_room() {
    let h = household();
    let bob = h.film_watcher("bob");
    let room = watched_with(&h, &bob).await;
    h.t.sql("DROP TABLE items");

    let (status, _) = h
        .on_room(&room, ("/watch", &bob), next("Spirited Away", &room))
        .await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}
