use std::collections::HashMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use super::made::Kept;
use super::shelf::{self, Kept as OnTheShelf};
use super::*;
use crate::VideoEngine;
use crate::ffmpeg_gate::Footprint;
use crate::hls::{Pipeline, NVENC};
use crate::input;

mod in_lanes;
mod in_pieces;
mod in_step;
pub(super) mod light;
mod line_starts;
pub(super) mod sent;
pub(super) mod shrunk;
mod switched;

const HOUR: Duration = Duration::from_secs(3600);

pub(super) fn recipe(input: &Path, video: Video) -> Recipe {
    Recipe {
        input: input.to_path_buf(),
        video,
        audio: Audio::Tracks(vec![(0, Sound::Stereo)]),
        subtitles: Vec::new(),
        duration_ms: Some(2_000),
        footprint: Footprint::LIGHT,
        engine: VideoEngine::Ffmpeg,
    }
}

pub(super) fn own(index: usize) -> Subtitle {
    Subtitle::Stream {
        index,
        language: Some("fre".to_owned()),
        webvtt: PathBuf::from("not read out.vtt"),
    }
}

pub(super) async fn file_of(prepared: &Prepared, recipe: &Recipe) -> PathBuf {
    let settled = settled(prepared, recipe).await;
    let made = prepared.ready(recipe.clone()).await.expect("a download");
    let Kept::File(path) = made.kept else {
        panic!("not in a file: {settled:?}");
    };
    let bytes = std::fs::metadata(&path).unwrap().len();
    assert_eq!(settled, Readiness::Ready { bytes });
    path
}

fn idle_for(path: &Path, idle: Duration) {
    let since = SystemTime::now() - idle;
    std::fs::File::open(path)
        .and_then(|file| file.set_modified(since))
        .unwrap();
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

fn on_the_cpu() -> Video {
    let chosen = Pipeline::choose(Some((64, 48)), None);
    Video::Reencode(chosen.in_software().unwrap_or(chosen))
}

fn has(args: &[OsString], words: &[&str]) -> bool {
    let words: Vec<OsString> = words.iter().map(OsString::from).collect();
    args.windows(words.len()).any(|w| w == words.as_slice())
}

fn clip(dir: &Path) -> PathBuf {
    let path = dir.join("clip.mkv");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated("testsrc=size=64x48:rate=25:duration=2"))
        .args(input::generated("sine=frequency=440:duration=2"))
        .args(["-c:v", "libx264", "-c:a", "aac", "-shortest"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    path
}

fn subtitled(dir: &Path) -> PathBuf {
    let srt = dir.join("fr.srt");
    std::fs::write(&srt, "1\n00:00:00,200 --> 00:00:01,500\nBonjour\n").unwrap();
    let path = dir.join("subtitled.mkv");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::file(clip(dir)))
        .args(input::file(&srt))
        .args([
            "-map",
            "0",
            "-map",
            "1",
            "-c",
            "copy",
            "-metadata:s:s:0",
            "language=fre",
        ])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(
        status.success(),
        "ffmpeg could not write the subtitled clip"
    );
    path
}

fn subtitle_tracks(file: &Path) -> Vec<String> {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "s"])
        .args([
            "-show_entries",
            "stream=codec_name:stream_tags=language",
            "-of",
            "csv=p=0",
        ])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::to_owned)
        .collect()
}

fn kept(name: &str, bytes: u64, idle: Duration) -> OnTheShelf {
    OnTheShelf {
        path: PathBuf::from(name),
        bytes,
        idle,
        limit: 72 * HOUR,
    }
}

