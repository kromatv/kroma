use std::time::Duration;

use super::leading::testing::shown;
use super::naming::session_dir;
use super::retime::testing::decode_times;
use super::session::testing::{registry, LIVE, PLAYLIST};
use super::*;
use crate::{VideoEngine, input};

mod midway;

const COPY: StreamMode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);

fn engine(root: &Path) -> HlsEngine {
    HlsEngine::new(root.join("hls"), 2, 0)
}

fn asked<'a>(input: &'a Path, anchor: u64) -> Asked<'a> {
    Asked {
        item_id: "it1",
        input: input.to_str().unwrap(),
        opener: None,
        audio: 0,
        mode: COPY,
        anchor,
        source: Some((320, 180)),
        engine: VideoEngine::Ffmpeg,
        speech: None,
    }
}

async fn remux(engine: &HlsEngine, input: &Path) -> String {
    engine
        .master(asked(input, 0))
        .await
        .expect("a playlist out of a file ffmpeg can read")
        .0
}

async fn finished_playlist(engine: &HlsEngine) -> String {
    finished_playlist_at(engine, 0).await
}

async fn finished_playlist_at(engine: &HlsEngine, anchor: u64) -> String {
    for _ in 0..200 {
        let Some((bytes, _)) = engine.file("it1", COPY, anchor, 0, "index.m3u8").await else {
            panic!("the session went away while its playlist was being read");
        };
        let text = String::from_utf8(bytes).expect("a text playlist");
        if text.contains("#EXT-X-ENDLIST") {
            return text;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("the remux never finished the clip");
}

#[tokio::test]
async fn the_length_a_file_carries_is_read_once_and_kept() {
    let dir = kroma_testing::temp_dir("hls-duration");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let path = input.to_str().unwrap();

    let first = engine.input_duration_ms(path).await;
    let again = engine.input_duration_ms(path).await;

    assert_eq!(first, again);
    assert!(
        matches!(first, Some(ms) if (4_000..6_000).contains(&ms)),
        "read {first:?} off a five second clip"
    );
}

#[tokio::test]
async fn a_file_nothing_can_open_has_no_length_and_is_not_probed_twice() {
    let dir = kroma_testing::temp_dir("hls-no-duration");
    let engine = engine(dir.path());

    let first = engine.input_duration_ms("/nowhere/absent.mkv").await;
    let again = engine.input_duration_ms("/nowhere/absent.mkv").await;

    assert_eq!(first, None);
    assert_eq!(again, None);
}

#[tokio::test]
async fn what_a_session_wrote_is_what_the_cache_weighs() {
    let dir = kroma_testing::temp_dir("hls-bytes");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());

    remux(&engine, &input).await;

    assert!(engine.cache_bytes() > 0);
}

#[tokio::test]
async fn the_disk_budget_is_retuned_without_restarting_the_engine() {
    let dir = kroma_testing::temp_dir("hls-budget");
    let engine = engine(dir.path());

    engine.set_cache_budget(4 * 1024 * 1024);
    engine.spawn_reaper();

    assert_eq!(engine.cache_bytes(), 0);
}

#[tokio::test]
async fn a_running_remux_says_what_it_is_producing_and_on_what_silicon() {
    let dir = kroma_testing::temp_dir("hls-live");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());

    remux(&engine, &input).await;

    let live = engine.live().await;
    assert_eq!(live.len(), 1);
    assert_eq!(live[0].item_id, "it1");
    assert_eq!(live[0].video, "copy");
    assert_eq!(live[0].audio, "copy");
    assert_eq!(live[0].source_width, Some(320));
    assert!(!live[0].transcodes_video);
}

#[test]
fn the_pipeline_this_host_settled_on_comes_with_the_reason_for_it() {
    ask_ffmpeg();

    let hardware = HlsEngine::hardware();

    assert!(!hardware.reason.is_empty());
    assert_eq!(hardware.accel, HlsEngine::hardware().accel);
}

#[tokio::test]
async fn a_child_name_reaching_out_of_the_session_is_refused_outright() {
    let dir = kroma_testing::temp_dir("hls-escape");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;

    let escaped = engine.file("it1", COPY, 0, 0, "../../etc/passwd").await;

    assert!(escaped.is_none());
}

