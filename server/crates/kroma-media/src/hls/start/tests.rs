use std::path::PathBuf;
use std::process::{ExitStatus, Output};

use super::*;

fn probed(stdout: &str, stderr: &str) -> Output {
    Output {
        status: ExitStatus::default(),
        stdout: stdout.into(),
        stderr: stderr.into(),
    }
}

fn clip(dir: &Path) -> Option<PathBuf> {
    clip_clocked_from(dir, 0.0)
}

fn clip_clocked_from(dir: &Path, secs: f64) -> Option<PathBuf> {
    let path = dir.join("clip.mp4");
    std::process::Command::new("ffmpeg")
        .args(["-v", "error"])
        .args(input::generated("testsrc=duration=20:size=64x48:rate=25"))
        .args(["-c:v", "libx264", "-g", "50", "-y"])
        .arg("-output_ts_offset")
        .arg(secs.to_string())
        .arg(&path)
        .status()
        .ok()?
        .success()
        .then_some(path)
}

fn encoded(dir: &Path, (qp, keyint): (u32, u32)) -> Option<Vec<u8>> {
    let path = dir.join(format!("qp{qp}.h264"));
    std::process::Command::new("ffmpeg")
        .args(["-v", "error"])
        .args(input::generated("testsrc=duration=6:size=64x48:rate=24"))
        .args(["-c:v", "libx264", "-bf", "0", "-x264-params"])
        .arg(format!(
            "qp={qp}:keyint={keyint}:min-keyint={keyint}:scenecut=0"
        ))
        .args(["-f", "h264", "-y"])
        .arg(&path)
        .status()
        .ok()?
        .success()
        .then(|| std::fs::read(&path).ok())?
}

fn units(stream: &[u8]) -> Vec<&[u8]> {
    let starts: Vec<usize> = (0..stream.len().saturating_sub(2))
        .filter(|at| stream[*at..*at + 3] == [0, 0, 1])
        .map(|at| at + 3)
        .collect();
    starts
        .iter()
        .enumerate()
        .map(|(index, start)| {
            let end = starts.get(index + 1).map_or(stream.len(), |next| next - 3);
            let unit = &stream[*start..end];
            unit.strip_suffix(&[0]).unwrap_or(unit)
        })
        .collect()
}

fn sets_on_the_first_picture_only(stream: &[u8]) -> Vec<u8> {
    let mut sliced = false;
    let mut kept = Vec::new();
    for unit in units(stream) {
        let kind = unit[0] & 0x1f;
        if !(sliced && matches!(kind, 7 | 8)) {
            kept.extend([[0, 0, 0, 1].as_slice(), unit].concat());
        }
        sliced |= matches!(kind, 1 | 5);
    }
    kept
}

fn leaning_clip(dir: &Path) -> Option<PathBuf> {
    let parts: Option<Vec<Vec<u8>>> = [(20, 48), (36, 12)]
        .into_iter()
        .map(|part| encoded(dir, part))
        .collect();
    let stream: Vec<u8> = parts?
        .iter()
        .flat_map(|part| sets_on_the_first_picture_only(part))
        .collect();
    let raw = dir.join("leaning.h264");
    std::fs::write(&raw, stream).ok()?;
    let path = dir.join("leaning.mp4");
    std::process::Command::new("ffmpeg")
        .args([
            "-v", "error", "-y", "-fflags", "+genpts", "-r", "24", "-f", "h264",
        ])
        .args(input::file(&raw))
        .args(["-c", "copy"])
        .arg(&path)
        .status()
        .ok()?
        .success()
        .then_some(path)
}

fn reordering_clip(dir: &Path) -> Option<PathBuf> {
    let path = dir.join("reordering.mkv");
    std::process::Command::new("ffmpeg")
        .args(["-v", "error"])
        .args(input::generated("testsrc=duration=4:size=64x48:rate=25"))
        .args(["-c:v", "libx264", "-bf", "1", "-g", "3", "-keyint_min", "3"])
        .args(["-sc_threshold", "0", "-y"])
        .arg(&path)
        .status()
        .ok()?
        .success()
        .then_some(path)
}

fn remux_begins(path: &Path, seek: f64) -> Option<f64> {
    let out = path.with_extension("remux.mkv");
    std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-y", "-noaccurate_seek", "-ss"])
        .arg(format!("{seek:.3}"))
        .args(input::file(path))
        .args(["-copyts", "-start_at_zero", "-map", "0:v:0", "-c", "copy"])
        .arg(&out)
        .status()
        .ok()?
        .success()
        .then_some(())?;
    let probed = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "v:0"])
        .args([
            "-show_entries",
            "packet=pts_time",
            "-read_intervals",
            "%+#1",
        ])
        .args(["-of", "csv=p=0"])
        .args(input::file(&out))
        .output()
        .ok()?;
    String::from_utf8_lossy(&probed.stdout)
        .lines()
        .find_map(|line| line.trim().trim_end_matches(',').parse().ok())
}

#[tokio::test]
async fn a_seek_starts_on_the_keyframe_at_or_before_the_second_asked_for() {
    let dir = kroma_testing::temp_dir("hls-keyframe");
    let Some(path) = clip(dir.path()) else {
        return;
    };

    let entry = entry_before(&path, 11.0).await;

    assert!((entry.start - 10.0).abs() < 0.05, "{}", entry.start);
    assert_eq!(entry.seek, 11.0);
}

