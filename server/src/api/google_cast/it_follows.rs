//! What the server knows of a title on a Google Cast TV, which reports nothing
//! itself: where to go on from, and that somebody is watching.

use std::time::Duration;

use axum::http::{HeaderMap, StatusCode};
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, fetch, media_ticket_for, seed_playable_item, test_app};

const TV: &str = "Mozilla/5.0 (X11; Linux armv7l) Chrome/125.0 Safari/537.36 CrKey/1.56.500000";
const PHONE: &str = "AppleCoreMedia/1.0.0.22A3354 (iPhone; U; CPU OS 18_0 like Mac OS X)";
const TWENTY_SECONDS_IN: &str = "seg_00010.m4s";

fn film(t: &TestApp) -> String {
    let dir = kroma_testing::temp_dir("it-google-cast-film");
    let film = std::fs::read(kroma_testing::film(dir.path())).expect("read the fixture film");
    seed_playable_item(&t.state, "Film", &film)
}

async fn ask(t: &TestApp, player: &str, asked: (&str, &str)) -> StatusCode {
    answered(t, player, asked).await.0
}

async fn answered(
    t: &TestApp,
    player: &str,
    (id, file): (&str, &str),
) -> (StatusCode, HeaderMap) {
    let ticket = media_ticket_for(&t.state, &t.token);
    let uri = format!("/api/items/{id}/hls/copy/100/0/{file}?t={ticket}");
    let (status, headers, _) = fetch(&t.app, &uri, None, &[("user-agent", player)]).await;
    (status, headers)
}

async fn sessions(t: &TestApp) -> Value {
    t.owner().get("/api/admin/sessions").await.1["sessions"].take()
}

async fn followed(t: &TestApp) -> Value {
    for _ in 0..200 {
        let sessions = sessions(t).await;
        if sessions.as_array().is_some_and(|live| !live.is_empty()) {
            return sessions;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    panic!("the TV was never followed");
}

#[tokio::test]
async fn a_tv_is_followed_by_the_film_it_asks_for_with_no_phone_awake() {
    let t = test_app();
    let id = film(&t);
    ask(&t, TV, (&id, "stocked.m3u8")).await;

    let status = ask(&t, TV, (&id, TWENTY_SECONDS_IN)).await;

    assert_eq!(status, StatusCode::OK);
    let sessions = followed(&t).await;
    let (_, saved) = t.owner().get(&format!("/api/progress/{id}")).await;
    let position = saved["positionMs"].as_i64().expect("a position");
    assert!((104_000..=105_000).contains(&position), "{position}");
    assert_eq!(sessions[0]["positionMs"], position);
    assert_eq!(sessions[0]["player"], "Google Cast");
    assert_eq!(sessions[0]["device"], "TV");
    assert_eq!(sessions[0]["state"], "playing");
    assert_eq!(sessions[0]["mode"], "remux");
    assert_eq!(sessions[0]["userId"], json!(t.user_id));
}

#[tokio::test]
async fn a_tv_that_reads_what_comes_before_the_film_is_nowhere_in_it_yet() {
    let t = test_app();
    let id = film(&t);
    ask(&t, TV, (&id, "stocked.m3u8")).await;

    let status = ask(&t, TV, (&id, "init.mp4")).await;

    tokio::time::sleep(Duration::from_millis(200)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sessions(&t).await, json!([]));
}

#[tokio::test]
async fn any_other_player_says_itself_where_it_is() {
    let t = test_app();
    let id = film(&t);
    ask(&t, PHONE, (&id, "index.m3u8")).await;

    let status = ask(&t, PHONE, (&id, TWENTY_SECONDS_IN)).await;

    tokio::time::sleep(Duration::from_millis(200)).await;
    let (_, saved) = t.owner().get(&format!("/api/progress/{id}")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(saved, Value::Null);
}

#[tokio::test]
async fn a_viewing_an_admin_ends_is_sent_no_more_of_its_film() {
    let t = test_app();
    let id = film(&t);
    ask(&t, TV, (&id, "stocked.m3u8")).await;
    ask(&t, TV, (&id, TWENTY_SECONDS_IN)).await;
    let sessions = followed(&t).await;
    let session = sessions[0]["id"].as_str().expect("a session");

    let uri = format!("/api/admin/sessions/{session}/stop");
    t.owner().post(&uri, json!({})).await;

    for file in [TWENTY_SECONDS_IN, "stocked.m3u8"] {
        let (status, headers) = answered(&t, TV, (&id, file)).await;
        assert_eq!(status, StatusCode::GONE, "{file}");
        assert_eq!(headers["cache-control"], "no-store", "{file}");
        assert_eq!(ask(&t, PHONE, (&id, file)).await, StatusCode::OK, "{file}");
    }
}

#[tokio::test]
async fn a_tv_told_to_play_again_what_an_admin_ended_plays_it() {
    let t = test_app();
    let id = film(&t);
    ask(&t, TV, (&id, "stocked.m3u8")).await;
    ask(&t, TV, (&id, TWENTY_SECONDS_IN)).await;
    let session = followed(&t).await[0]["id"].take();
    let uri = format!("/api/admin/sessions/{}/stop", session.as_str().expect("a session"));
    t.owner().post(&uri, json!({})).await;

    ask(&t, TV, (&id, "index.m3u8")).await;

    let status = ask(&t, TV, (&id, TWENTY_SECONDS_IN)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(followed(&t).await[0]["id"], session);
}

#[tokio::test]
async fn a_tv_that_only_asks_whether_there_is_more_keeps_its_session() {
    let t = test_app();
    let id = film(&t);
    ask(&t, TV, (&id, "stocked.m3u8")).await;
    ask(&t, TV, (&id, TWENTY_SECONDS_IN)).await;
    let before = followed(&t).await;
    let mut events = t.state.events.subscribe();

    ask(&t, TV, (&id, "stocked.m3u8")).await;

    let updated = tokio::time::timeout(Duration::from_secs(5), events.recv()).await;
    assert!(updated.is_ok_and(|event| event.is_ok()), "no beat was heard");
    assert_eq!(sessions(&t).await, before);
}