#[tokio::test]
async fn a_finished_remux_is_seekable_vod_rather_than_a_live_edge() {
    let dir = kroma_testing::temp_dir("hls-endlist");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;

    let finished = finished_playlist(&engine).await;

    assert!(finished.contains("#EXT-X-TARGETDURATION"));
    assert!(finished.contains("seg_00000.m4s"));
}

#[tokio::test]
async fn a_segment_served_out_of_a_session_knows_what_it_is() {
    let dir = kroma_testing::temp_dir("hls-segment");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;
    finished_playlist(&engine).await;

    let init = engine.file("it1", COPY, 0, 0, "init.mp4").await;
    let segment = engine.file("it1", COPY, 0, 0, "seg_00000.m4s").await;

    assert_eq!(init.map(|(_, ct)| ct), Some("video/mp4"));
    assert_eq!(segment.map(|(_, ct)| ct), Some("video/iso.segment"));
}

#[tokio::test]
async fn a_film_opens_on_short_segments_and_goes_on_in_longer_ones() {
    let dir = kroma_testing::temp_dir("hls-opening");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    remux(&engine, &input).await;

    let playlist = finished_playlist(&engine).await;

    let names: Vec<_> = playlist
        .lines()
        .filter(|line| line.ends_with(".m4s"))
        .collect();
    assert_eq!(
        names,
        [
            "seg_00000.m4s",
            "seg_00001.m4s",
            "seg_00002.m4s",
            "seg_00003-00005.m4s",
            "seg_00006-00008.m4s",
            "seg_00009.m4s",
        ]
    );
}

#[tokio::test]
async fn a_joined_name_is_answered_with_every_segment_it_joins() {
    let dir = kroma_testing::temp_dir("hls-joined");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    remux(&engine, &input).await;
    finished_playlist(&engine).await;
    let mut alone = Vec::new();
    for name in ["seg_00003.m4s", "seg_00004.m4s", "seg_00005.m4s"] {
        let (bytes, _) = engine.file("it1", COPY, 0, 0, name).await.expect(name);
        alone.extend(bytes);
    }

    let joined = engine.file("it1", COPY, 0, 0, "seg_00003-00005.m4s").await;

    assert_eq!(joined, Some((alone, "video/iso.segment")));
}

#[tokio::test]
async fn the_beginning_of_a_film_is_what_the_names_in_its_playlist_are_answered_with() {
    let dir = kroma_testing::temp_dir("hls-beginning");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    let beginning = engine
        .beginning(asked(&input, 0))
        .await
        .expect("a beginning out of a file ffmpeg can read");

    let (init, parts) = beginning.files.split_first().expect("the init");
    assert_eq!((init.name.as_str(), init.seconds), ("init.mp4", 0.0));
    assert_eq!(parts.len(), 8);
    let seconds: f64 = parts.iter().map(|part| part.seconds).sum();
    assert!((4.0..4.2).contains(&seconds), "{seconds}");
    for file in &beginning.files {
        assert!(beginning.playlist.contains(&file.name), "{}", file.name);
        let (bytes, _) = engine
            .file("it1", COPY, 0, 0, &file.name)
            .await
            .expect("a name out of the playlist");
        assert_eq!(file.bytes, bytes, "{}", file.name);
    }
}

async fn played(engine: &HlsEngine, anchor: u64, playlist: &str) -> Vec<u8> {
    let mut film = Vec::new();
    let names = playlist.lines().filter(|line| line.ends_with(".m4s"));
    for name in std::iter::once("init.mp4").chain(names) {
        let answer = engine.file("it1", COPY, anchor, 0, name).await;
        film.extend(answer.expect(name).0);
    }
    film
}

