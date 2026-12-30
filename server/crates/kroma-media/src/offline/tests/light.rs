use super::*;
use crate::ffmpeg_gate;
use crate::hls::{Light, LightCodec, Pipeline, VAAPI};
use crate::offline::light::Interest;
use crate::offline::small::Source;

const SECOND: Duration = Duration::from_secs(1);

fn pipeline_on_the_cpu() -> Pipeline {
    let Video::Reencode(pipeline) = on_the_cpu() else {
        unreachable!("the CPU re-encodes")
    };
    pipeline
}

pub(in crate::offline) fn light_on_the_cpu() -> Light {
    light_of((64, 48))
}

/// How a film whose pictures are of that `size` is made light on the processor.
pub(in crate::offline) fn light_of(size: (u32, u32)) -> Light {
    Light::on(pipeline_on_the_cpu(), LightCodec::H264, size)
}

pub(in crate::offline) fn light_on_a_chip() -> Light {
    let pipeline = Pipeline { accel: VAAPI, ..pipeline_on_the_cpu() };
    Light::on(pipeline, LightCodec::H264, (64, 48))
}

pub(super) fn light(input: &Path) -> Recipe {
    recipe(input, Video::Light(light_on_the_cpu()))
}

fn picture_of(file: &Path) -> String {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", "v:0"])
        .args([
            "-show_entries",
            "stream=codec_name,width,height",
            "-of",
            "csv=p=0",
        ])
        .args(input::file(file))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout).trim().to_owned()
}

fn film_of(bench: &Path, (bytes, seconds): (u64, u64)) -> Source {
    let input = bench.join("film.mkv");
    std::fs::File::create(&input)
        .unwrap()
        .set_len(bytes)
        .unwrap();
    Source {
        input,
        duration: Duration::from_secs(seconds),
        video: None,
    }
}

#[tokio::test]
async fn a_film_is_made_light_and_the_server_learns_how_long_that_takes() {
    let dir = kroma_testing::temp_dir("offline-light");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let film = film_of(dir.path(), (8 << 30, 7200));
    let takes = || {
        prepared
            .small()
            .offer_light(&film, &light_on_the_cpu(), 1)
            .unwrap()
            .takes
    };

    let before = takes();
    let _ = prepared.prepare(light(&source), 0).await;
    let path = file_of(&prepared, &light(&source)).await;

    assert_eq!(picture_of(&path), "h264,64,48");
    assert_eq!(before, None);
    assert!(takes().is_some_and(|time| time > Duration::ZERO));
}

#[tokio::test]
async fn a_light_download_waits_while_someone_watches_and_goes_on_after() {
    let dir = kroma_testing::temp_dir("offline-light-held");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let watched = ffmpeg_gate::reserve();

    let _ = prepared.prepare(light(&source), 0).await;
    tokio::time::sleep(SECOND).await;
    let held = prepared.prepare(light(&source), 0).await;
    let followed = prepared.follow(light(&source)).await;
    drop(watched);

    assert!(
        matches!(held, Readiness::Preparing { follow: false, .. }),
        "{held:?}"
    );
    assert!(followed.is_none());
    assert!(matches!(
        settled(&prepared, &light(&source)).await,
        Readiness::Ready { .. }
    ));
}

#[tokio::test]
async fn a_download_of_another_title_is_made_while_a_light_one_stands_still() {
    let dir = kroma_testing::temp_dir("offline-light-aside");
    let (source, another) = (clip(dir.path()), dir.path().join("another.mkv"));
    std::fs::copy(&source, &another).unwrap();
    let ordinary = recipe(&another, on_the_cpu());
    let prepared = Prepared::open(dir.path().join("offline"));
    let watched = ffmpeg_gate::reserve();
    let _ = prepared.prepare(light(&source), 0).await;
    let work = shelf::work(&prepared.0.root, &shelf::key(&light(&source)).unwrap());
    let deadline = Instant::now() + 20 * SECOND;
    while !work.is_dir() && Instant::now() < deadline {
        tokio::time::sleep(SECOND / 10).await;
    }

    let _ = prepared.prepare(ordinary.clone(), 0).await;
    let made = settled(&prepared, &ordinary).await;
    let held = prepared.prepare(light(&source), 0).await;
    drop(watched);

    assert!(matches!(made, Readiness::Ready { .. }), "{made:?}");
    assert!(matches!(held, Readiness::Preparing { .. }), "{held:?}");
    let light = settled(&prepared, &light(&source)).await;
    assert!(matches!(light, Readiness::Ready { .. }), "{light:?}");
}

#[tokio::test]
async fn a_light_download_its_phone_gave_up_is_not_made_and_can_be_asked_again() {
    let dir = kroma_testing::temp_dir("offline-light-given-up");
    let source = clip(dir.path());
    let prepared = Prepared::open(dir.path().join("offline"));
    let watched = ffmpeg_gate::reserve();
    let _ = prepared.prepare(light(&source), 0).await;
    let key = shelf::key(&light(&source)).unwrap();

    prepared.give_up_light(&source);
    let deadline = Instant::now() + 20 * SECOND;
    while prepared.0.interest_in(&key).is_some() && Instant::now() < deadline {
        tokio::time::sleep(SECOND / 10).await;
    }
    let dropped = prepared.0.interest_in(&key).is_none();
    drop(watched);

    assert!(dropped);
    assert!(prepared.ready(light(&source)).await.is_none());
    assert!(matches!(
        settled(&prepared, &light(&source)).await,
        Readiness::Ready { .. }
    ));
}

