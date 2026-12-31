use axum::body::to_bytes;

use super::*;
use crate::Unmetered;
use crate::ffmpeg_gate;
use crate::offline::small::Source;
use crate::offline::light::Chip;
use kroma_module_wire::VideoStream;
use kv1::{Film, Redrawn, Wanted, Whole};

const LONG_ENOUGH: u64 = 130;

/// A film in H.265, coded as `told`, with sound in `sound` and lines beside it.
pub(in crate::offline) fn film(dir: &Path, name: &str, (told, sound): (&str, &str)) -> PathBuf {
    let told = format!("log-level=none:keyint=12:{told}");
    let coded = ["-c:v", "libx265", "-x265-params", &told, "-pix_fmt", "yuv420p10le"];
    coded_film(dir, name, (&coded, sound))
}

/// Runs a test of the downloads in a process of its own, where nobody watches.
pub(in crate::offline) fn has_run_alone(test: &str) -> bool {
    let again = kroma_testing::alone(&format!("offline::{test}"));
    again.is_some_and(|mut again| again.status().expect("run the test").success() || panic!("{test}"))
}

fn coded_film(dir: &Path, name: &str, (coded, sound): (&[&str], &str)) -> PathBuf {
    let path = dir.join(name);
    let card = format!("testsrc2=size=128x72:rate=4:duration={LONG_ENOUGH},noise=alls=9:allf=t");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(&card))
        .args(input::generated(&format!("sine=frequency=440:duration={LONG_ENOUGH}")))
        .args(coded)
        .args(["-preset", "ultrafast", "-crf", "20", "-c:a", sound])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    path
}

/// `input` opened to be made smaller, with its first sound as it is.
pub(in crate::offline) fn opened(input: &Path) -> Arc<Whole> {
    let film = Film::open(input, &[(0, Wanted::Kept)]).expect("a film read here");
    Whole::smaller(film, Vec::new()).expect("a film made smaller here")
}

/// The same with some scenes to be drawn by `chip`.
pub(in crate::offline) fn opened_for(chip: &Chip, input: &Path) -> Arc<Whole> {
    let first = Redrawn::read(chip.begin(0.0).unwrap()).expect("pictures drawn anew");
    let film = Film::open(input, &[(0, Wanted::Kept)]).expect("a film read here");
    Whole::smaller_or_redrawn(film, Vec::new(), &first).expect("a film made smaller here")
}

