use super::super::naming::{seg_name, session_dir};
use super::super::session::testing::{fill, keys, registry, registry_with_budget, LIVE};
use super::*;

const QUIET: Duration = Duration::from_secs(BUDGET_GRACE.as_secs() + 5);
const DEAD: Duration = Duration::from_secs(IDLE_TIMEOUT.as_secs() + 30);

#[tokio::test]
async fn the_cap_takes_the_oldest_session_that_has_gone_quiet() {
    let (s, _dir) = registry(
        "quiet",
        2,
        &[("itA:copy:0:a0", QUIET), ("itB:aac:0:a0", LIVE)],
    )
    .await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map).await
    };

    assert!(room);
    assert_eq!(keys(&s).await, ["itB:aac:0:a0"]);
    assert!(!s.root.join(session_dir("itA:copy:0:a0")).exists());
}

#[tokio::test]
async fn the_cap_never_takes_a_session_someone_is_reading() {
    let (s, _dir) = registry(
        "cap-live",
        2,
        &[
            ("itA:copy:0:a0", Duration::from_secs(3)),
            ("itB:aac:0:a0", LIVE),
        ],
    )
    .await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map).await
    };

    assert!(!room);
    assert_eq!(keys(&s).await, ["itA:copy:0:a0", "itB:aac:0:a0"]);
}

#[tokio::test]
async fn a_registry_under_its_cap_has_room() {
    let (s, _dir) = registry("cap-room", 3, &[("itA:copy:0:a0", LIVE)]).await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map).await
    };

    assert!(room);
}

#[tokio::test]
async fn superseded_siblings_are_reclaimed_only_once_quiet() {
    let (s, _dir) = registry(
        "supersede",
        8,
        &[
            ("itA:copy:0:a0", QUIET), // the same program, gone quiet: superseded
            ("itA:aac:600:a0", LIVE), // the same program but still being read
            ("itA:copy:0:a1", QUIET), // another language track = another program
            ("itB:copy:0:a0", QUIET), // another title
        ],
    )
    .await;
    {
        let mut map = s.inner.lock().await;
        s.reap_superseded(&mut map, "itA:aac-night:900:a0", None).await;
    }
    assert_eq!(
        keys(&s).await,
        ["itA:aac:600:a0", "itA:copy:0:a1", "itB:copy:0:a0"]
    );
    assert!(!s.root.join(session_dir("itA:copy:0:a0")).exists());
}

#[tokio::test]
async fn superseding_a_re_encode_asks_for_a_sweep_where_superseding_a_copy_does_not() {
    let (s, _dir) = registry(
        "supersede-reports",
        8,
        &[("itA:h264-1080-copy:0:a0", LIVE), ("itB:copy:0:a0", LIVE)],
    )
    .await;
    let mut map = s.inner.lock().await;

    let re_encode = s
        .reap_superseded(&mut map, "itA:h264-1080-copy:600:a0", None)
        .await;
    let copy = s.reap_superseded(&mut map, "itB:copy:600:a0", None).await;

    assert!(re_encode);
    assert!(!copy);
}

#[tokio::test]
async fn a_sibling_another_viewer_is_reading_survives_a_seek_that_supersedes_it() {
    let (s, _dir) = registry("arriving", 8, &[("itA:copy:0:a0", LIVE)]).await;

    {
        let mut map = s.inner.lock().await;
        s.reap_superseded(&mut map, "itA:copy:600:a0", None).await;
    }

    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test]
async fn a_superseded_session_is_taken_a_grace_later_rather_than_a_whole_idle_timeout() {
    let (s, _dir) = registry("superseded-grace", 8, &[("itA:copy:0:a0", LIVE)]).await;
    {
        let mut map = s.inner.lock().await;
        s.reap_superseded(&mut map, "itA:copy:600:a0", None).await;
        *map.get("itA:copy:0:a0")
            .expect("seeded")
            .last_access
            .lock()
            .await = Instant::now() - QUIET;
    }

    s.reap_once().await;

    assert!(keys(&s).await.is_empty());
}

#[tokio::test]
async fn a_superseded_session_read_again_keeps_the_ordinary_idle_life() {
    let (s, _dir) = registry("superseded-revived", 8, &[("itA:copy:0:a0", LIVE)]).await;
    {
        let mut map = s.inner.lock().await;
        s.reap_superseded(&mut map, "itA:copy:600:a0", None).await;
        let session = map.get("itA:copy:0:a0").expect("seeded");
        session.keep();
        *session.last_access.lock().await = Instant::now() - QUIET;
    }

    s.reap_once().await;

    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test]
async fn the_budget_is_enforced_against_what_survives_the_reap() {
    let (s, _dir) = registry_with_budget(
        "budget-order",
        8,
        500,
        &[
            ("itA:copy:0:a0", DEAD),
            ("itB:copy:0:a0", QUIET),
            ("itC:copy:0:a0", QUIET),
        ],
    )
    .await;
    fill(&s, "itA:copy:0:a0", 1000);
    fill(&s, "itB:copy:0:a0", 100);
    fill(&s, "itC:copy:0:a0", 100);

    s.reap_once().await;

    assert_eq!(keys(&s).await, ["itB:copy:0:a0", "itC:copy:0:a0"]);
}