#[cfg(target_os = "linux")]
#[test]
fn a_light_download_keeps_its_share_of_the_processor() {
    let dir = kroma_testing::temp_dir("offline-light-nice");
    let printed = dir.path().join("nice");
    let mut cmd = std::process::Command::new("sh");
    cmd.args(["-c", "nice > \"$0\""]).arg(&printed);

    crate::offline::light::run(cmd, Footprint::LIGHT, &|| false).unwrap();

    let ours = std::process::Command::new("nice").output().unwrap().stdout;
    assert_eq!(std::fs::read(printed).unwrap(), ours);
}

#[test]
fn a_download_someone_else_takes_or_asks_for_is_still_made() {
    let film = Path::new("film.mkv");
    let interest = Interest::in_film(film.to_owned());

    interest.give_up(Path::new("another.mkv"));
    assert!(!interest.is_gone());
    let taken = interest.follow();
    interest.give_up(film);
    assert!(!interest.is_gone());
    drop(taken);
    assert!(interest.is_gone());
    interest.renew();
    assert!(!interest.is_gone());
}

#[test]
fn a_light_film_weighs_its_picture_and_every_track_it_keeps() {
    let of = |tracks| Recipe {
        audio: Audio::Tracks((0..tracks).map(|index| (index, Sound::Stereo)).collect()),
        duration_ms: Some(7_200_000),
        ..light(Path::new("in.mkv"))
    };
    let unprobed = Recipe {
        audio: Audio::First(Sound::Stereo),
        ..of(1)
    };

    assert_eq!(of(1).weight(), Some(7200 * (250_000 + 24_000)));
    assert_eq!(of(2).weight(), Some(7200 * (250_000 + 48_000)));
    assert_eq!(unprobed.weight(), of(1).weight());
    assert_eq!(recipe(Path::new("in.mkv"), on_the_cpu()).weight(), None);
}

#[test]
fn a_film_is_offered_light_only_when_that_saves_a_third_of_it() {
    let dir = kroma_testing::temp_dir("offline-light-offer");
    let small = Prepared::open(dir.path().join("offline")).small();
    let offered = |film| {
        let film = film_of(dir.path(), film);
        small
            .offer_light(&film, &light_on_the_cpu(), 1)
            .map(|offer| offer.bytes)
    };

    assert_eq!(offered((8 << 30, 7200)), Some(7200 * 274_000));
    assert_eq!(offered((2 << 30, 7200)), None);
    assert_eq!(offered((8 << 30, 60)), None);
}

#[test]
fn a_speed_that_cannot_be_read_tells_no_time() {
    let dir = kroma_testing::temp_dir("offline-light-speed");
    let root = dir.path().join("offline");
    let small = Prepared::open(root.clone()).small();
    let light = light_on_the_cpu();
    std::fs::write(root.join(format!("light-speed-{}", light.kind())), "fast").unwrap();

    let film = film_of(dir.path(), (8 << 30, 7200));
    let offer = small.offer_light(&film, &light, 1).unwrap();

    assert_eq!(offer.takes, None);
}

#[test]
fn only_a_light_download_names_the_codec_it_is_made_in() {
    let film = Path::new("in.mkv");

    let named = [light(film), recipe(film, on_the_cpu())].map(|recipe| recipe.light_codec());

    assert_eq!(named, [Some("h264"), None]);
}

#[tokio::test]
async fn a_light_download_needs_the_room_it_takes_and_not_its_source_s() {
    let dir = kroma_testing::temp_dir("offline-light-room");
    let film = film_of(dir.path(), (8 << 30, 7200));
    let prepared = Prepared::open(dir.path().join("offline"));
    let wanted = Recipe {
        duration_ms: Some(7_200_000),
        ..light(&film.input)
    };

    let short = prepared.prepare(wanted.clone(), 1 << 30).await;
    let enough = prepared.prepare(wanted, 2 << 30).await;

    assert_eq!(short, Readiness::StreamOnly);
    assert!(matches!(enough, Readiness::Preparing { .. }));
}

#[test]
fn the_key_of_a_light_download_tells_its_codec_and_not_who_reads_the_source() {
    let dir = kroma_testing::temp_dir("offline-light-key");
    let source = dir.path().join("in.mkv");
    std::fs::write(&source, b"bytes").unwrap();
    let on_a_card = |codec| {
        let pipeline = Pipeline {
            accel: NVENC,
            effort: Pipeline::choose(None, None).effort,
        };
        recipe(
            &source,
            Video::Light(Light::on(pipeline, codec, (1920, 1080))),
        )
    };

    let hevc = on_a_card(LightCodec::Hevc);

    assert_ne!(shelf::key(&hevc), shelf::key(&on_a_card(LightCodec::H264)));
    assert_eq!(shelf::key(&hevc), shelf::key(&hevc.in_software().unwrap()));
    assert!(light(&source).in_software().is_none());
}