#[tokio::test]
async fn a_keyframe_leaning_on_sets_sent_before_it_is_passed_over_for_one_that_stands_alone() {
    let dir = kroma_testing::temp_dir("hls-keyframe-leaning");
    let Some(path) = leaning_clip(dir.path()) else {
        return;
    };

    let entry = entry_before(&path, 9.2).await;

    assert!((entry.start - 4.0).abs() < 0.05, "{}", entry.start);
    assert!((entry.seek - entry.start - PAST_THE_KEYFRAME).abs() < 1e-9);
}

#[tokio::test]
async fn a_remux_begins_on_the_probed_keyframe_where_ffmpeg_steps_back_before_seeking() {
    let dir = kroma_testing::temp_dir("hls-keyframe-step-back");
    let Some(path) = reordering_clip(dir.path()) else {
        return;
    };

    let entry = entry_before(&path, 2.05).await;
    let begins = remux_begins(&path, entry.seek).expect("a remux");

    assert!((entry.start - 2.04).abs() < 0.005, "{}", entry.start);
    assert!(
        (begins - entry.start).abs() < 0.005,
        "{begins} {}",
        entry.start
    );
}

#[tokio::test]
async fn the_top_of_the_film_needs_no_probe() {
    let entry = entry_before(Path::new("/nonexistent/clip.mp4"), 0.2).await;

    assert_eq!((entry.start, entry.seek), (0.0, 0.2));
}

#[tokio::test]
async fn a_file_whose_clock_starts_late_is_probed_on_the_film_s_own_clock() {
    let dir = kroma_testing::temp_dir("hls-keyframe-late");
    let Some(path) = clip_clocked_from(dir.path(), 8.7) else {
        return;
    };

    let start = entry_before(&path, 11.0).await.start;

    assert!((start - 10.0).abs() < 0.05, "{start}");
}

#[tokio::test]
async fn a_second_the_container_cannot_answer_for_keeps_the_anchor() {
    let start = entry_before(Path::new("http://127.0.0.1:1/clip.mp4"), 42.0)
        .await
        .start;

    assert_eq!(start, 42.0);
}

#[tokio::test]
async fn a_remux_that_wrote_nothing_is_taken_to_begin_where_it_was_probed() {
    let dir = kroma_testing::temp_dir("hls-start-nothing");

    let begins = Start::probed(41.5).settle("itA", &Shelf::Folder(dir.path().to_path_buf())).await;

    assert_eq!(begins, 41.5);
}

#[test]
fn a_remux_that_began_elsewhere_than_probed_keeps_the_second_first_read() {
    let start = Start::probed(41.5);

    let begins = [44.0, 41.5].map(|written| start.keep("itA", written));

    assert_eq!(begins, [44.0, 44.0]);
}

#[test]
fn a_keyframe_that_decodes_with_errors_does_not_stand_alone() {
    let out = probed(
        "packet,172.839000\nframe,172.839000\nformat,0.000000\n",
        "[h264 @ 0x1] error while decoding MB 0 0, bytestream 5949\n",
    );

    let found = read(&out).expect("a keyframe");

    assert!(!found.whole);
    assert!((found.secs - 172.839).abs() < 1e-9);
}

#[test]
fn a_keyframe_that_decodes_cleanly_stands_alone() {
    let out = probed("packet,172.589000\nframe,172.589000\nformat,0.000000\n", "");

    let found = read(&out).expect("a keyframe");

    assert!(found.whole);
}

#[test]
fn a_frame_carrying_side_data_is_read_by_its_time() {
    let out = probed(
        "packet,171.797000\nframe,171.797000,timecode,\nformat,0.000000\n",
        "",
    );

    let found = read(&out).expect("a keyframe");

    assert!(found.whole);
    assert!((found.secs - 171.797).abs() < 1e-9);
}

#[test]
fn ffmpeg_steps_back_before_seeking_matroska_whose_video_reorders_frames() {
    let probed = "has_b_frames=2\nformat_name=matroska,webm\n";

    assert_eq!(lead(probed), FFMPEG_STEP_BACK);
}

#[test]
fn a_container_that_seeks_by_presentation_time_takes_no_step_back() {
    let probed = "has_b_frames=2\nformat_name=mov,mp4,m4a,3gp,3g2,mj2\n";

    assert_eq!(lead(probed), 0.0);
}

#[test]
fn video_that_does_not_reorder_frames_takes_no_step_back() {
    let probed = "has_b_frames=0\nformat_name=matroska,webm\n";

    assert_eq!(lead(probed), 0.0);
}

#[test]
fn a_matroska_file_is_guessed_to_want_the_step_back() {
    let seek = likely_seek(Path::new("/films/clip.mkv"), 42.0);

    assert_eq!(seek, 42.0 + FFMPEG_STEP_BACK);
}

#[test]
fn an_mp4_is_guessed_to_want_no_step_back() {
    let seek = likely_seek(Path::new("/films/clip.MP4"), 42.0);

    assert_eq!(seek, 42.0);
}

#[test]
fn the_top_of_a_film_is_never_guessed_elsewhere() {
    let seek = likely_seek(Path::new("/films/clip.mkv"), 0.0);

    assert_eq!(seek, 0.0);
}

#[tokio::test]
async fn the_guess_is_what_the_probe_finds_of_a_film_that_reorders_its_frames() {
    let dir = kroma_testing::temp_dir("hls-start-guessed");
    let Some(path) = reordering_clip(dir.path()) else {
        return;
    };

    let entry = entry_before(&path, 2.0).await;

    assert_eq!(entry.seek, likely_seek(&path, 2.0));
}

#[test]
fn only_an_anchor_past_the_first_half_second_seeks() {
    let seeking = [0.0, 0.5, 0.51, 12.0].map(seeks);

    assert_eq!(seeking, [false, false, true, true]);
}