async fn plays_the_same_in_parts(dir: &Path, asked: Asked<'_>) {
    let engine = engine(dir);
    let anchor = asked.anchor;
    let first = engine.beginning(Asked { ..asked }).await.expect("a beginning");
    let whole = finished_playlist_at(&engine, anchor).await;
    let (parts, start) = engine.parts(asked).await.expect("a playlist");

    let in_parts = played(&engine, anchor, &parts).await;

    assert_eq!(start, first.start);
    let told = first.playlist.trim_suffix("#EXT-X-ENDLIST\n");
    let (_, told) = told.split_once("#EXTINF:").expect("a first part");
    assert!(parts.contains(told), "{told} is not in {parts}");
    assert!(parts.contains(".rest.m4s"), "{parts}");
    let whole = played(&engine, anchor, &whole).await;
    let whole = decoded(dir, "whole.mp4", &whole);
    let in_parts = decoded(dir, "parts.mp4", &in_parts);
    assert_eq!(seen_and_heard(&in_parts), seen_and_heard(&whole));
}

// ffmpeg places the first sound of a segment to a fraction of a millisecond.
fn seen_and_heard(decoded: &str) -> Vec<&str> {
    decoded
        .lines()
        .filter(|line| !line.starts_with('#'))
        .map(|line| match line.strip_prefix("1,") {
            Some(sound) => sound.rsplit_once(',').map_or(sound, |(_, hash)| hash),
            None => line,
        })
        .collect()
}

#[tokio::test]
async fn a_player_decodes_the_same_film_out_of_the_parts_as_out_of_the_whole() {
    let dir = kroma_testing::temp_dir("hls-parts");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);

    plays_the_same_in_parts(dir.path(), asked(&input, 0)).await;
}

#[tokio::test]
async fn a_film_taken_up_midway_is_the_same_in_parts() {
    let dir = kroma_testing::temp_dir("hls-parts-midway");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);

    plays_the_same_in_parts(dir.path(), asked(&input, 7)).await;
}

#[tokio::test]
async fn a_film_read_here_is_the_same_in_parts() {
    let dir = kroma_testing::temp_dir("hls-parts-here");
    let input = keyed_every_ten_seconds(dir.path());

    for anchor in [0, 7] {
        let asked = Asked { engine: VideoEngine::Kv1, ..asked(&input, anchor) };
        plays_the_same_in_parts(dir.path(), asked).await;
    }
}

#[tokio::test]
async fn a_segment_of_a_film_read_here_is_made_once_for_all_its_parts() {
    let dir = kroma_testing::temp_dir("hls-parts-once");
    let input = keyed_every_ten_seconds(dir.path());
    let engine = engine(dir.path());
    let asked = Asked { engine: VideoEngine::Kv1, ..asked(&input, 0) };
    let (parts, _) = engine.parts(asked).await.expect("a playlist");
    let before = engine.live().await[0].segments;

    played(&engine, 0, &parts).await;

    assert!(parts.matches("seg_00000.").count() > 2, "{parts}");
    assert_eq!(engine.live().await[0].segments, before + 2);
}

#[tokio::test]
async fn a_film_taken_up_midway_opens_on_nothing_shown_before_its_keyframe() {
    let dir = kroma_testing::temp_dir("hls-open-groups");
    let input = in_open_groups(dir.path());
    let engine = engine(dir.path());

    let first = engine.beginning(asked(&input, 7)).await.expect("a beginning");

    for name in ["prelude_00000.m4s", "seg_00000.m4s"] {
        let (opening, _) = engine.file("it1", COPY, 7, 0, name).await.expect(name);
        let shown: Vec<_> = shown(&opening).iter().map(|shown| shown.presented).collect();
        assert_eq!(shown.first(), shown.iter().min(), "{name}: {shown:?}");
    }
    assert!((6.0..7.0).contains(&first.start), "{}", first.start);
}

#[tokio::test]
async fn a_picture_that_is_re_encoded_is_listed_as_it_is_cut() {
    let dir = kroma_testing::temp_dir("hls-parts-encoded");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    let re_encoded = Asked {
        mode: StreamMode::new(VideoMode::H264, AudioMode::Copy),
        ..asked(&input, 0)
    };

    let (playlist, _) = engine.parts(re_encoded).await.expect("a playlist");

    assert!(playlist.contains("seg_00000.0of4.m4s"), "{playlist}");
    assert!(!playlist.contains("prelude"), "{playlist}");
}

