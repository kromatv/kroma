use std::sync::Arc;

use kv1::{Film, Wanted};

use super::super::hwaccel::devices::{SOFTWARE, VAAPI};
use super::super::hwaccel::HwAccel;
use super::super::naming::{seg_name, session_dir};
use super::super::progress;
use super::super::session::testing::{registry, LIVE, PLAYLIST};
use super::super::software::Effort;
use super::super::Rung;
use super::*;

fn plan(key: &str, mode: StreamMode, accel: HwAccel) -> Plan {
    Plan::new(
        key,
        1,
        mode,
        Pipeline {
            accel,
            effort: Effort::Realtime,
        },
        Some((3840, 2160)),
        Some(4242),
        30.0,
    )
}

fn seeded_dir(name: &str) -> (kroma_testing::TempDir, std::path::PathBuf) {
    let data = kroma_testing::temp_dir(name);
    let dir = data.path().join("s");
    std::fs::create_dir_all(&dir).expect("session dir");
    (data, dir)
}

fn seen(plan: Plan, dir: std::path::PathBuf) -> Seen {
    Seen {
        plan,
        shelf: Shelf::Folder(dir),
        is_running: true,
        start_secs: 0.0,
        share_at_work: 1.0,
        resting: None,
    }
}

#[test]
fn a_downscale_reports_the_box_it_is_fitting_the_picture_into() {
    let (_data, dir) = seeded_dir("hls-live-box");
    let mode = StreamMode::new(VideoMode::H264At(Rung::P1080), AudioMode::Aac);

    let t = seen(plan("it1:h264-1080-aac:30:a1", mode, VAAPI), dir).report();

    assert_eq!(t.video, "h264-1080");
    assert_eq!((t.target_width, t.target_height), (Some(1920), Some(1080)));
    assert_eq!((t.source_width, t.source_height), (Some(3840), Some(2160)));
    assert!(t.transcodes_video);
    assert!(t.transcodes_audio);
    assert_eq!(t.accel, "vaapi");
    assert!(!t.on_the_cpu);
    assert_eq!(t.item_id, "it1");
    assert_eq!(t.pid, Some(4242));
}

#[test]
fn a_stream_copy_says_it_is_costing_the_box_nothing() {
    let (_data, dir) = seeded_dir("hls-live-copy");
    let mode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);

    let t = seen(plan("it1:copy:0:a1", mode, SOFTWARE), dir).report();

    assert_eq!(t.video, "copy");
    assert!(!t.transcodes_video);
    assert!(!t.transcodes_audio);
    assert_eq!((t.target_width, t.target_height), (None, None));
    assert!(
        t.on_the_cpu,
        "software is the pipeline even where nothing re-encodes"
    );
}

#[test]
fn what_ffmpeg_writes_is_said_to_be_made_by_it() {
    let (_data, dir) = seeded_dir("hls-live-ffmpeg");
    let mode = StreamMode::new(VideoMode::Copy, AudioMode::Aac);

    let t = seen(plan("it1:aac:0:a1", mode, VAAPI), dir).report();

    assert_eq!(t.engine, "ffmpeg");
}

#[tokio::test]
async fn a_film_read_here_is_said_to_be_made_by_kv1_from_where_it_was_begun() {
    let dir = kroma_testing::temp_dir("hls-live-kv1");
    let film = Film::open(&kroma_testing::clip(dir.path()), &[(0, Wanted::Kept)]).expect("a film");
    let showing = Arc::new(film.from(2.0).expect("a showing of it"));
    let shelf = Shelf::of(&showing);
    let mode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);
    let made = shelf.read(&seg_name(0)).await.expect("a segment");

    let t = Seen {
        shelf: shelf.clone(),
        start_secs: showing.start(),
        share_at_work: 0.5,
        ..seen(plan("it1:copy:2:a0", mode, VAAPI), dir.path().to_owned())
    }
    .report();

    let lasting = showing.lasting().next().expect("one segment");
    assert_eq!(t.engine, "kv1");
    assert_eq!(t.speed, shelf.progress().speed);
    assert_eq!((t.segments, t.bytes), (1, made.len() as u64));
    assert_eq!(t.out_time_ms, ((showing.start() + lasting) * 1000.0) as u64);
}

