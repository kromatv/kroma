use std::collections::BTreeMap;
use std::iter::once;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use kroma_testing::{TempDir, temp_dir};
use tokio::time::sleep;

use super::super::{AudioMode, HlsEngine, StreamMode, VideoMode};
use super::*;
use crate::input;

const KEPT: StreamMode = StreamMode::new(VideoMode::Copy, AudioMode::Copy);
const CONVERTED: StreamMode = StreamMode::new(VideoMode::Copy, AudioMode::Aac);
const AAC: [&str; 8] = ["-c:a", "aac", "-aac_coder:a", "fast", "-ac:a", "2", "-b:a", "192k"];
const VIEWER: &str = "phone";
const SOMEBODY_ELSE: &str = "tv";

struct Bench {
    engine: HlsEngine,
    film: PathBuf,
    dir: TempDir,
}

impl Bench {
    fn new(name: &str) -> Self {
        let dir = temp_dir(name);
        Self {
            engine: HlsEngine::new(dir.path().join("hls"), 4, 0),
            film: film(dir.path()),
            dir,
        }
    }

    fn asked(&self, opener: &'static str, engine: VideoEngine) -> Asked<'_> {
        Asked {
            item_id: "it1",
            input: self.film.to_str().expect("a path"),
            opener: Some(opener),
            audio: 0,
            mode: KEPT,
            anchor: 0,
            source: Some((64, 48)),
            engine,
            speech: None,
        }
    }

    async fn plays(&self, asked: Asked<'_>) {
        self.engine.master(asked).await.expect("a playlist");
    }

    /// How loud the sound of a whole session is, 1.0 being as loud as it can be.
    async fn loudness(&self, asked: Asked<'_>) -> f32 {
        let Asked { mode, engine, .. } = asked;
        let to = self.dir.path().join(format!("{engine:?}-{}", mode.token()));
        let sessions = HlsEngine::new(to.join("hls"), 4, 0);
        sessions.master(asked).await.expect("a playlist");
        let mut session = Vec::new();
        for name in once("init.mp4".into()).chain((0..10).map(|at| format!("seg_{at:05}.m4s"))) {
            let file = sessions.file("it1", mode, 0, 0, &name).await;
            session.extend(file.expect("a file of the session").0);
        }
        sessions.close().await;
        loudness_of(&session, &to.join("session.mp4"))
    }

    fn cut_the_film_in_half(&self) {
        let whole = std::fs::read(&self.film).expect("the film");
        std::fs::write(&self.film, &whole[..whole.len() / 2]).expect("half the film");
    }

    /// The folders ffmpeg writes in.
    fn folders(&self) -> Vec<PathBuf> {
        let entries = std::fs::read_dir(self.dir.path().join("hls")).expect("the cache");
        entries.flatten().map(|entry| entry.path()).filter(|path| path.is_dir()).collect()
    }

    async fn written(&self) -> BTreeMap<String, Vec<u8>> {
        while self.engine.live().await.iter().any(|session| session.running) {
            sleep(Duration::from_millis(20)).await;
        }
        files_in(&self.folders()[0])
    }

    /// What ffmpeg writes with the arguments a remux had before there was KV1.
    fn written_by_hand(&self, sound: &[&str]) -> BTreeMap<String, Vec<u8>> {
        let to = self.dir.path().join("by-hand");
        std::fs::create_dir_all(&to).expect("a folder");
        let ran = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin", "-threads", "1", "-copytb", "1"])
            .args(input::file(&self.film))
            .args(["-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy"])
            .args(sound)
            .args(["-f", "hls", "-hls_time", "2", "-hls_playlist_type", "event"])
            .args(["-hls_segment_type", "fmp4", "-hls_segment_options", "movflags=+skip_sidx"])
            .args(["-hls_fmp4_init_filename", "init.mp4", "-hls_segment_filename"])
            .arg(to.join("seg_%05d.m4s"))
            .args(["-hls_flags", "independent_segments+temp_file"])
            .arg(to.join("index.m3u8"))
            .status()
            .expect("run ffmpeg");
        assert!(ran.success());
        files_in(&to)
    }
}

fn loudness_of(session: &[u8], at: &Path) -> f32 {
    std::fs::write(at, session).expect("the session");
    let decoded = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::file(at))
        .args(["-vn", "-f", "f32le", "-"])
        .output()
        .expect("run ffmpeg");
    let samples = decoded.stdout.as_chunks::<4>().0.iter().map(|four| f32::from_le_bytes(*four));
    let (count, power) = samples.fold((0f32, 0f32), |(count, power), sample| {
        (count + 1.0, power + sample * sample)
    });
    (power / count).sqrt()
}