async fn settled(prepared: &Prepared, recipe: &Recipe) -> Readiness {
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let now = prepared.prepare(recipe.clone(), 0).await;
        if !matches!(now, Readiness::Preparing { .. }) || Instant::now() > deadline {
            return now;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

#[test]
fn a_copied_hevc_picture_is_tagged_for_apple_decoders() {
    let args = recipe(Path::new("in.mkv"), Video::Copy { hevc: true }).args();

    assert!(has(&args, &["-c:v", "copy", "-tag:v", "hvc1"]));
    assert!(!has(&args, &["-hwaccel"]));
}

#[test]
fn a_picture_re_encoded_on_the_cpu_lands_on_8_bit_h264() {
    let args = recipe(Path::new("in.mkv"), on_the_cpu()).args();

    assert!(has(&args, &["-c:v", "libx264"]));
    assert!(has(&args, &["-pix_fmt", "yuv420p"]));
    assert!(has(
        &args,
        &["-movflags", "frag_keyframe+default_base_moof+delay_moov"]
    ));
}

#[test]
fn only_a_re_encode_on_a_device_has_a_software_fallback() {
    let copied = recipe(Path::new("in.mkv"), Video::Copy { hevc: false });
    let software = recipe(Path::new("in.mkv"), on_the_cpu());

    assert!(copied.in_software().is_none());
    assert!(software.in_software().is_none());
}

#[test]
fn the_key_moves_when_the_source_changes() {
    let dir = kroma_testing::temp_dir("offline-key-source");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"first").unwrap();
    let before = shelf::key(&recipe(&source, Video::Copy { hevc: false }));

    std::fs::write(&source, b"second take").unwrap();
    let after = shelf::key(&recipe(&source, Video::Copy { hevc: false }));

    assert!(before.is_some());
    assert_ne!(before, after);
}

#[test]
fn the_key_keeps_a_copy_apart_from_a_re_encode_and_from_other_audio() {
    let dir = kroma_testing::temp_dir("offline-key-recipe");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"bytes").unwrap();
    let copied = recipe(&source, Video::Copy { hevc: false });
    let other_audio = Recipe {
        audio: Audio::Tracks(vec![(1, Sound::Stereo)]),
        ..copied.clone()
    };
    let tagged = recipe(&source, Video::Copy { hevc: true });
    let re_encoded = recipe(&source, on_the_cpu());

    let keys = [&copied, &re_encoded, &other_audio, &tagged].map(shelf::key);

    assert_ne!(keys[0], keys[1]);
    assert_ne!(keys[0], keys[2]);
    assert_ne!(keys[0], keys[3]);
}

#[test]
fn a_file_nobody_asked_for_in_too_long_goes_whatever_the_budget() {
    let shelf = vec![kept("old", 1, 80 * HOUR), kept("recent", 1, HOUR)];

    let doomed = shelf::doomed(shelf, 0, 0);

    assert_eq!(doomed, vec![PathBuf::from("old")]);
}

#[test]
fn a_crowded_shelf_lets_the_longest_idle_go_first_and_keeps_one_in_use() {
    let shelf = vec![
        kept("in-use", 40, HOUR),
        kept("older", 40, 30 * HOUR),
        kept("oldest", 40, 50 * HOUR),
    ];

    let doomed = shelf::doomed(shelf, 40, 100);

    assert_eq!(
        doomed,
        vec![PathBuf::from("oldest"), PathBuf::from("older")]
    );
}

#[test]
fn a_shelf_keeps_what_fits_to_the_byte_and_what_is_at_its_limit_to_the_hour() {
    let recent = || vec![kept("a", 10, 30 * HOUR), kept("b", 10, 40 * HOUR)];
    let at_its_limit = vec![kept("a", 10, 72 * HOUR)];

    assert!(shelf::doomed(recent(), 10, 30).is_empty());
    assert_eq!(shelf::doomed(recent(), 10, 29), [PathBuf::from("b")]);
    assert!(shelf::doomed(recent(), 10, 0).is_empty());
    assert!(shelf::doomed(at_its_limit, 0, 0).is_empty());
}

