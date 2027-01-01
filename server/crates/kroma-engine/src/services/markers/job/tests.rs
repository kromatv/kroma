use std::path::Path;

use kroma_media::VideoEngine;

use super::*;
use crate::domain::flags::{Audience, Flag};
use crate::services::fingerprint::test_support::{episode_wav, melody, with_a_picture};
use crate::services::flags;
use crate::services::jobs::RunHandle;
use crate::services::markers::test_support::credits_clip;
use crate::state::SharedState;
use crate::test_support::{seed_show_episode, test_state};

const COLD_OPENS_S: [f32; 3] = [4.0, 8.0, 12.0];
const THEME_S: f32 = 20.0;
const BODY_S: f32 = 90.0;
const CREDITS_S: f32 = 25.0;

fn set_mode(state: &SharedState, mode: &str) {
    use kroma_module_host::HostCtx as _;
    state.set_settings(std::collections::BTreeMap::from([(
        "introDetection".to_string(),
        serde_json::json!(mode),
    )]));
}

fn seed_episode(state: &SharedState, n: usize, path: &Path, duration_ms: u64) {
    let id = format!("ep-{n}");
    if n == 1 {
        seed_show_episode(state, "shw", &id);
    } else {
        state
            .db
            .execute(
                &format!(
                    "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
                     VALUES ('{id}','episode','{id}','wav','lib-shows','shw',1,{n},'t')"
                ),
                [],
            )
            .unwrap();
    }
    put_at(state, n, (path, duration_ms));
}

fn put_at(state: &SharedState, n: usize, (path, duration_ms): (&Path, u64)) {
    let id = format!("ep-{n}");
    state
        .db
        .get()
        .unwrap()
        .execute_batch(&format!(
            "UPDATE items SET abs_path = '{p}', duration_ms = {duration_ms} WHERE id = '{id}'; \
             UPDATE files SET abs_path = '{p}' WHERE item_id = '{id}';",
            p = path.to_string_lossy()
        ))
        .unwrap();
}

fn seed_season(state: &SharedState, dir: &Path) -> Season {
    seed_episodes(state, dir, &COLD_OPENS_S)
}

fn seed_episodes(state: &SharedState, dir: &Path, cold_opens_s: &[f32]) -> Season {
    for (i, cold) in cold_opens_s.iter().enumerate() {
        add_episode(state, dir, (i, *cold));
    }
    season_of(state)
}

fn add_episode(state: &SharedState, dir: &Path, (i, cold): (usize, f32)) {
    let path = dir.join(format!("ep-{}.wav", i + 1));
    let parts = [
        melody(i as u32, cold),
        melody(1_000, THEME_S),
        melody(100 + i as u32, BODY_S),
        melody(2_000, CREDITS_S),
    ];
    let duration_ms = episode_wav(&path, &parts);
    seed_episode(state, i + 1, &path, duration_ms);
}

fn make_silent_unseen(path: &Path) {
    let before = std::fs::metadata(path).unwrap();
    std::fs::write(path, vec![0; before.len() as usize]).unwrap();
    let file = std::fs::File::options().append(true).open(path).unwrap();
    file.set_modified(before.modified().unwrap()).unwrap();
}

fn season_of(state: &SharedState) -> Season {
    db::get_show(&state.db, "shw")
        .unwrap()
        .unwrap()
        .seasons
        .remove(0)
}

fn marker(state: &SharedState, id: &str, kind: &str) -> Option<(i64, i64, String)> {
    state
        .db
        .query_row(
            &format!("SELECT start_ms, end_ms, source FROM markers WHERE item_id = '{id}' AND kind = '{kind}'"),
            [],
            |r| <(i64, i64, String)>::try_from(r),
        )
        .ok()
}

#[test]
fn every_episode_gets_the_theme_its_season_shares_after_its_own_cold_open() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-intro");
    set_mode(&state, "fingerprint");
    let season = seed_season(&state, dir.path());

    let written = detect_season(&JobContext::for_test(state.clone()), &season).unwrap();

    assert_eq!(written, 6);
    for (i, cold) in COLD_OPENS_S.iter().enumerate() {
        let (start, end, source) = marker(&state, &format!("ep-{}", i + 1), "intro").unwrap();
        assert!(
            (start - (cold * 1000.0) as i64).abs() <= 2_000,
            "ep {i}: {start}"
        );
        assert!(
            (end - ((cold + THEME_S) * 1000.0) as i64).abs() <= 2_000,
            "ep {i}: {end}"
        );
        assert_eq!(source, "fingerprint");
    }
}