fn film(dir: &Path) -> PathBuf {
    let at = dir.join("film.mkv");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(crate::input::generated("testsrc=size=64x48:rate=25:duration=20"))
        .args(crate::input::generated("sine=frequency=440:duration=20"))
        .args(["-c:v", "libx264", "-g", "50", "-keyint_min", "50", "-sc_threshold", "0"])
        .args(["-c:a", "ac3", "-ac", "2", "-ar", "48000", "-shortest"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(made.success(), "ffmpeg could not write the film");
    at
}

fn files_in(dir: &Path) -> BTreeMap<String, Vec<u8>> {
    let entries = std::fs::read_dir(dir).expect("the folder");
    entries
        .flatten()
        .map(|entry| (entry.file_name().into_string().expect("a name"), entry.path()))
        .filter(|(name, _)| ["mp4", "m4s", "m3u8"].iter().any(|kind| name.ends_with(kind)))
        .map(|(name, path)| (name, std::fs::read(path).expect("a file")))
        .collect()
}

#[tokio::test]
async fn with_kv1_off_a_session_is_the_very_files_ffmpeg_wrote_before_it() {
    let bench = Bench::new("kv1-off-kept");
    let before = bench.written_by_hand(&["-c:a", "copy"]);

    bench.plays(bench.asked(VIEWER, VideoEngine::Ffmpeg)).await;

    assert!(before.len() > 5, "{:?}", before.keys());
    assert!(bench.written().await == before);
}

#[tokio::test]
async fn with_kv1_off_sound_is_converted_to_the_very_bytes_it_was_before_it() {
    let bench = Bench::new("kv1-off-converted");
    let before = bench.written_by_hand(&AAC);

    let asked = bench.asked(VIEWER, VideoEngine::Ffmpeg);
    bench.plays(Asked { mode: CONVERTED, ..asked }).await;

    assert!(bench.written().await == before);
}

#[tokio::test]
async fn with_kv1_on_a_film_is_played_with_no_ffmpeg_at_all() {
    let bench = Bench::new("kv1-on");

    bench.plays(bench.asked(VIEWER, VideoEngine::Kv1)).await;

    assert_eq!(bench.folders(), Vec::<PathBuf>::new());
}

#[tokio::test]
async fn sound_is_held_down_as_far_by_kv1_as_by_ffmpeg() {
    let bench = Bench::new("kv1-as-loud");

    for audio in [AudioMode::Aac, AudioMode::AacStandard, AudioMode::AacNight, AudioMode::AacBoost] {
        let mode = StreamMode::new(VideoMode::Copy, audio);
        let theirs = bench.asked(VIEWER, VideoEngine::Ffmpeg);
        let ours = bench.asked(VIEWER, VideoEngine::Kv1);
        let theirs = bench.loudness(Asked { mode, ..theirs }).await;
        let ours = bench.loudness(Asked { mode, ..ours }).await;

        assert!((ours / theirs - 1.0).abs() < 0.03, "{audio:?}: {ours} for {theirs}");
    }
}

#[tokio::test]
async fn six_speakers_are_held_down_as_far_as_two() {
    const NOTHING_ON_FOUR: f32 = 1.732;
    let bench = Bench::new("kv1-in-a-room");
    let on = |audio, speech| Asked {
        mode: StreamMode::new(VideoMode::Copy, audio),
        speech,
        ..bench.asked(VIEWER, VideoEngine::Kv1)
    };

    for (two, six) in [(AudioMode::Aac, AudioMode::Ac3), (AudioMode::AacNight, AudioMode::Ac3Night)] {
        let on_two = bench.loudness(on(two, None)).await;
        let on_six = NOTHING_ON_FOUR * bench.loudness(on(six, None)).await;

        assert!((on_six / on_two - 1.0).abs() < 0.03, "{six:?}: {on_six} for {on_two}");
    }
}

#[tokio::test]
async fn a_film_whose_speech_is_low_is_made_louder() {
    let bench = Bench::new("kv1-evened");
    let on = |engine, speech| Asked {
        mode: StreamMode::new(VideoMode::Copy, AudioMode::AacNight),
        speech,
        ..bench.asked(VIEWER, engine)
    };

    let as_most = bench.loudness(on(VideoEngine::Kv1, Some(-27.0))).await;
    let low = bench.loudness(on(VideoEngine::Kv1, Some(-37.0))).await;
    let low_by_ffmpeg = bench.loudness(on(VideoEngine::Ffmpeg, Some(-37.0))).await;

    assert!(low > 1.1 * as_most, "{low} for {as_most}");
    assert!((low / low_by_ffmpeg - 1.0).abs() < 0.03, "{low} for {low_by_ffmpeg}");
}

#[tokio::test]
async fn with_kv1_on_loud_sounds_are_held_down_with_no_ffmpeg_either() {
    let bench = Bench::new("kv1-on-held-down");

    for audio in [AudioMode::AacStandard, AudioMode::AacNight, AudioMode::AacBoost] {
        let mode = StreamMode::new(VideoMode::Copy, audio);
        let asked = bench.asked(VIEWER, VideoEngine::Kv1);
        bench.plays(Asked { mode, ..asked }).await;
    }

    assert_eq!(bench.folders(), Vec::<PathBuf>::new());
}

#[tokio::test]
async fn a_picture_that_is_converted_is_made_by_ffmpeg_whoever_has_kv1() {
    let bench = Bench::new("kv1-on-picture");
    let mode = StreamMode::new(VideoMode::H264, AudioMode::Aac);

    let asked = bench.asked(VIEWER, VideoEngine::Kv1);
    bench.plays(Asked { mode, ..asked }).await;

    assert_eq!(bench.folders().len(), 1);
}

#[tokio::test]
async fn a_damaged_film_kv1_cannot_read_is_the_very_files_of_ffmpeg() {
    let bench = Bench::new("kv1-on-damaged");
    bench.cut_the_film_in_half();
    let theirs = bench.written_by_hand(&["-c:a", "copy"]);

    bench.plays(bench.asked(VIEWER, VideoEngine::Kv1)).await;

    assert!(bench.written().await == theirs);
}

#[tokio::test]
async fn whoever_switches_kv1_off_is_given_ffmpeg_where_they_were_watching() {
    let bench = Bench::new("kv1-switched-off");
    bench.plays(bench.asked(VIEWER, VideoEngine::Kv1)).await;

    bench.plays(bench.asked(VIEWER, VideoEngine::Ffmpeg)).await;

    assert_eq!(bench.folders().len(), 1);
    assert_eq!(bench.engine.live().await.len(), 1);
}

#[tokio::test]
async fn a_film_somebody_else_watches_through_kv1_is_not_taken_from_them() {
    let bench = Bench::new("kv1-shared");
    bench.plays(bench.asked(SOMEBODY_ELSE, VideoEngine::Kv1)).await;

    bench.plays(bench.asked(VIEWER, VideoEngine::Ffmpeg)).await;

    assert_eq!(bench.folders(), Vec::<PathBuf>::new());
}

#[tokio::test]
async fn a_film_begun_elsewhere_through_kv1_does_not_answer_whoever_has_it_off() {
    let bench = Bench::new("kv1-elsewhere");
    bench.plays(bench.asked(SOMEBODY_ELSE, VideoEngine::Kv1)).await;

    let asked = bench.asked(VIEWER, VideoEngine::Ffmpeg);
    bench.plays(Asked { anchor: 8, ..asked }).await;

    assert_eq!(bench.folders().len(), 1);
    assert_eq!(bench.engine.live().await.len(), 2);
}