#[test]
fn a_download_says_how_far_it_is_once_its_length_is_known() {
    let dir = kroma_testing::temp_dir("offline-progress");
    let prepared = Prepared::open(dir.path().to_owned());
    let work = shelf::work(dir.path(), "abc");
    std::fs::create_dir_all(&work).unwrap();
    std::fs::write(
        work.join("progress"),
        "out_time_us=5000000\nprogress=continue\n",
    )
    .unwrap();

    let told = [Some(20_000), Some(1_000), Some(0), None].map(|ms| prepared.0.progress("abc", ms));

    assert_eq!(told, [Some(0.25), Some(1.0), None, None]);
}

#[test]
fn no_two_passes_write_the_same_file() {
    let dir = kroma_testing::temp_dir("offline-passes");
    let prepared = Prepared::open(dir.path().to_owned());

    assert_ne!(prepared.0.begin_pass("abc"), prepared.0.begin_pass("abc"));
}

#[test]
fn a_server_started_again_makes_nothing_under_an_earlier_pass_s_name() {
    let dir = kroma_testing::temp_dir("offline-passes-again");
    let before = Prepared::open(dir.path().to_owned()).0.begin_pass("abc");
    std::thread::sleep(Duration::from_millis(2));

    let after = Prepared::open(dir.path().to_owned()).0.begin_pass("abc");

    assert_ne!(shelf::tag("abc", before), shelf::tag("abc", after));
}

#[test]
fn the_last_hour_asked_for_counts_rather_than_the_age_of_the_file() {
    let dir = kroma_testing::temp_dir("offline-kept");
    std::fs::write(dir.path().join("abc.mp4"), b"12345").unwrap();
    std::fs::write(dir.path().join("notes.txt"), b"x").unwrap();
    let used = HashMap::from([("abc".to_owned(), Instant::now())]);

    let kept = shelf::kept(dir.path(), &used);

    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0].bytes, 5);
    assert!(kept[0].idle < HOUR);
}

#[test]
fn a_file_nobody_asked_for_since_the_start_counts_from_when_it_was_made() {
    let dir = kroma_testing::temp_dir("offline-kept-unasked");
    std::fs::write(dir.path().join("abc.mp4"), b"12345").unwrap();

    let kept = shelf::kept(dir.path(), &HashMap::new());

    assert_eq!(kept.len(), 1);
    assert!(kept[0].idle < HOUR);
}

#[test]
fn a_shelf_that_does_not_exist_yet_keeps_nothing() {
    let dir = kroma_testing::temp_dir("offline-kept-missing");

    let kept = shelf::kept(&dir.path().join("offline"), &HashMap::new());

    assert!(kept.is_empty());
}

#[test]
fn what_a_run_left_half_made_is_cleared_when_the_store_opens() {
    let dir = kroma_testing::temp_dir("offline-open");
    let root = dir.path().join("offline");
    std::fs::create_dir_all(root.join("abc.work")).unwrap();
    std::fs::create_dir_all(shelf::leaving(&root, "ghi")).unwrap();
    std::fs::write(root.join("def.mp4"), b"kept").unwrap();

    let _prepared = Prepared::open(root.clone());

    assert_eq!(files_in(&root), ["def.mp4"]);
}

#[tokio::test]
async fn a_source_larger_than_the_budget_is_streamed() {
    let dir = kroma_testing::temp_dir("offline-budget");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, vec![0u8; 64]).unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));

    let wanted = || recipe(&source, Video::Copy { hevc: false });
    let too_large = prepared.prepare(wanted(), 63).await;
    let as_large = prepared.prepare(wanted(), 64).await;

    assert_eq!(too_large, Readiness::StreamOnly);
    assert!(matches!(as_large, Readiness::Preparing { .. }));
}

