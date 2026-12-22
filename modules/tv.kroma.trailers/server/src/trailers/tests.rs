use super::*;

use kroma::testing::temp_dir;
use serde_json::json;

use crate::mp4::fixture::{audio_fragments, video_fragments};
use crate::test_support::{player_answer, Recorded};

fn video() -> VideoId {
    VideoId::parse("qu5n7RALVpE").unwrap()
}

fn served(answers: Vec<serde_json::Value>) -> Arc<Recorded> {
    Arc::new(Recorded::serving(
        answers,
        vec![
            (137, video_fragments().bytes),
            (140, audio_fragments().bytes),
        ],
    ))
}

fn served_with_profiles(answers: Vec<serde_json::Value>, profiles: &str) -> Arc<Recorded> {
    let files = vec![
        (137, video_fragments().bytes),
        (140, audio_fragments().bytes),
    ];
    Arc::new(Recorded::serving(answers, files).with_profiles(profiles))
}

fn visitor(id: &str) -> serde_json::Value {
    json!({ "responseContext": { "visitorData": id } })
}

fn visitor_sent(web: &Recorded, call: usize) -> Option<String> {
    let (_, headers, _) = web.sent(call);
    headers
        .into_iter()
        .find(|(name, _)| name == "X-Goog-Visitor-Id")
        .map(|(_, id)| id)
}

fn ok_player() -> serde_json::Value {
    player_answer(
        video_fragments().bytes.len(),
        audio_fragments().bytes.len(),
        "189",
    )
}

#[test]
fn a_fetch_downloads_both_streams_in_ranges_and_remuxes_them() {
    let dir = temp_dir("trailers-fetch");
    let web = served(vec![visitor("v1"), ok_player()]);
    let trailers = Trailers::with(web.clone(), dir.path().to_path_buf(), 64);

    let fetched = trailers.fetch(&video(), 1080).unwrap();

    assert_eq!(
        (fetched.width, fetched.height, fetched.client.as_str()),
        (1920, 1080, "visionos")
    );
    assert!(web.downloads() > 2);
    assert!(dir.path().join("qu5n7RALVpE").join(TRAILER_FILE).exists());
    assert!(!dir.path().join("qu5n7RALVpE").join("video.mp4").exists());
}

#[test]
fn a_sign_in_wall_is_retried_once_with_a_fresh_visitor() {
    let dir = temp_dir("trailers-visitor");
    let web = served(vec![
        visitor("v1"),
        json!({ "playabilityStatus": { "status": "LOGIN_REQUIRED" } }),
        visitor("v2"),
        ok_player(),
    ]);
    let trailers = Trailers::with(web.clone(), dir.path().to_path_buf(), 1 << 20);

    let fetched = trailers.fetch(&video(), 1080);

    assert!(fetched.is_ok());
    assert_eq!(visitor_sent(&web, 3).as_deref(), Some("v2"));
}

#[test]
fn a_video_longer_than_a_trailer_is_refused_before_any_download() {
    let dir = temp_dir("trailers-long");
    let long = player_answer(10, 10, "7200");
    let web = served(vec![visitor("v1"), long]);
    let trailers = Trailers::with(web.clone(), dir.path().to_path_buf(), 1 << 20);

    let refused = trailers.fetch(&video(), 1080);

    assert!(refused.is_err());
    assert_eq!(web.downloads(), 0);
}

#[test]
fn a_read_hands_back_the_asked_slice_of_the_finished_file() {
    let dir = temp_dir("trailers-read");
    let web = served(vec![visitor("v1"), ok_player()]);
    let trailers = Trailers::with(web, dir.path().to_path_buf(), 1 << 20);
    trailers.fetch(&video(), 1080).unwrap();
    let whole = std::fs::read(dir.path().join("qu5n7RALVpE").join(TRAILER_FILE)).unwrap();

    let slice = trailers.read(&video(), 8, 16).unwrap();

    assert_eq!(slice, whole[8..24]);
}

#[test]
fn a_live_video_is_refused() {
    let dir = temp_dir("trailers-live");
    let mut live = ok_player();
    live["videoDetails"]["isLiveContent"] = json!(true);
    let web = served(vec![visitor("v1"), live]);
    let trailers = Trailers::with(web, dir.path().to_path_buf(), 1 << 20);

    let refused = trailers.fetch(&video(), 1080).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no client could fetch qu5n7RALVpE: visionos: a video of 189 s is not a trailer"
    );
}

#[test]
fn a_trailer_lasts_at_most_a_quarter_of_an_hour() {
    let formats = |length: &str| {
        let player = serde_json::from_value(player_answer(10, 10, length)).unwrap();
        streams(&player, 1080).is_ok()
    };

    let taken = ["900", "901"].map(formats);

    assert_eq!(taken, [true, false]);
}

#[test]
fn a_video_missing_a_picture_or_a_track_of_sound_is_refused() {
    let without = |itag: usize| {
        let mut answer = ok_player();
        answer["streamingData"]["adaptiveFormats"]
            .as_array_mut()
            .unwrap()
            .remove(itag);
        let player = serde_json::from_value(answer).unwrap();
        streams(&player, 1080).unwrap_err().to_string()
    };

    let refusals = [without(0), without(1)];

    assert_eq!(
        refusals,
        ["no H.264 picture to take", "no original AAC track to take"]
    );
}

#[test]
fn a_fetch_no_client_could_make_leaves_nothing_behind() {
    let dir = temp_dir("trailers-failed");
    let trailers = Trailers::with(served(vec![]), dir.path().to_path_buf(), 1 << 20);

    let refused = trailers.fetch(&video(), 1080).unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no client could fetch qu5n7RALVpE: visionos: nothing left to answer"
    );
    assert!(!dir.path().join("qu5n7RALVpE").exists());
}

#[test]
fn a_second_fetch_presents_the_visitor_the_first_was_given() {
    let dir = temp_dir("trailers-known-visitor");
    let web = served(vec![visitor("v1"), ok_player(), ok_player()]);
    let trailers = Trailers::with(web.clone(), dir.path().to_path_buf(), 1 << 20);

    trailers.fetch(&video(), 1080).unwrap();
    trailers.fetch(&video(), 1080).unwrap();

    assert_eq!(visitor_sent(&web, 2).as_deref(), Some("v1"));
}

fn eleven_minutes_later() -> Instant {
    Instant::now() + Duration::from_secs(11 * 60)
}

#[test]
fn when_every_client_fails_the_profiles_are_fetched_again_and_tried() {
    let dir = temp_dir("trailers-refresh");
    let refused = json!({ "playabilityStatus": { "status": "ERROR", "reason": "gone" } });
    let web = served_with_profiles(
        vec![visitor("v1"), refused, visitor("v2"), ok_player()],
        r#"{"clients":[{"name":"next","clientName":"X","clientNameId":1,"clientVersion":"1","userAgent":"UA"}]}"#,
    );
    let mut trailers = Trailers::with(web, dir.path().to_path_buf(), 1 << 20);
    trailers
        .profiles
        .clients(Instant::now(), || Err(anyhow!("offline")));
    trailers.clock = eleven_minutes_later;

    let fetched = trailers.fetch(&video(), 1080).unwrap();

    assert_eq!(fetched.client, "next");
}
