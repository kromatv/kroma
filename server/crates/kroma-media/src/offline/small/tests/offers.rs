use std::time::SystemTime;

use super::*;

const GIB: u64 = 1 << 30;

fn weighing(bench: &Bench, bytes: u64) -> Source {
    let path = bench.dir.path().join("heavy.mkv");
    std::fs::File::create(&path).unwrap().set_len(bytes).unwrap();
    source(path, 7200)
}

fn video(width: u32, height: u32) -> VideoStream {
    VideoStream {
        codec: "h264".to_owned(),
        width: Some(width),
        height: Some(height),
        bit_depth: Some(8),
        ..VideoStream::default()
    }
}

#[test]
fn a_heavy_film_is_offered_at_what_it_would_weigh() {
    let bench = Bench::new();
    let film = weighing(&bench, 8 * GIB);

    let offer = bench.small().offer(&film, 1);

    assert_eq!(
        offer,
        Some(Offer {
            bytes: 7200 * (146_000 + 24_000),
            takes: None,
        })
    );
}

#[test]
fn a_server_that_measured_itself_says_how_long_a_film_takes() {
    let bench = Bench::new();
    let film = weighing(&bench, 8 * GIB);
    let (minute, half) = (Duration::from_secs(60), Duration::from_secs(120));
    Pace::kept(LADDER[1], minute, half).write(&bench.root(), None);

    let offer = bench.small().offer(&film, 1).unwrap();

    assert_eq!(offer.bytes, 7200 * (146_000 + 24_000));
    assert_eq!(offer.takes, Some(Duration::from_secs(4 * 3600)));
}

#[test]
fn a_server_too_slow_for_4k_still_offers_a_full_hd_film() {
    let bench = Bench::new();
    let [full_hd, ultra_hd] = [(1920, 1080), (3840, 2160)].map(|(width, height)| Source {
        video: Some(video(width, height)),
        ..weighing(&bench, 8 * GIB)
    });

    Pace::too_slow().write(&bench.root(), ultra_hd.video.as_ref());

    assert_eq!(bench.small().offer(&ultra_hd, 1), None);
    assert!(bench.small().offer(&full_hd, 1).is_some());
}

#[test]
fn every_audio_track_kept_adds_its_weight() {
    let bench = Bench::new();
    let film = weighing(&bench, 8 * GIB);

    let [one, three] = [1, 3].map(|tracks| bench.small().offer(&film, tracks).unwrap().bytes);

    assert_eq!(three - one, 2 * 7200 * 24_000);
}

#[test]
fn a_busy_film_is_held_to_twice_the_average_and_to_what_still_saves_a_third() {
    let bench = Bench::new();
    let limit_of = |bytes: u64| {
        let film = weighing(&bench, bytes);
        let args = Piece::of(&film, 0.0, 1).args(&film, LADDER[0]);
        let at = args.iter().position(|arg| arg == "-maxrate").unwrap();
        args[at + 1].to_str().unwrap().parse::<u64>().unwrap()
    };

    assert_eq!(limit_of(8 * GIB), 8 * 2 * 146_000);
    assert_eq!(limit_of(2 * GIB), 8 * (2 * GIB * 70 / 100 / 7200 - 24_000));
}

#[test]
fn a_film_that_is_small_already_is_not_offered() {
    let bench = Bench::new();
    let film = weighing(&bench, GIB);

    assert_eq!(bench.small().offer(&film, 1), None);
}

#[test]
fn a_film_is_offered_from_the_byte_that_saves_enough() {
    let bench = Bench::new();
    let enough = (7200 * (146_000 + 24_000) * 100_u64).div_ceil(70);

    let less = bench.small().offer(&weighing(&bench, enough - 1), 1);
    let worth_it = bench.small().offer(&weighing(&bench, enough), 1);

    assert_eq!(less, None);
    assert!(worth_it.is_some());
}

#[test]
fn a_clip_under_two_minutes_is_not_offered() {
    let bench = Bench::new();
    let lasting = |seconds| Source {
        duration: Duration::from_secs(seconds),
        ..weighing(&bench, 8 * GIB)
    };

    assert_eq!(bench.small().offer(&lasting(119), 1), None);
    assert!(bench.small().offer(&lasting(120), 1).is_some());
}

#[test]
fn a_server_found_too_slow_is_measured_again_after_a_week() {
    let bench = Bench::new();
    let film = weighing(&bench, 8 * GIB);
    Pace::too_slow().write(&bench.root(), None);
    let refused = bench.small().offer(&film, 1);
    let a_week_ago = SystemTime::now() - Duration::from_secs(8 * 24 * 3600);
    let measured = std::fs::File::open(bench.root().join("pace.json")).unwrap();

    measured.set_modified(a_week_ago).unwrap();

    assert_eq!(refused, None);
    assert!(bench.small().offer(&film, 1).is_some());
}

#[test]
fn a_full_hd_picture_is_measured_with_the_smaller_ones_and_a_larger_one_apart() {
    let bench = Bench::new();
    let sized = |width, height| Pace::read(&bench.root(), Some(&video(width, height))).is_some();

    Pace::too_slow().write(&bench.root(), None);

    assert!(sized(1280, 720) && sized(1920, 1088));
    assert!(!sized(1920, 1089));
}