/// A film of 30 seconds, whose pictures are full of noise every other six seconds.
pub(in crate::offline) fn heavy_film(dir: &Path, name: &str) -> PathBuf {
    let path = dir.join(name);
    let card = "testsrc2=size=320x180:rate=24:duration=30,noise=alls=5:allf=t,\
                noise=alls=80:allf=t:enable='lt(mod(t,12),6)'";
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(input::generated(card))
        .args(input::generated("sine=frequency=440:duration=30"))
        .args(["-c:v", "libx265", "-x265-params", "log-level=none:keyint=36:bframes=2"])
        .args(["-pix_fmt", "yuv420p10le", "-preset", "ultrafast", "-crf", "18", "-c:a", "ac3"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    path
}

fn source(input: &Path) -> Source {
    Source {
        input: input.to_path_buf(),
        duration: Duration::from_secs(LONG_ENOUGH),
        video: Some(VideoStream {
            codec: "hevc".to_owned(),
            width: Some(128),
            height: Some(72),
            ..VideoStream::default()
        }),
    }
}

fn smaller(prepared: &Prepared, input: &Path) -> Option<Recipe> {
    let shrunk = prepared.small().shrunk(&source(input))?;
    Some(Recipe {
        duration_ms: Some(LONG_ENOUGH * 1000),
        audio: Audio::Tracks(vec![(0, Sound::Copied)]),
        ..recipe(input, Video::Shrunk(shrunk))
    })
}

pub(in crate::offline) fn weight_of(file: &Path, stream: &str) -> u64 {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", stream])
        .args(["-show_entries", "packet=size", "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    let sizes = String::from_utf8_lossy(&out.stdout).into_owned();
    let sizes = sizes.lines().filter_map(|line| line.trim_end_matches(',').parse::<u64>().ok());
    sizes.sum()
}

fn codecs_of(file: &Path) -> String {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", "stream=codec_name", "-of", "csv=p=0"])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    let codecs = String::from_utf8_lossy(&out.stdout).replace(',', "");
    codecs.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[tokio::test]
async fn an_h265_film_is_made_smaller_and_the_server_learns_how_long_that_takes() {
    if has_run_alone("tests::shrunk::an_h265_film_is_made_smaller_and_the_server_learns_how_long_that_takes") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = smaller(&prepared, &input).expect("a film made smaller here");
    let offer = || {
        let shrunk = prepared.small().shrunk(&source(&input)).expect("a film made smaller here");
        prepared.small().offer_shrunk(&source(&input), &shrunk)
    };

    let before = offer();
    let path = file_of(&prepared, &wanted).await;
    let after = offer();

    let whole = std::fs::metadata(&input).unwrap().len();
    assert_eq!(codecs_of(&path), "hevc ac3");
    let [small, large] = [&path, &input].map(|film| weight_of(film, "v:0"));
    assert!(small * 10 < large * 7, "{small} of {large}, {after:?}");
    assert_eq!((before.bytes, before.takes), (whole / 2, None));
    assert_eq!(wanted.weight(), Some(whole / 2));
    assert!(after.takes.is_some_and(|takes| takes < Duration::from_secs(LONG_ENOUGH)));
    assert!(after.bytes.abs_diff(std::fs::metadata(&path).unwrap().len()) < whole / 100);
}

#[tokio::test]
async fn an_h264_film_is_made_smaller_and_stays_in_it() {
    if has_run_alone("tests::shrunk::an_h264_film_is_made_smaller_and_stays_in_it") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-h264");
    let coded = ["-c:v", "libx264", "-x264-params", "keyint=12:cabac=1", "-pix_fmt", "yuv420p"];
    let input = coded_film(dir.path(), "film.mkv", (&coded, "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let mut source = source(&input);
    source.video.as_mut().expect("a picture").codec = "h264".to_owned();
    let shrunk = prepared.small().shrunk(&source).expect("a film made smaller here");
    let wanted = Recipe {
        duration_ms: Some(LONG_ENOUGH * 1000),
        audio: Audio::Tracks(vec![(0, Sound::Copied)]),
        ..recipe(&input, Video::Shrunk(shrunk))
    };

    let path = file_of(&prepared, &wanted).await;

    assert_eq!(codecs_of(&path), "h264 ac3");
    assert_eq!(wanted.light_codec(), Some("h264"));
    assert!(!has(&wanted.args(), &["-tag:v", "hvc1"]));
    let [small, large] = [&path, &input].map(|film| weight_of(film, "v:0"));
    assert!(small * 10 < large * 8, "{small} of {large}");
}

#[tokio::test]
async fn some_scenes_are_light_for_a_player_that_takes_both_and_the_chip_that_fails_draws_none() {
    if has_run_alone("tests::shrunk::some_scenes_are_light_for_a_player_that_takes_both_and_the_chip_that_fails_draws_none") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-beside");
    let input = heavy_film(dir.path(), "film.mkv");
    let prepared = Prepared::open(dir.path().join("offline"));
    let alone = smaller(&prepared, &input).expect("a film made smaller here");
    let Video::Shrunk(shrunk) = &alone.video else { unreachable!() };
    let beside = |light| {
        let mut shrunk = *shrunk;
        shrunk.beside = Some(light);
        Recipe { video: Video::Shrunk(shrunk), ..alone.clone() }
    };
    let [drawn, failed] = [light::light_on_the_cpu(), light::light_on_a_chip()].map(beside);

    let made = file_of(&prepared, &drawn).await;
    let elsewhere = Prepared::open(dir.path().join("elsewhere"));
    let without = file_of(&elsewhere, &failed).await;

    let has = |file: &Path, name: &[u8]| std::fs::read(file).unwrap().windows(4).any(|four| four == name);
    assert_ne!(alone.token(), drawn.token());
    assert!(has(&made, b"avc1") && has(&made, b"hvc1"));
    assert!(!has(&without, b"avc1") && has(&without, b"hvc1"));
    assert_eq!(drawn.light_codec(), Some("hevc"));
}

#[test]
fn a_film_in_h264_and_one_that_would_lose_its_colours_have_no_light_scenes() {
    let dir = kroma_testing::temp_dir("offline-shrunk-mixed");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let mixed = |change: &dyn Fn(&mut VideoStream)| {
        let mut source = source(&input);
        change(source.video.as_mut().expect("a picture"));
        let shrunk = prepared.small().shrunk(&source).expect("a film made smaller here");
        shrunk.mixed(&source).beside
    };

    assert_eq!(mixed(&|video| video.hdr = true), None);
    assert_eq!(mixed(&|video| video.codec = "h264".to_owned()), None);
}

#[tokio::test]
async fn a_sound_that_is_not_read_here_goes_as_the_film_has_it() {
    if has_run_alone("tests::shrunk::a_sound_that_is_not_read_here_goes_as_the_film_has_it") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-sound");
    let params = "log-level=none:keyint=12:bframes=0";
    let coded = ["-c:v", "libx265", "-x265-params", params, "-pix_fmt", "yuv420p10le", "-ar", "32000"];
    let input = coded_film(dir.path(), "film.mkv", (&coded, "aac"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe {
        audio: Audio::Tracks(vec![(0, Sound::Stereo)]),
        ..smaller(&prepared, &input).expect("a film made smaller here")
    };

    let path = file_of(&prepared, &wanted).await;

    assert_eq!(codecs_of(&path), "hevc aac");
    assert!(weight_of(&path, "a:0").abs_diff(weight_of(&input, "a:0")) < 1000);
    assert!(weight_of(&path, "v:0") * 10 < weight_of(&input, "v:0") * 7);
}

#[tokio::test]
async fn a_film_goes_on_as_it_is_while_someone_watches_and_says_nothing_of_the_next_one() {
    let dir = kroma_testing::temp_dir("offline-shrunk-held");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = smaller(&prepared, &input).expect("a film made smaller here");
    let watched = ffmpeg_gate::reserve();

    let _ = prepared.prepare(wanted.clone(), 0).await;
    let followed = loop {
        if let Some(followed) = prepared.follow(wanted.clone()).await {
            break followed;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    };
    let taken = to_bytes(followed.into_body(Unmetered), usize::MAX).await.unwrap();
    let path = file_of(&prepared, &wanted).await;
    drop(watched);

    let shrunk = prepared.small().shrunk(&source(&input)).expect("a film made smaller here");
    assert_eq!(taken, std::fs::read(&path).unwrap());
    assert_eq!(weight_of(&path, "v:0"), weight_of(&input, "v:0"));
    assert_eq!(prepared.small().offer_shrunk(&source(&input), &shrunk).takes, None);
}

#[tokio::test]
async fn a_film_nobody_waits_for_any_more_is_not_made_smaller() {
    let dir = kroma_testing::temp_dir("offline-shrunk-given-up");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = smaller(&prepared, &input).expect("a film made smaller here");
    let watched = ffmpeg_gate::reserve();
    let _ = prepared.prepare(wanted.clone(), 0).await;
    let work = shelf::work(&root, &shelf::key(&wanted).unwrap());
    let deadline = Instant::now() + Duration::from_secs(20);
    while !work.is_dir() && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    prepared.give_up_light(&input);
    while work.is_dir() && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    drop(watched);

    assert!(!work.is_dir());
    assert!(prepared.ready(wanted.clone()).await.is_none());
}

#[tokio::test]
async fn a_film_that_can_no_longer_be_read_is_not_made_smaller() {
    let dir = kroma_testing::temp_dir("offline-shrunk-cut-short");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let root = dir.path().join("offline");
    let prepared = Prepared::open(root.clone());
    let wanted = smaller(&prepared, &input).expect("a film made smaller here");
    let watched = ffmpeg_gate::reserve();
    let _ = prepared.prepare(wanted.clone(), 0).await;
    let work = shelf::work(&root, &shelf::key(&wanted).unwrap());
    let deadline = Instant::now() + Duration::from_secs(20);
    while !work.is_dir() && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    tokio::time::sleep(Duration::from_millis(500)).await;
    std::fs::File::options().write(true).open(&input).unwrap().set_len(1000).unwrap();
    drop(watched);
    let made = settled(&prepared, &wanted).await;

    assert!(matches!(made, Readiness::StreamOnly), "{made:?}");
}

#[tokio::test]
async fn a_film_that_turns_out_not_to_be_known_goes_as_it_is() {
    let dir = kroma_testing::temp_dir("offline-shrunk-unknown");
    let known = film(dir.path(), "known.mkv", ("bframes=2", "ac3"));
    let unknown = film(dir.path(), "unknown.mkv", ("scaling-list=default", "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = smaller(&prepared, &known).expect("a film made smaller here");
    let wanted = Recipe { input: unknown.clone(), ..wanted };

    let path = file_of(&prepared, &wanted).await;

    assert!(smaller(&prepared, &unknown).is_none());
    assert_eq!(weight_of(&path, "v:0"), weight_of(&unknown, "v:0"));
}

#[test]
fn only_long_films_in_h264_or_h265_that_are_neither_large_nor_heavy_are_made_smaller() {
    let dir = kroma_testing::temp_dir("offline-shrunk-refused");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    std::fs::write(dir.path().join("notes.mkv"), "no film").unwrap();
    let prepared = Prepared::open(dir.path().join("offline"));
    let is_taken = |change: &dyn Fn(&mut Source, &mut VideoStream)| {
        let mut source = source(&input);
        let mut video = source.video.take().expect("a picture");
        change(&mut source, &mut video);
        source.video = Some(video);
        prepared.small().shrunk(&source).is_some()
    };

    assert!(is_taken(&|_, _| ()));
    assert!(!is_taken(&|_, video| video.codec = "av1".to_owned()));
    assert!(!is_taken(&|_, video| (video.width, video.height) = (Some(3840), Some(1600))));
    assert!(!is_taken(&|source, _| source.duration = Duration::from_secs(60)));
    for name in ["gone.mkv", "notes.mkv"] {
        assert!(!is_taken(&|source, _| source.input = dir.path().join(name)));
    }

    let heavy = std::fs::File::options().append(true).open(&input).unwrap();
    heavy.set_len(LONG_ENOUGH * 1_600_000).unwrap();
    assert!(!is_taken(&|_, _| ()));
}

#[test]
fn for_ffmpeg_a_film_made_smaller_is_the_film_as_it_is() {
    let dir = kroma_testing::temp_dir("offline-shrunk-args");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let prepared = Prepared::open(dir.path().join("offline"));

    let wanted = smaller(&prepared, &input).expect("a film made smaller here");

    assert!(has(&wanted.args(), &["-c:v", "copy", "-tag:v", "hvc1"]));
    assert_eq!(wanted.light_codec(), Some("hevc"));
    assert!(wanted.in_software().is_none());
}
