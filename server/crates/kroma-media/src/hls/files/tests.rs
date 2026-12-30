use super::super::naming::session_dir;
use super::super::retime::testing::shift_at;
use super::super::session::testing::{LIVE, PLAYLIST as WRITTEN, registry};
use super::*;

const FROM_THE_START: &str = "itA:copy:0:a0";

async fn written(name: &str) -> (Sessions, kroma_testing::TempDir) {
    let (sessions, dir) = registry(name, 8, &[(FROM_THE_START, LIVE)]).await;
    let at = sessions.root.join(session_dir(FROM_THE_START));
    std::fs::write(at.join(PLAYLIST), WRITTEN).expect("write the playlist");
    (sessions, dir)
}

#[tokio::test]
async fn a_segment_starts_where_the_film_before_it_ends() {
    let (sessions, _dir) = written("starts").await;

    let first = sessions.starts_at(FROM_THE_START, "seg_00000.m4s").await;
    let last = sessions.starts_at(FROM_THE_START, "seg_00002.m4s").await;

    assert_eq!(first, Some(0.0));
    assert_eq!(last, Some(12.0));
}

#[tokio::test]
async fn segments_sent_as_one_start_where_the_first_of_them_does() {
    let (sessions, _dir) = written("starts-in-one").await;

    let several = sessions
        .starts_at(FROM_THE_START, "seg_00001-00002.m4s")
        .await;

    assert_eq!(several, Some(6.0));
}

#[tokio::test]
async fn a_segment_answered_by_another_session_starts_where_that_one_wrote_it() {
    let (sessions, _dir) = written("starts-elsewhere").await;
    let answer = Answer {
        key: FROM_THE_START.to_string(),
        shift: shift_at(6),
        first: 1,
    };
    sessions.serving.note("itA:copy:6:a0", answer).await;

    let starts_at = sessions.starts_at("itA:copy:6:a0", "seg_00002.m4s").await;

    assert_eq!(starts_at, Some(12.0));
}

#[tokio::test]
async fn a_file_that_is_no_segment_or_was_never_written_starts_nowhere() {
    let (sessions, _dir) = written("starts-nowhere").await;

    for name in ["init.mp4", "index.m3u8", "seg_00009.m4s"] {
        assert_eq!(
            sessions.starts_at(FROM_THE_START, name).await,
            None,
            "{name}"
        );
    }
    assert_eq!(
        sessions.starts_at("itB:copy:0:a0", "seg_00001.m4s").await,
        None
    );
}

#[tokio::test]
async fn a_part_ffmpeg_wrote_whole_and_a_file_that_is_no_segment_are_sent_as_written() {
    let (sessions, _dir) = written("sent-as-written").await;
    let at = sessions.root.join(session_dir(FROM_THE_START));
    std::fs::write(at.join("seg_00001.m4s"), b"film").expect("write the segment");
    std::fs::write(at.join("fonts.bin"), b"fonts").expect("write the file");

    let part = sessions.file(FROM_THE_START, "seg_00001.0of4.m4s").await;
    let last = sessions.file(FROM_THE_START, "seg_00001.3of4.m4s").await;
    let other = sessions.file(FROM_THE_START, "fonts.bin").await;

    assert_eq!(part.map(|(bytes, _)| bytes), Some(b"film".to_vec()));
    assert_eq!(last.map(|(bytes, _)| bytes), Some(Vec::new()));
    assert_eq!(other.map(|(bytes, _)| bytes), Some(b"fonts".to_vec()));
}

#[test]
fn a_file_reaches_as_far_as_the_last_segment_in_it() {
    let reached = [
        ("seg_00007.m4s", Some(7)),
        ("seg_00003-00007.m4s", Some(7)),
        ("seg_00004.1of4.m4s", Some(4)),
        ("seg_00005.2of4.rest.m4s", Some(5)),
        ("init.mp4", None),
        ("index.m3u8", None),
    ];

    for (name, last) in reached {
        assert_eq!(last_segment_of(name), last, "{name}");
    }
}