#[tokio::test]
async fn a_film_shorter_than_its_opening_parts_is_listed_as_ffmpeg_cut_it() {
    let dir = kroma_testing::temp_dir("hls-parts-short");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    let near_the_end = engine.beginning(asked(&input, 19)).await.expect("a beginning");

    let names: Vec<_> = near_the_end.files.iter().map(|file| file.name.as_str()).collect();
    assert_eq!(names[..2], ["init.mp4", "seg_00000.0of4.m4s"]);
    assert_eq!(names.len(), 5);
    assert!(near_the_end.playlist.ends_with("#EXT-X-ENDLIST\n"));
}

fn decoded(dir: &Path, name: &str, film: &[u8]) -> String {
    let at = dir.join(name);
    std::fs::write(&at, film).expect("write the film");
    let output = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-xerror"])
        .args(crate::input::file(&at))
        .args(["-map", "0", "-f", "framemd5", "-"])
        .output()
        .expect("run ffmpeg");
    assert!(output.status.success(), "ffmpeg could not read {name}");
    String::from_utf8(output.stdout).expect("a text list")
}

async fn rests(engine: &HlsEngine) -> bool {
    let live = engine.live().await;
    kroma_testing::is_paused(live[0].pid.expect("a running program"))
}

async fn comes_to_rest(engine: &HlsEngine) -> bool {
    tokio::time::timeout(Duration::from_secs(30), async {
        while !rests(engine).await {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await
    .is_ok()
}

#[tokio::test]
async fn a_film_taken_up_in_its_middle_is_there_at_once() {
    let dir = kroma_testing::temp_dir("hls-middle");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());
    engine.master(asked(&input, 300)).await.expect("a playlist");

    let twenty_seconds_on = engine.file("it1", COPY, 300, 0, "seg_00010.m4s");
    let sent = tokio::time::timeout(Duration::from_secs(8), twenty_seconds_on).await;

    assert!(matches!(sent, Ok(Some(_))), "still waiting for the film");
}

#[tokio::test]
async fn a_film_read_ahead_of_play_rests_until_it_is_played() {
    let dir = kroma_testing::temp_dir("hls-ahead");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());

    let ahead = engine.ahead(asked(&input, 0)).await.expect("a beginning");

    assert!(comes_to_rest(&engine).await);
    let played = engine.beginning(asked(&input, 0)).await.expect("a beginning");
    assert_eq!(ahead.files[1].bytes, played.files[1].bytes);
    assert!(!rests(&engine).await);
}

#[tokio::test]
async fn a_film_read_ahead_rests_when_whoever_asked_does_not_wait_for_it() {
    let dir = kroma_testing::temp_dir("hls-ahead-left");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());

    tokio::select! {
        biased;
        _ = engine.ahead(asked(&input, 0)) => panic!("answered before they left"),
        () = async { while engine.live().await.is_empty() { tokio::task::yield_now().await } } => (),
    }

    assert!(comes_to_rest(&engine).await);
    engine.beginning(asked(&input, 0)).await.expect("a beginning");
    assert!(!rests(&engine).await);
}

#[tokio::test]
async fn a_film_got_ready_rests_until_it_is_played_from_what_it_wrote() {
    let dir = kroma_testing::temp_dir("hls-ready");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());

    engine.get_ready(asked(&input, 0)).await.expect("a film");

    assert!(comes_to_rest(&engine).await);
    let (listed, _) = engine.master(asked(&input, 0)).await.expect("a playlist");
    assert!(listed.contains("seg_00000.m4s"), "{listed}");
    assert!(!rests(&engine).await);
    assert_eq!(session_dirs(dir.path()), 1);
}

#[tokio::test]
async fn getting_a_film_ready_leaves_alone_one_that_runs_or_rests_already() {
    let dir = kroma_testing::temp_dir("hls-ready-already");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());
    engine.get_ready(asked(&input, 0)).await.expect("a film");
    assert!(comes_to_rest(&engine).await);

    engine.get_ready(asked(&input, 0)).await.expect("a film");
    let still_rests = rests(&engine).await;
    engine.master(asked(&input, 0)).await.expect("a playlist");
    engine.get_ready(asked(&input, 0)).await.expect("a film");

    tokio::time::sleep(Duration::from_millis(100)).await;
    assert!(still_rests);
    assert!(!rests(&engine).await);
}