#[test]
fn the_rate_the_encoder_is_holding_comes_from_the_progress_file() {
    let (_data, dir) = seeded_dir("hls-live-speed");
    std::fs::write(
        dir.join(progress::FILE),
        "frame=300\nfps=25.00\nout_time_us=12000000\ndrop_frames=2\n\
         speed=0.42x\nprogress=continue\n",
    )
    .expect("progress file");

    let mode = StreamMode::new(VideoMode::H264, AudioMode::Aac);
    let t = seen(plan("it1:h264-aac:0:a1", mode, SOFTWARE), dir).report();

    assert!(
        (t.speed - 0.42).abs() < 1e-3,
        "the box is losing to the film"
    );
    assert_eq!(t.frames, 300);
    assert_eq!(t.dropped, 2);
    assert_eq!(t.out_time_ms, 12_000);
}

#[test]
fn a_seek_reports_the_keyframe_ffmpeg_started_from_beside_the_anchor_asked_for() {
    let (_data, dir) = seeded_dir("hls-live-start");
    let mode = StreamMode::new(VideoMode::H264, AudioMode::Aac);

    let t = Seen {
        start_secs: 27.5,
        ..seen(plan("it1:h264-aac:30:a1", mode, SOFTWARE), dir)
    }
    .report();

    assert_eq!(t.anchor_secs, 30.0);
    assert_eq!(t.start_secs, 27.5);
}

#[test]
fn a_session_with_no_progress_file_yet_reports_zeroes_rather_than_nothing() {
    let (_data, dir) = seeded_dir("hls-live-early");
    let mode = StreamMode::new(VideoMode::H264, AudioMode::Copy);

    let t = seen(plan("it1:h264-copy:0:a1", mode, SOFTWARE), dir).report();

    assert_eq!(t.speed, 0.0);
    assert_eq!(t.segments, 0);
    assert!(t.running);
}

#[test]
fn segments_are_counted_apart_from_everything_else_in_the_directory() {
    let (_data, dir) = seeded_dir("hls-live-stats");
    for name in ["seg_00001.m4s", "seg_00002.m4s", "init.mp4", "index.m3u8"] {
        std::fs::write(dir.join(name), vec![b'x'; 100]).expect("file");
    }

    let (segments, bytes) = dir_stats(&dir);

    assert_eq!(segments, 2);
    assert_eq!(
        bytes, 400,
        "every file counts toward the disk it is holding"
    );
}

#[test]
fn a_finished_run_stops_reading_as_running() {
    let (_data, dir) = seeded_dir("hls-live-done");
    std::fs::write(
        dir.join(progress::FILE),
        "frame=9\nspeed=2.0x\nprogress=end\n",
    )
    .expect("progress file");

    let mode = StreamMode::new(VideoMode::Copy, AudioMode::Aac);
    let t = seen(plan("it1:aac:0:a1", mode, SOFTWARE), dir).report();

    assert!(!t.running);
}

#[tokio::test]
async fn a_session_runs_until_its_encoder_ends() {
    let (s, _dir) = registry(
        "live-ended",
        8,
        &[("itA:copy:0:a0", LIVE), ("itB:copy:0:a0", LIVE)],
    )
    .await;
    let ended = s.inner.lock().await["itB:copy:0:a0"].clone();
    ended
        .child()
        .await
        .expect("ffmpeg")
        .kill()
        .await
        .expect("end the encoder");

    let mut told: Vec<_> = s
        .live()
        .await
        .into_iter()
        .map(|t| (t.item_id, t.running))
        .collect();
    told.sort();

    assert_eq!(told, [("itA".to_owned(), true), ("itB".to_owned(), false)]);
}

#[cfg(unix)]
#[tokio::test]
async fn a_session_at_rest_says_whether_it_waits_for_a_play_or_for_its_viewer() {
    let (s, _dir) = registry(
        "live-resting",
        8,
        &[
            ("itA:copy:0:a0", LIVE),
            ("itB:copy:0:a0", LIVE),
            ("itC:copy:0:a0", LIVE),
        ],
    )
    .await;
    let playlist = s.root.join(session_dir("itA:copy:0:a0")).join("index.m3u8");
    std::fs::write(playlist, PLAYLIST).expect("write the playlist");

    s.rest_until_played("itA:copy:0:a0").await;
    s.rest_item("itB").await;

    let mut told: Vec<_> = s
        .live()
        .await
        .into_iter()
        .map(|t| (t.item_id, t.resting))
        .collect();
    told.sort_by(|(a, _), (b, _)| a.cmp(b));
    let expected = [
        ("itA".to_owned(), Some(Resting::BeforePlay)),
        ("itB".to_owned(), Some(Resting::Unread)),
        ("itC".to_owned(), None),
    ];
    assert_eq!(told, expected);
}