#[tokio::test]
async fn the_budget_still_trims_when_the_survivors_alone_exceed_it() {
    let (s, _dir) = registry_with_budget(
        "budget-trim",
        8,
        500,
        &[("itA:copy:0:a0", QUIET), ("itB:copy:0:a0", LIVE)],
    )
    .await;
    fill(&s, "itA:copy:0:a0", 400);
    fill(&s, "itB:copy:0:a0", 400);

    s.reap_once().await;

    assert_eq!(
        keys(&s).await,
        ["itB:copy:0:a0"],
        "the quiet one goes, the live one stays"
    );
}

#[tokio::test]
async fn a_session_revived_before_the_eviction_lands_is_spared() {
    let (s, _dir) = registry("revived", 8, &[("itA:copy:0:a0", DEAD)]).await;
    {
        let mut map = s.inner.lock().await;
        *map.get("itA:copy:0:a0")
            .expect("seeded")
            .last_access
            .lock()
            .await = Instant::now();
        s.evict_if_still_idle(&mut map, "itA:copy:0:a0").await;
    }
    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
    assert!(
        s.root.join(session_dir("itA:copy:0:a0")).exists(),
        "its segments survive too"
    );
}

#[tokio::test]
async fn a_session_still_idle_when_the_eviction_lands_is_taken() {
    let (s, _dir) = registry("still-idle", 8, &[("itA:copy:0:a0", DEAD)]).await;
    {
        let mut map = s.inner.lock().await;
        s.evict_if_still_idle(&mut map, "itA:copy:0:a0").await;
    }
    assert!(keys(&s).await.is_empty());
}

#[tokio::test]
async fn a_session_already_gone_when_its_eviction_lands_takes_no_other_with_it() {
    let (s, _dir) = registry("gone-already", 8, &[("itA:copy:0:a0", DEAD)]).await;
    {
        let mut map = s.inner.lock().await;
        s.evict_if_still_idle(&mut map, "itB:copy:0:a0").await;
        s.evict(&mut map, "itB:copy:0:a0").await;
    }

    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test(start_paused = true)]
async fn the_reaper_takes_a_dead_session_on_its_own() {
    let (s, _dir) = registry("reaper", 8, &[("itA:copy:0:a0", DEAD)]).await;
    let s = Arc::new(s);

    s.spawn_reaper();
    sleep(REAP_INTERVAL * 2).await;

    assert!(keys(&s).await.is_empty());
}

#[tokio::test]
async fn a_budget_takes_nothing_from_viewers_who_are_all_reading() {
    let sessions = [("itA:copy:0:a0", LIVE), ("itB:copy:0:a0", LIVE)];
    let (s, _dir) = registry_with_budget("budget-live", 8, 100, &sessions).await;
    fill(&s, "itA:copy:0:a0", 400);
    s.file("itB:copy:0:a0", "seg_00040.m4s").await;

    s.reap_once().await;

    assert_eq!(keys(&s).await.len(), 2);
}

#[tokio::test]
async fn discarding_a_directory_frees_its_name_before_it_returns() {
    let data = kroma_testing::temp_dir("hls-test-discard");
    let dir = data.path().join("s");
    std::fs::create_dir_all(&dir).expect("session dir");
    std::fs::write(dir.join("seg_00001.m4s"), b"x").expect("segment");

    discard_dir(&dir);

    assert!(!dir.exists());
}

fn cut_in(dir: &Path) {
    std::fs::create_dir_all(dir.join("session")).expect("a folder of segments");
    std::fs::write(dir.join("session/seg_00001.m4s"), b"x").expect("segment");
}

fn names_in(dir: &Path) -> Vec<String> {
    let entries = std::fs::read_dir(dir).expect("a folder").flatten();
    entries.map(|entry| entry.file_name().into_string().expect("a name")).collect()
}

fn left_alone(dir: &Path, name: &str) -> bool {
    (0..200).any(|_| {
        std::thread::sleep(Duration::from_millis(10));
        names_in(dir) == [name]
    })
}

#[test]
fn a_start_empties_the_cache_and_deletes_what_earlier_runs_left_behind_it() {
    let data = kroma_testing::temp_dir("hls-test-empty");
    let root = data.path().join("hls");
    cut_in(&root);
    cut_in(&data.path().join(format!("hls{GONE}1")));

    empty(&root);
    let held = names_in(&root);

    assert!(held.is_empty(), "{held:?}");
    assert!(left_alone(data.path(), "hls"));
}

#[test]
fn a_start_makes_the_cache_where_there_was_none_and_leaves_its_neighbours() {
    let data = kroma_testing::temp_dir("hls-test-first");
    cut_in(&data.path().join("offline"));
    let root = data.path().join("hls");

    empty(&root);
    std::thread::sleep(Duration::from_millis(50));

    assert!(names_in(&root).is_empty());
    assert!(data.path().join("offline/session/seg_00001.m4s").is_file());
}

