use super::test_support::{beat, ended_ago, ping, played_for, rewind, test_pool};
use super::*;

fn from(name: &str, ip: &str, network: &str) -> Watcher {
    Watcher {
        user_id: name.to_lowercase(),
        username: name.into(),
        network: network.into(),
        ip: ip.into(),
    }
}

#[test]
fn upsert_creates_then_refreshes() {
    let reg = Registry::default();
    assert_eq!(
        reg.upsert(
            ping("s1", 1000, "playing"),
            from("Alice", "1.2.3.4", "WAN"),
            None
        ),
        Beat::Opened
    );
    assert_eq!(
        reg.upsert(
            ping("s1", 5000, "paused"),
            from("Alice", "1.2.3.4", "LAN"),
            None
        ),
        Beat::Refreshed
    );
    let list = reg.list();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].position_ms, 5000);
    assert_eq!(list[0].state, "paused");
    assert_eq!(list[0].watcher.network, "LAN");
    assert!(reg.contains("s1"));
    assert!(!reg.contains("nope"));
}

#[test]
fn a_playhead_stands_still_from_the_last_beat_that_moved_it() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 1000, "playing"), "u1");
    let since = |reg: &Registry| reg.get("s1").expect("the session").stood_still();
    std::thread::sleep(Duration::from_millis(30));

    beat(&reg, ping("s1", 1000, "playing"), "u1");
    let same_place = since(&reg);
    beat(&reg, ping("s1", 2000, "playing"), "u1");

    assert!(same_place >= Duration::from_millis(30), "{same_place:?}");
    assert!(since(&reg) < same_place);
    assert!(reg.get("s2").is_none());
}

#[test]
fn a_player_that_goes_on_asking_stays_out() {
    let reg = Registry::new();
    ended_ago(&reg, "s1", 50);
    ended_ago(&reg, "s2", 61);

    assert!(reg.keep_out("s1"));
    assert!(!reg.keep_out("s2"));
    assert!(!reg.keep_out("s3"));

    let since = reg.terminated.read().unwrap()["s1"].elapsed();
    assert!(since < Duration::from_secs(5), "{since:?}");
}

#[test]
fn a_session_an_admin_ended_opens_again_once_it_is_readmitted() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 0, "playing"), "u1");
    reg.terminate("s1");

    reg.readmit("s1");

    assert!(!reg.is_recently_terminated("s1"));
}

#[test]
fn upsert_updates_audio_and_subtitle_labels() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 0, "playing"), "u1");
    let mut p = ping("s1", 10, "playing");
    p.audio = Some("English 5.1".into());
    p.subtitle = Some("French".into());

    beat(&reg, p, "u1");

    let s = &reg.list()[0];
    assert_eq!(s.shown.audio_label, "English 5.1");
    assert_eq!(s.subtitle, "French");
}

#[test]
fn a_session_names_no_subtitle_until_its_player_does() {
    let reg = Registry::new();

    beat(&reg, ping("s1", 0, "playing"), "u1");

    assert_eq!(reg.list()[0].subtitle, "");
}

#[test]
fn remove_returns_session() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 0, "playing"), "u1");

    let removed = reg.remove("s1");

    assert!(removed.is_some());
    assert_eq!(removed.unwrap().id, "s1");
    assert!(reg.remove("s1").is_none());
    assert!(reg.list().is_empty());
}

#[test]
fn terminate_removes_and_blocks_regrace() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 0, "playing"), "u1");

    let ended = reg.terminate("s1");

    assert!(ended.is_some());
    assert!(reg.is_recently_terminated("s1"));
    assert!(!reg.is_recently_terminated("other"));
    assert!(reg.terminate("ghost").is_none());
    assert!(reg.is_recently_terminated("ghost"));
}

#[test]
fn user_online_reflects_live_sessions() {
    let reg = Registry::new();
    assert!(!reg.user_online("u1"));

    beat(&reg, ping("s1", 0, "playing"), "u1");

    assert!(reg.user_online("u1"));
    assert!(!reg.user_online("u2"));
}

