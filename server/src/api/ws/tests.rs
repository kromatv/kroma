use super::viewer::{Credential, Viewer};
use crate::api::test_support::{
    EventSocket, TestApp, demo_item_id, half_a_minute_passes, handshake,
    household_where_the_viewer_is_held_at_ten, household_where_the_viewer_only_sees_films,
    seed_session, serve, test_app,
};
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::Permission;
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

fn job_log() -> ServerEvent {
    ServerEvent::JobLog {
        run_id: "r1".into(),
        level: "info",
        message: "loudness /media/films/Film (2020).mkv".into(),
    }
}

fn updated(id: &str) -> ServerEvent {
    ServerEvent::ItemUpdated { id: id.into() }
}

async fn socket(t: &TestApp, token: &str) -> EventSocket {
    EventSocket::open(serve(t).await, token).await
}

async fn signed_in(t: &TestApp, token: &str) -> Viewer {
    let address = (token.to_string(), "127.0.0.1".to_string());
    match Viewer::signed_in(&t.state, address).await {
        Ok(who) => who,
        Err(_) => panic!("a live session signs a socket in"),
    }
}

#[tokio::test]
async fn a_job_log_line_reaches_an_admin_socket() {
    let t = test_app();
    let mut admin = socket(&t, &t.token).await;

    t.state.events.publish(job_log());

    assert_eq!(admin.next().await["type"], "job.log");
}

#[tokio::test]
async fn a_member_socket_hears_no_job_log_line() {
    let t = test_app();
    let (_, member) = seed_session(&t.state, "m@test.dev", "member", &[Permission::Playback]);
    let mut socket = socket(&t, &member).await;

    t.state.events.publish(job_log());
    t.state.events.publish(ServerEvent::ScanStarted);

    assert_eq!(socket.next().await["type"], "scan.started");
}

#[tokio::test]
async fn a_socket_hears_no_update_of_a_title_outside_its_libraries() {
    let h = household_where_the_viewer_only_sees_films();
    let film = demo_item_id("The Matrix");
    let mut socket = socket(&h.app, &h.viewer).await;

    h.app.state.events.publish(updated(&h.episode));
    h.app.state.events.publish(updated(&film));

    assert_eq!(socket.next().await["id"], film.as_str());
}

#[tokio::test]
async fn a_socket_hears_no_update_of_a_title_above_its_ceiling() {
    let h = household_where_the_viewer_is_held_at_ten();
    let mut socket = socket(&h.app, &h.viewer).await;

    h.app.state.events.publish(updated(&h.old_film));
    h.app.state.events.publish(updated(&h.young_film));

    assert_eq!(socket.next().await["id"], h.young_film.as_str());
}

#[tokio::test]
async fn an_unrestricted_socket_hears_every_title_update() {
    let h = household_where_the_viewer_only_sees_films();
    let mut owner = socket(&h.app, &h.app.token).await;

    h.app.state.events.publish(updated(&h.episode));

    assert_eq!(owner.next().await["id"], h.episode.as_str());
}

#[tokio::test]
async fn a_socket_signed_in_on_a_device_reads_the_device() {
    let t = test_app();

    let who = signed_in(&t, &t.token).await;

    assert!(matches!(who.credential, Credential::Device(_)));
}

#[tokio::test]
async fn a_socket_whose_device_is_signed_out_is_signed_out() {
    let t = test_app();
    let (member_id, member) = seed_session(&t.state, "m@test.dev", "member", &[]);
    let mut who = signed_in(&t, &member).await;
    let Credential::Device(device) = &who.credential else {
        panic!("a seeded session is minted from a device");
    };
    db::delete_access_token_by_id(&t.state.db, &member_id, device).unwrap();

    let still = who.still_signed_in(&t.state).await;

    assert!(!still);
}

#[tokio::test]
async fn a_socket_whose_account_is_removed_is_signed_out() {
    let t = test_app();
    let (member_id, member) = seed_session(&t.state, "m@test.dev", "member", &[]);
    let mut who = signed_in(&t, &member).await;
    db::delete_user(&t.state.db, &member_id).unwrap();

    let still = who.still_signed_in(&t.state).await;

    assert!(!still);
}

