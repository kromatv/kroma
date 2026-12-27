use axum::http::StatusCode;
use serde_json::{Value, json};

use super::household;
use crate::api::test_support::{
    demo_item_id, demo_library_ids, grant_libraries, hold_at, rate_item,
};
use crate::model::MaturityLevel;

const ROOM: &str = "/api/together/rooms/r-7";

fn every_room_route() -> Vec<(&'static str, String)> {
    let at = |rest: &str| format!("{ROOM}{rest}");
    vec![
        ("GET", ROOM.to_string()),
        ("POST", at("/join")),
        ("POST", at("/invite")),
        ("POST", at("/link")),
        ("POST", at("/leave")),
        ("POST", at("/decline")),
        ("POST", at("/commands")),
        ("POST", at("/watch")),
        ("POST", at("/report")),
        ("POST", at("/reactions")),
        ("POST", at("/messages")),
        ("PUT", at("/call")),
        ("POST", at("/call/signals")),
        ("POST", at("/call/speaking")),
        ("GET", at("/call/ice-servers")),
    ]
}

fn bodies() -> [Value; 15] {
    [
        json!(null),
        json!(null),
        json!({ "userIds": [] }),
        json!(null),
        json!(null),
        json!(null),
        json!({ "type": "play", "seq": 1 }),
        json!({ "itemId": "a1b2c3", "seq": 1 }),
        json!({ "state": "watching", "seq": 1 }),
        json!({ "reaction": "laugh" }),
        json!({ "text": "Encore ?" }),
        json!({ "peer": "owner-mac", "mic": true, "camera": false }),
        json!({
            "from": "owner-mac",
            "to": { "userId": "u-2", "peer": "ana-phone" },
            "signal": { "type": "candidate", "candidate": null }
        }),
        json!({ "speaking": true }),
        json!(null),
    ]
}

fn ids(rooms: &Value) -> Vec<&str> {
    rooms
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|room| room["id"].as_str())
        .collect()
}

#[tokio::test]
async fn a_room_nobody_opened_is_not_found_on_every_route() {
    let h = household();
    let owner = h.owner();
    let mut answered = Vec::new();

    for ((method, uri), body) in every_room_route().into_iter().zip(bodies()) {
        answered.push(h.call((method, &uri), &owner, Some(body)).await);
    }

    let errors: Vec<(StatusCode, Value)> = answered
        .into_iter()
        .map(|(status, body)| (status, body["error"].clone()))
        .collect();
    assert_eq!(
        errors,
        vec![(StatusCode::NOT_FOUND, json!("room not found")); 15]
    );
}

#[tokio::test]
async fn a_room_opens_playing_at_once_for_its_starter_alone() {
    let h = household();

    let room = h.start(&demo_item_id("Big Buck Bunny"), &[]).await;

    assert_eq!(room["phase"], json!("playing"));
    assert_eq!(room["anchor"]["positionMs"], json!(0));
    assert_eq!(room["members"].as_array().map(Vec::len), Some(1));
    assert_eq!(room["members"][0]["userId"], json!(h.t.user_id));
    assert_eq!(room["members"][0]["state"], json!("loading"));
}

#[tokio::test]
async fn a_start_leaves_out_without_a_word_whoever_may_not_see_the_title() {
    let film = demo_item_id("Blade Runner 2049");
    let h = household();
    rate_item(&h.t.state.db, &film, &[("US", "R")]);
    let (ana, kid) = (h.member("ana"), h.member("kid"));
    hold_at(&h.t.state.db, &kid.id, MaturityLevel::Ten);

    let room = h.start(&film, &[&ana, &kid]).await;

    let (_, for_ana) = h.t.signed_in(&ana.token).get("/api/together/rooms").await;
    let (_, for_kid) = h.t.signed_in(&kid.token).get("/api/together/rooms").await;
    assert_eq!(ids(&for_ana), [room["id"].as_str().unwrap()]);
    assert_eq!(ids(&for_kid), Vec::<&str>::new());
    assert_eq!(h.invitations_of(&kid).len(), 0);
}

#[tokio::test]
async fn a_start_on_a_title_the_caller_may_not_see_opens_no_room() {
    let h = household();
    let bob = h.film_watcher("bob");
    let body = json!({ "itemId": demo_item_id("Islands"), "invite": [] });

    let (status, _) = h
        .call(("POST", "/api/together/rooms"), &bob, Some(body))
        .await;

    let (_, rooms) = h.t.signed_in(&bob.token).get("/api/together/rooms").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(rooms, json!([]));
}

#[tokio::test]
async fn a_start_of_more_than_eight_people_is_refused() {
    let h = household();
    let crowd: Vec<_> = (0..8).map(|n| h.member(&format!("guest{n}"))).collect();
    let invite: Vec<&str> = crowd.iter().map(|m| m.id.as_str()).collect();
    let body = json!({ "itemId": demo_item_id("Big Buck Bunny"), "invite": invite });

    let (status, _) = h
        .call(("POST", "/api/together/rooms"), &h.owner(), Some(body))
        .await;

    assert_eq!(status, StatusCode::FAILED_DEPENDENCY);
}

#[tokio::test]
async fn someone_nobody_invited_joins_by_the_link_a_member_gave_them() {
    let h = household();
    let ana = h.member("ana");
    let room = h.start(&demo_item_id("Islands"), &[]).await;
    let (_, link) = h.on_room(&room, ("/link", &h.owner()), None).await;

    let (refused, _) = h.on_room(&room, ("/join", &ana), None).await;
    let (status, joined) = h.on_room(&room, ("/join", &ana), Some(link)).await;

    assert_eq!(refused, StatusCode::NOT_FOUND);
    assert_eq!(status, StatusCode::OK);
    assert_eq!(joined["members"][1]["userId"], json!(ana.id));
    assert_eq!(joined["key"], json!(null));
}