#[test]
fn the_credits_every_episode_ends_on_run_to_the_end_of_the_file() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-credits");
    set_mode(&state, "fingerprint");
    let season = seed_season(&state, dir.path());

    detect_season(&JobContext::for_test(state.clone()), &season).unwrap();

    for (i, cold) in COLD_OPENS_S.iter().enumerate() {
        let credits_at = ((cold + THEME_S + BODY_S) * 1000.0) as i64;
        let (start, end, _) = marker(&state, &format!("ep-{}", i + 1), "credits").unwrap();
        assert!((start - credits_at).abs() <= 2_000, "ep {i}: {start}");
        assert!(
            (end - (credits_at + (CREDITS_S * 1000.0) as i64)).abs() <= 200,
            "ep {i}: {end}"
        );
    }
}

#[test]
fn a_season_that_gets_one_more_listens_to_that_one_alone() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-grows");
    set_mode(&state, "fingerprint");
    let ctx = JobContext::for_test(state.clone());
    detect_season(&ctx, &seed_episodes(&state, dir.path(), &COLD_OPENS_S[..2])).unwrap();
    let before = marker(&state, "ep-1", "intro").unwrap();
    for heard in ["ep-1.wav", "ep-2.wav"] {
        make_silent_unseen(&dir.path().join(heard));
    }

    add_episode(&state, dir.path(), (2, COLD_OPENS_S[2]));
    detect_season(&ctx, &season_of(&state)).unwrap();

    assert_eq!(marker(&state, "ep-1", "intro"), Some(before));
    let (start, _, _) = marker(&state, "ep-3", "intro").unwrap();
    assert!((start - 12_000).abs() <= 2_000, "{start}");
}

#[test]
fn kv1_and_ffmpeg_hear_the_same_theme_in_the_episodes_each_of_them_reads() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-engines");
    set_mode(&state, "fingerprint");
    flags::choose(&state, Flag::Kv1, &Audience::Everyone);
    let season = seed_season(&state, dir.path());
    for (n, episode) in (1..).zip(&season.episodes).skip(1) {
        let sound = Path::new(episode.abs_path.as_deref().unwrap());
        let lasting_ms = episode.duration_ms.unwrap();
        let film = with_a_picture(sound, lasting_ms as f64 / 1000.0);
        put_at(&state, n, (&film, lasting_ms));
    }

    let written = detect_season(&JobContext::for_test(state.clone()), &season_of(&state));

    assert_eq!(written.unwrap(), 6);
    for (n, cold) in (1..).zip(COLD_OPENS_S) {
        let (start, _, _) = marker(&state, &format!("ep-{n}"), "intro").unwrap();
        assert!((start - (cold * 1000.0) as i64).abs() <= 2_000, "{n}: {start}");
    }
}

#[test]
fn an_episode_that_cannot_be_decoded_fails_the_season_and_the_others_keep_their_markers() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-broken");
    set_mode(&state, "fingerprint");
    seed_season(&state, dir.path());
    let broken = dir.path().join("ep-4.wav");
    std::fs::write(&broken, b"not audio").unwrap();
    seed_episode(&state, 4, &broken, 150_000);

    let err = detect_season(&JobContext::for_test(state.clone()), &season_of(&state)).unwrap_err();

    assert!(err.to_string().contains("1 of 4"), "{err:#}");
    assert!(marker(&state, "ep-1", "intro").is_some());
    assert!(marker(&state, "ep-4", "intro").is_none());
}

#[test]
fn a_new_run_drops_what_an_older_detection_wrote_and_keeps_a_manual_marker() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-rerun");
    let path = dir.path().join("ep-1.mkv");
    std::fs::write(&path, b"not really a video").unwrap();
    seed_episode(&state, 1, &path, 1_200_000);
    db::set_marker(
        &state.db,
        "ep-1",
        MarkerKind::Intro,
        0,
        600_000,
        "fingerprint",
    )
    .unwrap();
    db::set_marker(
        &state.db,
        "ep-1",
        MarkerKind::Credits,
        1_100_000,
        1_200_000,
        "manual",
    )
    .unwrap();
    set_mode(&state, "chapters");

    detect_season(&JobContext::for_test(state.clone()), &season_of(&state)).unwrap();

    assert_eq!(marker(&state, "ep-1", "intro"), None);
    assert_eq!(
        marker(&state, "ep-1", "credits").map(|m| m.2),
        Some("manual".to_string())
    );
}