#[tokio::test]
async fn a_socket_loses_a_capability_removed_from_its_account() {
    let t = test_app();
    let (member_id, member) = seed_session(
        &t.state,
        "m@test.dev",
        "member",
        &[Permission::SettingsManage],
    );
    let mut who = signed_in(&t, &member).await;
    db::update_user_permissions(&t.state.db, &member_id, &[Permission::Playback]).unwrap();

    let still = who.still_signed_in(&t.state).await;

    assert!(still);
    assert!(!who.is_admin());
}

#[tokio::test]
async fn a_socket_outlives_its_session_while_the_device_is_signed_in() {
    let t = test_app();
    let (_, member) = seed_session(&t.state, "m@test.dev", "member", &[]);
    let mut who = signed_in(&t, &member).await;
    db::delete_session(&t.state.db, &member).unwrap();

    let still = who.still_signed_in(&t.state).await;

    assert!(still);
}

#[tokio::test]
async fn a_socket_with_no_device_ends_with_its_session() {
    let t = test_app();
    let (member_id, _) = seed_session(&t.state, "m@test.dev", "member", &[]);
    db::create_session(&t.state.db, "bare-session", &member_id, i64::MAX, None).unwrap();
    let mut who = signed_in(&t, "bare-session").await;
    assert!(who.television().is_none());
    db::delete_session(&t.state.db, "bare-session").unwrap();

    let still = who.still_signed_in(&t.state).await;

    assert!(!still);
}

#[tokio::test]
async fn a_socket_opens_on_the_features_its_account_has() {
    let t = test_app();
    let (_, member) = t.member("ana");
    flags::choose(&t.state, Flag::WatchTogether, &Audience::Admins);

    let theirs = socket(&t, &member).await.hello;
    let the_owners = socket(&t, &t.token).await.hello;

    assert_eq!(theirs["flags"]["watchTogether"], false);
    assert_eq!(the_owners["flags"]["watchTogether"], true);
}

#[tokio::test]
async fn a_member_socket_hears_that_a_feature_changed_hands() {
    let t = test_app();
    let (_, member) = t.member("ana");
    let mut socket = socket(&t, &member).await;

    flags::choose(&t.state, Flag::WatchTogether, &Audience::Nobody);

    assert_eq!(socket.next().await["type"], "flags.updated");
}

#[tokio::test]
async fn a_database_that_cannot_answer_signs_no_socket_out() {
    let t = test_app();
    let mut who = signed_in(&t, &t.token).await;
    t.sql("ALTER TABLE users RENAME TO out_of_reach");

    let still = who.still_signed_in(&t.state).await;

    assert!(still && who.is_admin());
}

#[tokio::test]
async fn a_socket_that_answers_its_pings_stays_open() {
    let t = test_app();
    let mut socket = socket(&t, &t.token).await;
    for _ in 0..3 {
        half_a_minute_passes().await;
        socket.pinged().await;
        socket.pong().await;
    }

    t.state.events.publish(updated("film"));

    assert_eq!(socket.next().await["id"], "film");
}

#[tokio::test]
async fn a_socket_that_left_a_ping_unanswered_is_closed_at_the_next() {
    let t = test_app();
    let mut socket = socket(&t, &t.token).await;
    half_a_minute_passes().await;
    socket.pinged().await;

    half_a_minute_passes().await;

    socket.ended().await;
}

#[tokio::test]
async fn a_socket_whose_account_is_gone_is_closed_instead_of_pinged() {
    let t = test_app();
    let (member_id, member) = t.member("member");
    let mut socket = socket(&t, &member).await;
    db::delete_user(&t.state.db, &member_id).unwrap();

    half_a_minute_passes().await;

    assert!(!socket.ended().await.contains(&0x89));
}

#[tokio::test]
async fn a_socket_that_fell_behind_goes_on_with_the_newest() {
    let t = test_app();
    let mut socket = socket(&t, &t.token).await;

    for n in 0..2_000 {
        t.state.events.publish(updated(&n.to_string()));
    }

    let first = socket.next().await["id"].clone();
    let mut last = first.clone();
    while last != "1999" {
        last = socket.next().await["id"].clone();
    }
    assert_ne!(first, "0");
}

#[tokio::test]
async fn a_socket_with_no_session_or_an_unknown_one_is_not_opened() {
    let t = test_app();
    let addr = serve(&t).await;

    let (_, without) = handshake(addr, "kroma").await;
    let (_, unknown) = handshake(addr, "kroma.session.made-up").await;

    assert!(without.starts_with("HTTP/1.1 401"), "{without}");
    assert!(unknown.starts_with("HTTP/1.1 401"), "{unknown}");
}