#[tokio::test]
async fn a_link_shows_no_room_to_someone_who_may_not_see_its_title() {
    let h = household();
    let bob = h.film_watcher("bob");
    let room = h.start(&demo_item_id("Islands"), &[]).await;
    let (_, link) = h.on_room(&room, ("/link", &h.owner()), None).await;

    let (status, _) = h.on_room(&room, ("/join", &bob), Some(link)).await;

    let (_, now) = h.on_room(&room, ("/link", &h.owner()), None).await;
    let (_, rooms) = h.t.signed_in(&bob.token).get("/api/together/rooms").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(now["key"].is_string());
    assert_eq!(rooms, json!([]));
}

#[tokio::test]
async fn someone_invited_joins_where_the_others_are_as_the_core_names_them() {
    let h = household();
    let ana = h.member("ana");
    let room = h.start(&demo_item_id("Islands"), &[&ana]).await;

    let (status, joined) = h.on_room(&room, ("/join", &ana), None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        joined["members"][1],
        json!({
            "userId": ana.id,
            "name": "ana",
            "avatarUrl": h.picture_of(&ana),
            "state": "loading"
        })
    );
}

#[tokio::test]
async fn a_kids_session_joins_and_is_shown_like_anyone_else() {
    let film = demo_item_id("Spirited Away");
    let h = household();
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let kid = h.kids("Mia");
    let room = h.start(&film, &[&kid]).await;

    let (status, joined) = h.on_room(&room, ("/join", &kid), None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        joined["members"][1],
        json!({
            "userId": kid.id,
            "name": "Mia",
            "avatarUrl": h.picture_of(&kid),
            "state": "loading"
        })
    );
}

#[tokio::test]
async fn someone_neither_in_a_room_nor_invited_cannot_read_or_join_it() {
    let h = household();
    let zoe = h.member("zoe");
    let room = h.start(&demo_item_id("Islands"), &[]).await;
    let uri = format!("/api/together/rooms/{}", room["id"].as_str().unwrap());

    let (read, _) = h.t.signed_in(&zoe.token).get(&uri).await;
    let (joined, _) = h.on_room(&room, ("/join", &zoe), None).await;

    assert_eq!(
        (read, joined),
        (StatusCode::NOT_FOUND, StatusCode::NOT_FOUND)
    );
}

#[tokio::test]
async fn an_invitation_goes_only_to_those_who_may_see_the_room_s_title() {
    let h = household();
    let (bob, zoe) = (h.film_watcher("bob"), h.member("zoe"));
    let room = h.start(&demo_item_id("Islands"), &[]).await;
    let invited = async |ids: &[&str]| {
        let body = json!({ "userIds": ids });
        h.on_room(&room, ("/invite", &h.owner()), Some(body)).await.0
    };

    let nobody = invited(&[&bob.id]).await;
    let one = invited(&[&bob.id, &zoe.id]).await;

    assert_eq!([nobody, one], [StatusCode::NO_CONTENT; 2]);
    assert_eq!(
        (h.invitations_of(&bob).len(), h.invitations_of(&zoe).len()),
        (0, 1)
    );
}

#[tokio::test]
async fn an_invitation_says_who_invites_and_offers_join_and_not_now() {
    let h = household();
    let ana = h.member("ana");

    let room = h.start(&demo_item_id("Islands"), &[&ana]).await;

    let invitation = h.invitations_of(&ana).remove(0);
    let room_id = room["id"].as_str().unwrap();
    let hrefs: Vec<&str> = invitation.actions.iter().map(|a| a.href.as_str()).collect();
    assert_eq!(invitation.actor_id, Some(h.t.user_id.clone()));
    assert_eq!(
        hrefs,
        [
            format!("/together/{room_id}"),
            format!("/api/together/rooms/{room_id}/decline")
        ]
    );
}

#[tokio::test]
async fn a_room_on_a_title_the_caller_may_no_longer_see_is_hidden() {
    let h = household();
    let bob = h.member("bob");
    let room = h.start(&demo_item_id("Islands"), &[&bob]).await;
    grant_libraries(&h.t.state, &bob.id, &[demo_library_ids().0]);
    let uri = format!("/api/together/rooms/{}", room["id"].as_str().unwrap());

    let (_, rooms) = h.t.signed_in(&bob.token).get("/api/together/rooms").await;
    let (read, _) = h.t.signed_in(&bob.token).get(&uri).await;
    let (joined, _) = h.on_room(&room, ("/join", &bob), None).await;

    assert_eq!(rooms, json!([]));
    assert_eq!(
        (read, joined),
        (StatusCode::NOT_FOUND, StatusCode::NOT_FOUND)
    );
}

#[tokio::test]
async fn a_path_that_is_not_a_room_id_is_a_bad_request() {
    let h = household();
    let long = format!("/api/together/rooms/{}", "r".repeat(65));

    let (dotted, _) = h.t.owner().get("/api/together/rooms/r.7").await;
    let (too_long, _) = h.t.owner().get(&long).await;

    assert_eq!(
        (dotted, too_long),
        (StatusCode::BAD_REQUEST, StatusCode::BAD_REQUEST)
    );
}