#[tokio::test]
async fn a_film_being_played_goes_on_when_it_is_read_ahead_as_well() {
    let dir = kroma_testing::temp_dir("hls-ahead-played");
    let input = kroma_testing::film(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;

    engine.ahead(asked(&input, 0)).await.expect("a beginning");

    tokio::time::sleep(Duration::from_millis(100)).await;
    assert!(!rests(&engine).await);
    engine.rest("it1").await;
    assert!(rests(&engine).await);
}

#[tokio::test]
async fn a_film_is_not_read_ahead_where_that_takes_an_encoder_or_the_last_sessions() {
    let dir = kroma_testing::temp_dir("hls-ahead-refused");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let re_encoded = || Asked {
        mode: StreamMode::new(VideoMode::H264, AudioMode::Copy),
        ..asked(&input, 0)
    };

    let costly = engine.ahead(re_encoded()).await;
    let ready = engine.get_ready(re_encoded()).await;

    assert!(matches!(costly, Err(Refusal::Busy)));
    assert!(matches!(ready, Err(Refusal::Busy)));
    assert_eq!(session_dirs(dir.path()), 0);
    remux(&engine, &input).await;
    let another = Asked {
        item_id: "it2",
        ..asked(&input, 0)
    };
    assert!(matches!(engine.ahead(another).await, Err(Refusal::Busy)));
    assert_eq!(session_dirs(dir.path()), 1);
}

fn session_dirs(root: &Path) -> usize {
    std::fs::read_dir(root.join("hls"))
        .map(|entries| entries.flatten().filter(|e| e.path().is_dir()).count())
        .unwrap_or(0)
}

#[tokio::test]
async fn two_viewers_who_press_play_at_once_share_one_session() {
    let dir = kroma_testing::temp_dir("hls-at-once");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());

    let (one, other) = tokio::join!(remux(&engine, &input), remux(&engine, &input));

    assert!(one.contains("seg_00000.m4s") && other.contains("seg_00000.m4s"));
    assert_eq!(session_dirs(dir.path()), 1);
}

#[tokio::test]
async fn a_film_with_nowhere_to_be_written_is_refused() {
    let dir = kroma_testing::temp_dir("hls-nowhere");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    let _ = std::fs::remove_dir_all(dir.path().join("hls"));
    std::fs::write(dir.path().join("hls"), "").expect("a file where the sessions go");

    let answer = engine.master(asked(&input, 0)).await;

    assert_eq!(answer.err(), Some(Refusal::Unavailable));
}

#[tokio::test]
async fn a_re_anchor_into_a_session_already_running_is_answered_out_of_it() {
    let dir = kroma_testing::temp_dir("hls-reanchor");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;
    finished_playlist(&engine).await;

    let (playlist, start) = engine
        .master(asked(&input, 2))
        .await
        .expect("the anchor sits inside what the running session has produced");

    assert_eq!(session_dirs(dir.path()), 1, "no second ffmpeg was started");
    assert!(
        (1.8..=2.0).contains(&start),
        "the client is told where the stream it gets begins: {start}"
    );
    assert!(!playlist.contains("seg_00000.m4s"), "{playlist}");
    assert!(
        playlist.starts_with("#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n"),
        "{playlist}"
    );
}

async fn re_anchored_out_of_a_running_session(dir: &Path, anchor: u64) -> (HlsEngine, String, f64) {
    let input = keyed_every_two_seconds(dir, "clip.mkv", 0.0);
    let engine = engine(dir);
    remux(&engine, &input).await;
    finished_playlist(&engine).await;
    let (playlist, start) = engine
        .master(asked(&input, anchor))
        .await
        .expect("the running session covers the anchor");
    let first = playlist
        .lines()
        .find(|line| line.ends_with(".m4s"))
        .expect("a segment in the cut")
        .to_string();
    (engine, first, start)
}

#[tokio::test]
async fn a_segment_served_out_of_a_running_session_starts_on_a_clock_of_its_own() {
    let dir = kroma_testing::temp_dir("hls-reanchor-clock");
    let (engine, first, _) = re_anchored_out_of_a_running_session(dir.path(), 13).await;

    let (served, _) = engine
        .file("it1", COPY, 13, 0, &first)
        .await
        .expect("the first segment of the cut");

    assert_eq!(first, "seg_00006.m4s");
    assert_eq!(
        decode_times(&served)
            .into_iter()
            .map(|(_, ticks)| ticks)
            .min(),
        Some(0)
    );
}