#[tokio::test]
async fn a_new_download_clears_what_nobody_asked_for_in_too_long() {
    let dir = kroma_testing::temp_dir("offline-cleared");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"not a film").unwrap();
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    std::fs::create_dir(root.join("abandoned.pieces")).unwrap();
    std::fs::write(root.join("abandoned.pieces/00000.mkv"), b"a minute").unwrap();
    std::fs::write(root.join("old.mp4"), b"a film").unwrap();
    std::fs::write(root.join("small.picture"), b"a picture").unwrap();
    idle_for(&root.join("abandoned.pieces"), 15 * 24 * HOUR);
    idle_for(&root.join("old.mp4"), 4 * 24 * HOUR);
    idle_for(&root.join("small.picture"), 4 * 24 * HOUR);

    let wanted = recipe(&source, Video::Copy { hevc: false });
    let _ = prepared.prepare(wanted.clone(), 0).await;

    assert!(!root.join("abandoned.pieces").exists());
    assert!(!root.join("old.mp4").exists());
    assert!(root.join("small.picture").exists());

    let _ = settled(&prepared, &wanted).await;

    assert_eq!(files_in(&root), ["small.picture"]);
}

#[test]
fn a_clearing_deletes_the_downloads_idle_for_a_day_and_answers_how_many() {
    let dir = kroma_testing::temp_dir("offline-idle");
    let prepared = Prepared::open(dir.path().to_path_buf());
    for (name, idle) in [("old", 25), ("older", 30), ("recent", 23)] {
        let path = dir.path().join(format!("{name}.mp4"));
        std::fs::write(&path, b"a film").unwrap();
        idle_for(&path, idle * HOUR);
    }

    let cleared = [prepared.clear_idle(), prepared.clear_idle()];

    assert_eq!(cleared, [2, 0]);
    assert_eq!(files_in(dir.path()), ["recent.mp4"]);
}

#[test]
fn what_leaves_the_shelf_waits_aside_until_it_is_deleted() {
    let dir = kroma_testing::temp_dir("offline-aside");
    let root = dir.path();
    std::fs::create_dir(root.join("abandoned.pieces")).unwrap();
    std::fs::write(root.join("old.mp4"), b"a film").unwrap();
    let leaving = shelf::leaving(root, "new");

    shelf::set_aside(
        vec![root.join("abandoned.pieces"), root.join("old.mp4")],
        &leaving,
    );

    assert_eq!(files_in(root), ["new-leaving.work"]);
    assert_eq!(files_in(&leaving), ["abandoned.pieces", "old.mp4"]);
    assert!(shelf::kept(root, &HashMap::new()).is_empty());
}

#[test]
fn nothing_is_set_aside_when_nothing_leaves_the_shelf() {
    let dir = kroma_testing::temp_dir("offline-aside-nothing");

    shelf::set_aside(Vec::new(), &shelf::leaving(dir.path(), "new"));

    assert!(files_in(dir.path()).is_empty());
}

#[tokio::test]
async fn a_download_is_made_once_then_served_from_its_file() {
    let dir = kroma_testing::temp_dir("offline-made");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = recipe(&source, Video::Copy { hevc: false });

    let first = prepared.prepare(wanted.clone(), 0).await;
    let path = file_of(&prepared, &wanted).await;

    assert_eq!(
        first,
        Readiness::Preparing {
            progress: None,
            follow: false
        }
    );
    assert_eq!(&std::fs::read(&path).unwrap()[4..8], b"ftyp");
}

#[tokio::test]
async fn a_download_its_phone_has_leaves_nothing_behind_and_can_be_made_again() {
    let dir = kroma_testing::temp_dir("offline-discarded");
    let source = clip(dir.path());
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = recipe(&source, Video::Copy { hevc: false });
    let made = settled(&prepared, &wanted).await;

    prepared.discard(wanted.clone()).await;

    assert!(files_in(&root).is_empty());
    assert!(prepared.ready(wanted.clone()).await.is_none());
    assert_eq!(settled(&prepared, &wanted).await, made);
}

