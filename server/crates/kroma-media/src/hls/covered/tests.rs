use super::super::naming::session_dir;
use super::super::retime::testing::{init, segment_at, shift_at, AUDIO, VIDEO};
use super::super::session::testing::{registry, LIVE, PLAYLIST};
use super::*;
use crate::VideoEngine;

fn produced(sessions: &Sessions, key: &str, playlist: &str) {
    let dir = sessions.root.join(session_dir(key));
    std::fs::write(dir.join("index.m3u8"), playlist).expect("the playlist");
    std::fs::write(dir.join("init.mp4"), init(&[VIDEO, AUDIO])).expect("the init");
    for (index, seconds) in [0, 6, 12].into_iter().enumerate() {
        let name = format!("seg_{index:05}.m4s");
        std::fs::write(dir.join(name), segment_at(seconds)).expect("a segment");
    }
}

fn answered_by(key: &str, seconds: u64) -> Answer {
    Answer {
        key: key.to_string(),
        shift: shift_at(seconds),
        first: seconds / 6,
    }
}

#[tokio::test]
async fn a_re_anchor_lands_in_the_session_that_already_produced_that_second() {
    let (s, _dir) = registry("covered", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);

    let covered = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await.expect("the session");

    assert_eq!(covered.answer.key, "itA:copy:0:a0");
    assert_eq!(covered.start, 12.0);
}

#[tokio::test]
async fn a_re_anchor_out_of_a_sibling_moves_its_clock_back_to_the_segment_it_begins_on() {
    let (s, _dir) = registry("covered-shift", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);

    let covered = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await.expect("the session");

    assert_eq!(covered.answer, answered_by("itA:copy:0:a0", 12));
}

#[tokio::test]
async fn a_sibling_whose_segment_carries_no_readable_clock_never_answers() {
    let (s, _dir) = registry("covered-unreadable", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);
    std::fs::write(
        s.root
            .join(session_dir("itA:copy:0:a0"))
            .join("seg_00002.m4s"),
        b"x",
    )
    .expect("a segment with no fragment");

    let covered = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await;

    assert!(covered.is_none());
}

async fn beginning_at(s: &Sessions, key: &str, seconds: f64) {
    let mut map = s.inner.lock().await;
    let session = map
        .get_mut(key)
        .and_then(Arc::get_mut)
        .expect("the session");
    session.start = crate::hls::start::Start::settled(seconds);
}

#[tokio::test]
async fn the_sibling_that_begins_closest_before_the_second_asked_for_answers() {
    let begun = [
        ("itA:copy:0:a0", 0.0),
        ("itA:copy:6:a0", 6.0),
        ("itA:copy:12:a0", 12.0),
    ];
    let (s, _dir) = registry("covered-closest", 8, &begun.map(|(key, _)| (key, LIVE))).await;
    for (key, seconds) in begun {
        produced(&s, key, PLAYLIST);
        beginning_at(&s, key, seconds).await;
    }

    let between = s.reuse("itA:copy:8:a0", 8.0, VideoEngine::Ffmpeg).await.expect("a sibling");
    let on_its_start = s.reuse("itA:copy:13:a0", 12.0, VideoEngine::Ffmpeg).await.expect("a sibling");

    assert_eq!(between.answer.key, "itA:copy:6:a0");
    assert_eq!(on_its_start.answer.key, "itA:copy:12:a0");
}

#[tokio::test]
async fn a_re_anchor_past_what_any_session_has_produced_starts_its_own() {
    let (s, _dir) = registry("covered-past", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);

    let covered = s.reuse("itA:copy:600:a0", 600.0, VideoEngine::Ffmpeg).await;

    assert!(covered.is_none());
}

#[tokio::test]
async fn a_session_producing_another_mode_never_answers_in_its_place() {
    let (s, _dir) = registry("covered-mode", 8, &[("itA:aac:0:a0", LIVE)]).await;
    produced(&s, "itA:aac:0:a0", PLAYLIST);

    let covered = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await;

    assert!(covered.is_none());
}

#[tokio::test]
async fn a_segment_the_reaper_has_already_taken_is_not_offered_in_its_place() {
    let (s, _dir) = registry("covered-pruned", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);
    std::fs::remove_file(
        s.root
            .join(session_dir("itA:copy:0:a0"))
            .join("seg_00002.m4s"),
    )
    .expect("the swept segment");

    let covered = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await;

    assert!(covered.is_none());
}

#[tokio::test]
async fn a_key_that_has_a_session_of_its_own_is_never_answered_by_a_sibling() {
    let (s, _dir) = registry(
        "covered-own",
        8,
        &[("itA:copy:0:a0", LIVE), ("itA:copy:12:a0", LIVE)],
    )
    .await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);
    produced(&s, "itA:copy:12:a0", PLAYLIST);

    let reused = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await;

    assert!(reused.is_none());
}

#[tokio::test]
async fn a_sibling_already_answering_a_key_answers_it_after_its_first_segment_is_swept() {
    let (s, _dir) = registry("covered-kept", 8, &[("itA:copy:0:a0", LIVE)]).await;
    produced(&s, "itA:copy:0:a0", PLAYLIST);
    s.serving
        .note("itA:copy:12:a0", answered_by("itA:copy:0:a0", 12))
        .await;
    std::fs::remove_file(
        s.root
            .join(session_dir("itA:copy:0:a0"))
            .join("seg_00002.m4s"),
    )
    .expect("the swept segment");

    let again = s.reuse("itA:copy:12:a0", 12.0, VideoEngine::Ffmpeg).await.expect("the sibling");

    assert_eq!(again.answer.key, "itA:copy:0:a0");
    assert_eq!(again.start, 12.0);
}

#[tokio::test]
async fn a_key_answered_by_another_session_is_forgotten_when_that_one_goes() {
    let serving = Serving::default();
    serving
        .note("itA:copy:300:a0", answered_by("itA:copy:0:a0", 300))
        .await;

    serving.keep_only(&HashMap::new()).await;

    assert_eq!(serving.answering("itA:copy:300:a0").await, None);
}