#[tokio::test]
async fn a_stream_served_out_of_a_running_session_starts_where_its_first_segment_does() {
    let dir = kroma_testing::temp_dir("hls-reanchor-start");

    let (_, _, start) = re_anchored_out_of_a_running_session(dir.path(), 13).await;

    assert!((start - 12.0).abs() < 0.05, "{start}");
}

fn keyed_every_two_seconds(dir: &Path, name: &str, clock_starts_at: f64) -> PathBuf {
    reordering(dir, (name, "2"), clock_starts_at)
}

fn keyed_every_ten_seconds(dir: &Path) -> PathBuf {
    encoded(dir, "clip.mkv", (&["-g", "250", "-keyint_min", "250"], 0.0))
}

fn reordering(dir: &Path, (name, frames): (&str, &str), clock_starts_at: f64) -> PathBuf {
    let pictures = ["-g", "50", "-keyint_min", "50", "-bf", frames];
    encoded(dir, name, (&pictures, clock_starts_at))
}

fn encoded(dir: &Path, name: &str, (pictures, clock_starts_at): (&[&str], f64)) -> PathBuf {
    let at = dir.join(name);
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=25:duration=20"))
        .args(input::generated("sine=frequency=440:duration=20"))
        .args(["-c:v", "libx264", "-sc_threshold", "0"])
        .args(pictures)
        .args(["-c:a", "aac", "-shortest"])
        .arg("-output_ts_offset")
        .arg(clock_starts_at.to_string())
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    at
}

fn in_open_groups(dir: &Path) -> PathBuf {
    let at = dir.join("open.mkv");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x64:rate=24:duration=20"))
        .args(input::generated("sine=frequency=440:duration=20"))
        .args(["-c:v", "libx265", "-pix_fmt", "yuv420p", "-x265-params"])
        .arg("log-level=none:open-gop=1:keyint=48:min-keyint=48:scenecut=0:bframes=4:b-adapt=0")
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    at
}

async fn written_in(engine: &HlsEngine, anchor: u64) -> PathBuf {
    let key = session_key("it1", COPY, anchor, 0);
    let (session, _) = engine
        .sessions
        .serving_session(&key)
        .await
        .expect("a session");
    session.shelf.folder().expect("ffmpeg's folder").to_path_buf()
}

async fn first_frame_on_disk(engine: &HlsEngine, anchor: u64) -> f64 {
    let dir = written_in(engine, anchor).await;
    let first = dir.join("first.mp4");
    let mut bytes = std::fs::read(dir.join("init.mp4")).expect("an init segment");
    bytes.extend(std::fs::read(dir.join("seg_00000.m4s")).expect("a first segment"));
    std::fs::write(&first, bytes).expect("write the first segment whole");
    let out = tokio::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "v:0"])
        .args(["-show_entries", "packet=pts_time"])
        .args(["-read_intervals", "%+#1", "-of", "csv=p=0"])
        .args(input::file(&first))
        .output()
        .await
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout)
        .trim()
        .parse()
        .expect("a first frame in the first segment")
}

#[tokio::test]
async fn a_stream_asked_for_on_a_keyframe_is_placed_where_ffmpeg_began_it() {
    let dir = kroma_testing::temp_dir("hls-start-on-keyframe");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    let (_, start) = engine
        .master(asked(&input, 10))
        .await
        .expect("a playlist out of a file ffmpeg can read");

    assert_eq!(start, first_frame_on_disk(&engine, 10).await);
}

#[tokio::test]
async fn a_film_that_reorders_its_frames_goes_on_from_the_remux_started_beside_the_probe() {
    let dir = kroma_testing::temp_dir("hls-start-early");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());

    engine
        .master(asked(&input, 10))
        .await
        .expect("a playlist out of a file ffmpeg can read");

    let named = session_dir(&session_key("it1", COPY, 10, 0));
    assert_ne!(written_in(&engine, 10).await.file_name(), Some(named.as_ref()));
    assert_eq!(session_dirs(dir.path()), 1);
}