#[test]
fn list_sorts_newest_started_first() {
    let reg = Registry::new();
    beat(&reg, ping("old", 0, "playing"), "u1");
    beat(&reg, ping("new", 0, "playing"), "u1");
    {
        let mut map = reg.inner.write().unwrap();
        map.get_mut("old").unwrap().started_at = 100;
        map.get_mut("new").unwrap().started_at = 200;
    }

    let list = reg.list();

    assert_eq!(list[0].id, "new");
    assert_eq!(list[1].id, "old");
}

#[test]
fn stale_sessions_are_filtered_and_drained() {
    let reg = Registry::new();
    beat(&reg, ping("live", 0, "playing"), "u1");
    beat(&reg, ping("dead", 0, "playing"), "u9");
    rewind(&reg, "dead", 120);

    assert_eq!(reg.list().len(), 1);
    assert!(!reg.user_online("u9"));
    let drained = reg.drain_stale();
    assert_eq!(drained.len(), 1);
    assert_eq!(drained[0].id, "dead");
    assert!(reg.contains("live"));
    assert!(!reg.contains("dead"));
}

#[test]
fn a_paused_stretch_is_not_counted_as_watching() {
    let reg = Registry::new();

    beat(&reg, ping("s1", 0, "paused"), "u1");
    rewind(&reg, "s1", 20);
    beat(&reg, ping("s1", 0, "paused"), "u1");

    assert_eq!(reg.inner.read().unwrap()["s1"].played_ms, 0);
}

#[test]
fn only_the_viewer_of_a_session_can_end_it() {
    let reg = Registry::new();
    beat(&reg, ping("s1", 0, "playing"), "u1");

    assert!(
        reg.remove_owned("s1", "u2").is_none(),
        "another account cannot end it"
    );
    assert!(
        reg.remove_owned("ghost", "u1").is_none(),
        "and an unknown id is indistinguishable"
    );
    assert_eq!(
        reg.remove_owned("s1", "u1").map(|s| s.id),
        Some("s1".to_string())
    );
    assert!(reg.remove_owned("s1", "u1").is_none());
}

#[test]
fn only_the_viewer_of_a_session_can_refresh_it() {
    let reg = Registry::new();
    reg.upsert(
        ping("s1", 1000, "playing"),
        from("Alice", "10.0.0.1", "LAN"),
        None,
    );

    let stolen = reg.upsert(
        ping("s1", 9000, "paused"),
        from("Bob", "8.8.8.8", "WAN"),
        None,
    );

    assert_eq!(stolen, Beat::Refused, "another account wrote it");
    let live = reg.inner.read().unwrap();
    let mine = &live["s1"];
    assert_eq!(mine.watcher.username, "Alice");
    assert_eq!(mine.position_ms, 1000);
    assert_eq!(mine.state, "playing");
    assert_eq!(mine.watcher.ip, "10.0.0.1");
    assert_eq!(mine.watcher.network, "LAN");
}

async fn let_the_reaper_sweep() {
    tokio::task::yield_now().await;
    tokio::time::advance(REAP_INTERVAL * 2).await;
    tokio::task::yield_now().await;
}

#[tokio::test(start_paused = true)]
async fn the_reaper_ends_stale_sessions_and_writes_them_to_history() {
    let pool = test_pool();
    let events = Bus::new();
    let mut seen = events.subscribe();
    let reg = Registry::new();
    beat(&reg, ping("live", 0, "playing"), "u1");
    played_for(&reg, "dead", 5, None);
    rewind(&reg, "dead", 120);

    reg.spawn_reaper(Pool::clone(&pool), events);
    let_the_reaper_sweep().await;

    let stopped = seen.try_recv().expect("the end of a session is announced");
    let payload = stopped.payload_unrouted();
    assert!(payload.contains("playback.stopped"), "{payload}");
    assert!(!reg.contains("dead"));
    assert!(reg.contains("live"));
    let logged: i64 = pool.value("SELECT COUNT(*) FROM play_history", []).unwrap();
    assert_eq!(logged, 1);

    let_the_reaper_sweep().await;
    assert!(
        seen.try_recv().is_err(),
        "a sweep that finds nothing says nothing"
    );
}