#[test]
fn detection_turned_off_writes_nothing() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-off");
    set_mode(&state, "off");
    let season = seed_season(&state, dir.path());

    let written = detect_season(&JobContext::for_test(state), &season).unwrap();

    assert_eq!(written, 0);
}

#[test]
fn a_season_is_read_on_a_quarter_of_the_cores() {
    assert_eq!(
        [1, 7, 8, 4 * MAX_WORKERS, 1_000].map(workers),
        [1, 1, 2, MAX_WORKERS, MAX_WORKERS]
    );
}

#[test]
fn the_picture_is_read_when_neither_a_chapter_nor_the_audio_settled_the_credits() {
    let plan = Plan {
        fingerprinting: true,
        pictures: true,
        ffprobe: true,
        engine: VideoEngine::Ffmpeg,
        workers: 1,
    };
    let read = |chapters: Vec<(MarkerKind, u64, u64)>, error: Option<anyhow::Error>| EpData {
        chapters,
        duration_ms: 1_000_000,
        start: None,
        end: None,
        error,
    };
    let data = [
        read(Vec::new(), None),
        read(vec![(MarkerKind::Credits, 900_000, 1_000_000)], None),
        read(vec![(MarkerKind::Intro, 0, 60_000)], None),
        read(Vec::new(), Some(anyhow!("unreadable"))),
        read(Vec::new(), None),
    ];
    let mut found = vec![Found::default(); data.len()];
    found[4].credits = Some((900_000, 1_000_000));

    assert_eq!(
        in_doubt(&data, &found, plan),
        [Some(1_000_000), None, Some(1_000_000), None, None]
    );
    assert_eq!(
        in_doubt(
            &data,
            &found,
            Plan {
                pictures: false,
                ..plan
            }
        ),
        [None; 5]
    );
}

#[test]
fn a_length_reads_in_minutes_and_seconds() {
    assert_eq!(rng((65_000, 3_725_999)), "1:05\u{2013}62:05");
}

#[test]
fn two_episodes_are_enough_to_hear_what_they_share() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-pair");
    set_mode(&state, "fingerprint");
    let season = seed_episodes(&state, dir.path(), &COLD_OPENS_S[..2]);

    let written = detect_season(&JobContext::for_test(state), &season).unwrap();

    assert_eq!(written, 4);
}

#[test]
fn reading_the_chapters_alone_hears_nothing() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-chapters");
    set_mode(&state, "chapters");
    let season = seed_season(&state, dir.path());

    let written = detect_season(&JobContext::for_test(state), &season).unwrap();

    assert_eq!(written, 0);
}

#[test]
fn the_only_episode_of_a_season_has_its_credits_read_from_the_picture() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-single");
    seed_episode(&state, 1, &credits_clip(dir.path(), 70), 70_000);

    let written = ["chapters", "fingerprint"].map(|mode| {
        set_mode(&state, mode);
        detect_season(&JobContext::for_test(state.clone()), &season_of(&state)).unwrap()
    });

    assert_eq!(written, [0, 1]);
    assert_eq!(marker(&state, "ep-1", "credits").unwrap().2, "video");
}

#[test]
fn a_cancelled_season_writes_nothing_and_is_not_taken_for_done() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("season-cancelled");
    set_mode(&state, "fingerprint");
    let season = seed_season(&state, dir.path());
    let handle = std::sync::Arc::new(RunHandle::new("r".into(), "k".into()));
    handle.request_cancel();

    let detected = detect_season(&JobContext::from_handle(state.clone(), handle), &season);

    assert_eq!(detected.unwrap_err().to_string(), "cancelled");
    let markers: i64 = state.db.value("SELECT count(*) FROM markers", []).unwrap();
    assert_eq!(markers, 0);
}

#[test]
fn an_episode_with_no_file_or_no_length_is_left_out() {
    let state = test_state();
    seed_episode(&state, 1, Path::new("/shows/ep-1.mkv"), 1);
    seed_episode(&state, 2, Path::new("/shows/ep-2.mkv"), 0);
    seed_episode(&state, 3, Path::new("/shows/ep-3.mkv"), 1);
    let mut season = season_of(&state);
    season.episodes[2].abs_path = None;

    let read: Vec<&str> = playable(&season).iter().map(|e| e.id.as_str()).collect();

    assert_eq!(read, ["ep-1"]);
}