#[tokio::test]
async fn a_film_the_guess_was_wrong_for_is_remuxed_from_where_the_probe_said() {
    let dir = kroma_testing::temp_dir("hls-start-guess-wrong");
    let input = reordering(dir.path(), ("clip.mkv", "0"), 0.0);
    let engine = engine(dir.path());

    let (_, start) = engine
        .master(asked(&input, 10))
        .await
        .expect("a playlist out of a file ffmpeg can read");

    let named = session_dir(&session_key("it1", COPY, 10, 0));
    assert_eq!(written_in(&engine, 10).await.file_name(), Some(named.as_ref()));
    assert_eq!(start, first_frame_on_disk(&engine, 10).await);
}

#[tokio::test]
async fn a_file_whose_clock_starts_late_is_answered_on_the_film_s_own_clock() {
    let dir = kroma_testing::temp_dir("hls-start-late-clock");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 8.7);
    let engine = engine(dir.path());

    let (_, start) = engine
        .master(asked(&input, 11))
        .await
        .expect("a playlist out of a file ffmpeg can read");

    assert!((start - 10.0).abs() < 0.05, "{start}");
    assert_eq!(start, first_frame_on_disk(&engine, 11).await);
}

#[tokio::test]
async fn a_remux_still_running_tells_the_player_to_start_at_its_anchor() {
    let key = session_key("it1", COPY, 0, 0);
    let (sessions, dir) = registry("start-running", 2, &[(&key, LIVE)]).await;
    let written = sessions.root.join(session_dir(&key)).join("index.m3u8");
    std::fs::write(written, PLAYLIST).expect("the playlist");
    let engine = HlsEngine {
        sessions: Arc::new(sessions),
        durations: Default::default(),
    };

    let (playlist, _) = engine
        .master(asked(&dir.path().join("clip.mkv"), 0))
        .await
        .expect("the playlist the running session wrote");

    assert!(
        playlist.starts_with("#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n"),
        "{playlist}"
    );
    assert!(!playlist.contains("#EXT-X-ENDLIST"), "{playlist}");
}

#[tokio::test]
async fn a_finished_remux_still_tells_the_player_to_start_at_its_anchor() {
    let dir = kroma_testing::temp_dir("hls-start-finished");
    let input = kroma_testing::clip(dir.path());
    let engine = engine(dir.path());
    remux(&engine, &input).await;
    finished_playlist(&engine).await;

    let playlist = remux(&engine, &input).await;

    assert!(
        playlist.starts_with("#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n"),
        "{playlist}"
    );
    assert!(playlist.contains("#EXT-X-ENDLIST"), "{playlist}");
}

#[tokio::test]
async fn a_film_nobody_asked_for_is_not_whole() {
    let dir = kroma_testing::temp_dir("hls-not-asked-for");
    let engine = engine(dir.path());

    assert!(!engine.is_whole(&asked(dir.path(), 0)).await);
}

#[tokio::test]
async fn what_follows_the_opening_of_a_film_is_given_in_as_many_parts_as_are_asked_for() {
    let dir = kroma_testing::temp_dir("hls-rest-in-parts");
    let input = keyed_every_two_seconds(dir.path(), "clip.mkv", 0.0);
    let engine = engine(dir.path());
    let (parts, _) = engine.parts(asked(&input, 0)).await.expect("a playlist");
    let after = parts.lines().find(|line| line.ends_with(".rest.m4s")).expect("the rest");
    let (segment, _) = after.split_once('.').expect("the segment it is of");

    let mut pictures = Vec::new();
    for half in ["0of2", "1of2"] {
        let name = format!("{segment}.{half}.rest.m4s");
        let (bytes, _) = engine.file("it1", COPY, 0, 0, &name).await.expect("half of the rest");
        pictures.push(shown(&bytes).len());
    }

    let whole = format!("{segment}.0of1.rest.m4s");
    let (whole, _) = engine.file("it1", COPY, 0, 0, &whole).await.expect("the rest");
    assert!(pictures.iter().all(|count| *count > 0), "{pictures:?}");
    assert_eq!(pictures.iter().sum::<usize>(), shown(&whole).len());
}