#[tokio::test]
async fn a_directory_on_its_way_out_no_longer_counts_in_the_cache() {
    let (s, _dir) = registry_with_budget("gone", 8, 500, &[("itA:copy:0:a0", QUIET)]).await;
    fill(&s, "itA:copy:0:a0", 300);
    let doomed = s.root.join(format!("itB{GONE}1"));
    std::fs::create_dir_all(&doomed).expect("a directory being deleted");
    std::fs::write(doomed.join("seg_00001.m4s"), [0; 700]).expect("segment");

    let held = s.bytes();

    assert_eq!(held, 300);
}

#[tokio::test]
async fn an_unlimited_budget_takes_nothing_however_much_is_held() {
    let sessions = [("itA:copy:0:a0", QUIET), ("itB:copy:0:a0", QUIET)];
    let (s, _dir) = registry_with_budget("unlimited", 8, 0, &sessions).await;
    fill(&s, "itA:copy:0:a0", 700);

    s.reap_once().await;

    assert_eq!(keys(&s).await.len(), 2);
}

#[tokio::test]
async fn making_room_trims_the_cache_oldest_first_and_no_further_than_its_budget() {
    let older = QUIET + Duration::from_secs(5);
    let (s, _dir) = registry_with_budget(
        "trim-order",
        8,
        500,
        &[
            ("itA:copy:0:a0", QUIET),
            ("itB:copy:0:a0", older),
            ("itC:copy:0:a0", QUIET),
        ],
    )
    .await;
    for key in ["itA:copy:0:a0", "itB:copy:0:a0", "itC:copy:0:a0"] {
        fill(&s, key, 250);
    }

    let room = s.make_room(&mut *s.inner.lock().await).await;

    assert!(room);
    assert_eq!(keys(&s).await, ["itA:copy:0:a0", "itC:copy:0:a0"]);
}

#[tokio::test]
async fn the_last_session_stays_though_it_is_over_the_budget_alone() {
    let (s, _dir) = registry_with_budget("last", 8, 500, &[("itA:copy:0:a0", QUIET)]).await;
    fill(&s, "itA:copy:0:a0", 700);

    s.reap_once().await;

    assert_eq!(keys(&s).await, ["itA:copy:0:a0"]);
}

#[tokio::test]
async fn a_session_is_idle_the_moment_after_its_limit_and_quiet_the_moment_it_is_reached() {
    let (s, _dir) = registry("limits", 8, &[("itA:copy:0:a0", LIVE)]).await;
    let map = s.inner.lock().await;
    let session = &map["itA:copy:0:a0"];
    let read = *session.last_access.lock().await;
    let just = Duration::from_nanos(1);

    assert!(!session.idle_past_its_limit(read + IDLE_TIMEOUT).await);
    assert!(
        session
            .idle_past_its_limit(read + IDLE_TIMEOUT + just)
            .await
    );
    assert!(is_quiet(read, read + BUDGET_GRACE));
    assert!(!is_quiet(read, read + BUDGET_GRACE - just));
}

#[tokio::test]
async fn a_round_takes_the_film_well_behind_the_reader_and_refuses_it_from_then_on() {
    let key = "itA:copy:0:a0";
    let (s, _dir) = registry("round", 2, &[(key, LIVE)]).await;
    let dir = s.root.join(session_dir(key));
    let mut playlist = String::from("#EXTM3U\n");
    for idx in 0..60 {
        let name = seg_name(idx);
        playlist.push_str(&format!("#EXTINF:10.0,\n{name}\n"));
        std::fs::write(dir.join(name), b"x").expect("a segment");
    }
    std::fs::write(dir.join("index.m3u8"), playlist).expect("the playlist");
    s.file(key, &seg_name(40)).await.expect("a segment read");

    s.reap_once().await;

    let session = s.inner.lock().await[key].clone();
    assert!(!dir.join(seg_name(12)).exists());
    assert!(session.window.is_pruned(12));
    assert!(dir.join(seg_name(13)).exists());
    assert!(!session.window.is_pruned(13));
}

#[tokio::test]
async fn prune_dir_removes_only_what_is_behind_the_cutoff() {
    let data = kroma_testing::temp_dir("hls-test-prune");
    let dir = data.path().join("s");
    std::fs::create_dir_all(&dir).expect("session dir");
    for name in [
        "seg_00001.m4s",
        "seg_00009.m4s",
        "seg_00010.m4s",
        "init.mp4",
        "index.m3u8",
    ] {
        std::fs::write(dir.join(name), b"x").expect("segment");
    }
    prune_dir(&dir, 10);
    assert!(!dir.join("seg_00001.m4s").exists());
    assert!(!dir.join("seg_00009.m4s").exists());
    assert!(dir.join("seg_00010.m4s").exists());
    assert!(dir.join("init.mp4").exists());
    assert!(dir.join("index.m3u8").exists());
}