#[tokio::test]
async fn a_download_that_cannot_be_made_is_streamed_instead() {
    let dir = kroma_testing::temp_dir("offline-failed");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"not a film").unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = recipe(&source, Video::Copy { hevc: false });

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let settled = settled(&prepared, &wanted).await;

    assert_eq!(settled, Readiness::StreamOnly);
    assert!(prepared.ready(wanted.clone()).await.is_none());
    std::fs::remove_file(&source).unwrap();
    assert_eq!(prepared.prepare(wanted, 0).await, Readiness::StreamOnly);
}

#[tokio::test]
async fn a_download_the_encoder_device_cannot_make_is_made_by_the_cpu() {
    let dir = kroma_testing::temp_dir("offline-device");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let device = Pipeline {
        accel: NVENC,
        effort: Pipeline::choose(None, None).effort,
    };
    let wanted = recipe(&source, Video::Reencode(device));

    let settled = settled(&prepared, &wanted).await;

    assert!(matches!(settled, Readiness::Ready { .. }), "{settled:?}");
}

#[test]
fn text_subtitles_become_mov_text_tracks_after_the_audio() {
    let beside = Subtitle::File {
        path: PathBuf::from("beside.vtt"),
        language: Some("en".to_owned()),
    };
    let wanted = Recipe {
        subtitles: vec![own(2), beside],
        ..recipe(Path::new("in.mkv"), Video::Copy { hevc: false })
    };

    let args = wanted.args();

    let file_input = input::file_as(Some("webvtt"), Path::new("beside.vtt"));
    assert!(args.windows(file_input.len()).any(|w| w == file_input.as_slice()));
    assert!(has(
        &args,
        &[
            "-map",
            "0:s:2?",
            "-map",
            "1:s:0",
            "-metadata:s:s:1",
            "language=eng"
        ]
    ));
    assert!(has(&args, &["-c:s", "mov_text", "-disposition:s", "0"]));
}

#[test]
fn a_download_without_subtitles_names_no_subtitle_codec() {
    let plain = recipe(Path::new("in.mkv"), Video::Copy { hevc: false });

    let args = plain.args();

    assert!(!has(&args, &["-c:s"]));
    assert!(plain.without_subtitles().is_none());
}

#[test]
fn the_key_moves_with_the_subtitles_and_comes_back_without_them() {
    let dir = kroma_testing::temp_dir("offline-key-subtitles");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"bytes").unwrap();
    let plain = recipe(&source, Video::Copy { hevc: false });
    let subtitled = Recipe {
        subtitles: vec![own(0)],
        ..plain.clone()
    };

    let stripped = subtitled.without_subtitles().unwrap();

    assert_ne!(shelf::key(&plain), shelf::key(&subtitled));
    assert_eq!(shelf::key(&plain), shelf::key(&stripped));
}

#[tokio::test]
async fn a_download_carries_each_text_subtitle_as_a_track_the_player_lists() {
    let dir = kroma_testing::temp_dir("offline-subtitles");
    let source = subtitled(dir.path());
    let vtt = dir.path().join("en.vtt");
    std::fs::write(&vtt, "WEBVTT\n\n00:00.500 --> 00:01.500\nHello\n").unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe {
        subtitles: vec![
            own(0),
            Subtitle::File {
                path: vtt,
                language: Some("eng".to_owned()),
            },
        ],
        ..recipe(&source, Video::Copy { hevc: false })
    };

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let path = file_of(&prepared, &wanted).await;

    assert_eq!(subtitle_tracks(&path), ["mov_text,fre", "mov_text,eng"]);
}

#[tokio::test]
async fn a_subtitle_the_pass_cannot_read_leaves_the_download_without_subtitles() {
    let dir = kroma_testing::temp_dir("offline-subtitles-gone");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe {
        subtitles: vec![Subtitle::File {
            path: dir.path().join("gone.vtt"),
            language: None,
        }],
        ..recipe(&source, Video::Copy { hevc: false })
    };

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let path = file_of(&prepared, &wanted).await;

    assert!(subtitle_tracks(&path).is_empty());
}
