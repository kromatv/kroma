use std::process::Command;

use kroma_media::ffmpeg_run::Cancel;
use kroma_media::input;
use kroma_media::storyboard::{Plan, TILE_H, TILE_W};
use kroma_testing::TempDir;

use super::*;
use crate::infra::image::test_support::scoped_dir;

const CLIP_S: u32 = 12;

struct Bench {
    dir: TempDir,
    storyboard: Storyboard,
}

fn bench() -> Bench {
    let dir = kroma_testing::temp_dir("storyboard");
    let storyboard = Storyboard::new(dir.path());
    Bench { dir, storyboard }
}

fn bench_with_fake_tools(data_dir: &str) -> Bench {
    let dir = scoped_dir();
    let storyboard = Storyboard::new(&dir.path().join(data_dir));
    Bench { dir, storyboard }
}

impl Bench {
    fn film(&self, name: &str) -> MediaItem {
        MediaItem {
            id: "film".to_string(),
            abs_path: Some(self.dir.path().join(name).display().to_string()),
            duration_ms: Some(u64::from(CLIP_S) * 1000),
            ..MediaItem::default()
        }
    }

    fn clip(&self) -> MediaItem {
        let film = self.film("clip.mp4");
        let made = Command::new("ffmpeg")
            .args(["-y", "-v", "error"])
            .args(input::generated(&format!(
                "testsrc=size=320x180:rate=4:duration={}",
                CLIP_S + 1
            )))
            .args(["-c:v", "libx264", "-g", "4", "-bf", "0", "-pix_fmt", "yuv420p"])
            .arg(film.abs_path.as_deref().unwrap())
            .status()
            .unwrap();
        assert!(made.success());
        film
    }

    fn draw(&self, film: &MediaItem, cancel: Cancel) -> Result<(), String> {
        self.draw_by((film, VideoEngine::Ffmpeg), cancel)
    }

    fn draw_by(&self, by: (&MediaItem, VideoEngine), cancel: Cancel) -> Result<(), String> {
        self.storyboard.generate_blocking_cancellable(by, cancel)
    }

    async fn settled(&self, film: &MediaItem) -> Status {
        loop {
            match self.storyboard.get(film, VideoEngine::Ffmpeg).await {
                Status::Pending => tokio::time::sleep(Duration::from_millis(20)).await,
                settled => return settled,
            }
        }
    }
}

#[test]
fn a_ten_bit_source_keys_its_sheet_apart_from_the_black_one_it_had() {
    let eight = Storyboard::key("/films/one.mkv", tiles_of(Some(8)));

    let ten = Storyboard::key("/films/one.mkv", tiles_of(Some(10)));

    assert_eq!(eight, short_hash("/films/one.mkv:0:v3"));
    assert_eq!(ten, short_hash("/films/one.mkv:0:v3:rgb24"));
}

#[test]
fn a_source_whose_depth_nothing_measured_keeps_the_sheet_it_has() {
    let kept = [None, Some(8)].map(tiles_of);

    assert_eq!(kept, ["", ""]);
    assert_eq!(tiles_of(Some(9)), ":rgb24");
}

#[tokio::test]
async fn a_film_asked_for_twice_is_drawn_once_and_its_sheet_holds_every_tile() {
    let bench = bench();
    let film = bench.clip();

    let first = bench.storyboard.get(&film, VideoEngine::Ffmpeg).await;
    let again = bench.storyboard.get(&film, VideoEngine::Ffmpeg).await;
    let attempts = bench.storyboard.attempts.lock().unwrap().len();
    let settled = bench.settled(&film).await;

    assert!(matches!((first, again), (Status::Pending, Status::Pending)));
    assert_eq!(attempts, 1);
    let Status::Ready(manifest) = settled else {
        panic!("no storyboard");
    };
    let plan = Plan::for_duration(f64::from(CLIP_S));
    assert_eq!(
        (manifest.cols, manifest.rows, manifest.count),
        (plan.cols, plan.rows, plan.count)
    );
    assert_eq!(
        (manifest.duration, manifest.interval),
        (12.0, f64::from(plan.interval))
    );
    let key = Storyboard::key(film.abs_path.as_deref().unwrap(), "");
    assert_eq!(
        manifest.url,
        format!("/api/items/film/storyboard.img?v={key}")
    );
    let ended = async {
        while !bench.storyboard.attempts.lock().unwrap().is_empty() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    assert!(tokio::time::timeout(Duration::from_secs(10), ended).await.is_ok());

    let (sheet, _) = bench.storyboard.sheet(&film).await.unwrap();
    let drawn = bench.dir.path().join("drawn");
    std::fs::write(&drawn, sheet).unwrap();
    let probed = tokio::process::Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_entries",
            "stream=width,height",
            "-of",
            "csv=p=0",
        ])
        .args(input::file(&drawn))
        .output()
        .await
        .unwrap();
    assert_eq!(
        String::from_utf8_lossy(&probed.stdout).trim(),
        format!("{},{}", plan.cols * TILE_W, plan.rows * TILE_H)
    );
}

#[tokio::test]
async fn a_film_nothing_can_draw_is_not_tried_again_for_two_minutes() {
    let bench = bench();
    let film = bench.film("broken.mp4");
    std::fs::write(film.abs_path.as_deref().unwrap(), b"not a film").unwrap();
    let since = |ago| {
        let mut attempts = bench.storyboard.attempts.lock().unwrap();
        let attempt = attempts.values_mut().next().unwrap();
        assert!(matches!(attempt, Attempt::FailedAt(_)));
        *attempt = Attempt::FailedAt(Instant::now() - ago);
    };

    let failed = bench.settled(&film).await;
    since(FAIL_COOLDOWN - Duration::from_secs(5));
    let soon = bench.storyboard.get(&film, VideoEngine::Ffmpeg).await;
    since(FAIL_COOLDOWN);
    let later = bench.storyboard.get(&film, VideoEngine::Ffmpeg).await;

    assert!(matches!(
        (failed, soon),
        (Status::Unavailable, Status::Unavailable)
    ));
    assert!(matches!(later, Status::Pending));
}

#[tokio::test]
async fn a_film_with_no_file_or_no_length_has_no_storyboard() {
    let bench = bench();
    let gone = bench.film("gone.mp4");
    let endless = MediaItem {
        duration_ms: Some(0),
        ..bench.film("endless.mp4")
    };
    let listed = MediaItem {
        abs_path: None,
        ..bench.film("listed.mp4")
    };

    for film in [&gone, &endless, &listed] {
        assert!(matches!(
            bench.storyboard.get(film, VideoEngine::Ffmpeg).await,
            Status::Unavailable
        ));
        assert!(bench.storyboard.sheet(film).await.is_none());
        assert!(!bench.storyboard.is_cached(film));
    }
    let one_millisecond = MediaItem {
        duration_ms: Some(1),
        ..gone
    };
    assert!(playable(&one_millisecond, VideoEngine::Ffmpeg).is_some());
    let refused = bench.draw(&endless, &|| false);
    assert_eq!(refused.unwrap_err(), "no media file or unknown duration");
}

#[test]
fn a_storyboard_is_made_once_and_again_after_it_is_thrown_away() {
    let bench = bench();
    let film = bench.clip();
    let make = |cancelled: bool| bench.draw(&film, &move || cancelled);

    let stopped = make(true);
    let left: Vec<_> = std::fs::read_dir(&bench.storyboard.dir).unwrap().collect();
    let made = make(false);
    let kept = make(true);
    bench.storyboard.invalidate(&film);
    let gone = !bench.storyboard.is_cached(&film);
    let again = make(true);

    assert!(stopped.is_err());
    assert!(left.is_empty(), "{left:?}");
    assert_eq!((made, kept), (Ok(()), Ok(())));
    assert!(gone);
    assert!(again.is_err());
}

#[test]
fn a_box_with_no_webp_encoder_draws_a_jpeg_and_says_what_failed_when_it_cannot_either() {
    let bench = bench_with_fake_tools("cwebp-fails-no-libwebp");
    let film = bench.film("film.mp4");
    let [_, webp, jpeg] = bench.storyboard.files(&film).try_into().unwrap();

    let drawn = bench.draw(&film, &|| false);
    let made = (webp.exists(), jpeg.exists());
    bench.storyboard.invalidate(&film);
    std::fs::create_dir(&jpeg).unwrap();
    let refused = bench.draw(&film, &|| false).unwrap_err();

    assert_eq!((drawn, made), (Ok(()), (false, true)));
    assert!(refused.contains("no WebP encoder"), "{refused}");
    assert!(refused.contains("could not publish the jpg"), "{refused}");
}

#[test]
fn a_drawing_cancelled_with_some_tiles_done_is_not_published() {
    const FOLDERS: usize = 2;
    const DRAWN_AT_ONCE: usize = 8;
    let bench = bench_with_fake_tools("");
    let film = MediaItem {
        duration_ms: Some(60_000),
        ..bench.film("film.mp4")
    };
    let written = || walkdir::WalkDir::new(&bench.storyboard.dir).into_iter().count();

    let stopped = bench.draw(&film, &|| written() > FOLDERS + DRAWN_AT_ONCE);

    assert_eq!(stopped, Err("cancelled".to_string()));
    assert!(!bench.storyboard.is_cached(&film));
}

#[test]
fn the_sheet_kv1_draws_is_the_one_ffmpeg_draws() {
    let bench = bench();
    let film = bench.clip();
    let drawn_by = |engine| {
        bench.storyboard.invalidate(&film);
        bench.draw_by((&film, engine), &|| false).unwrap();
        let sheets = bench.storyboard.files(&film);
        sheets.iter().filter_map(|file| std::fs::read(file).ok()).collect::<Vec<_>>()
    };

    let [ours, theirs] = [VideoEngine::Kv1, VideoEngine::Ffmpeg].map(drawn_by);

    assert_eq!(ours.len(), 2);
    assert!(ours == theirs);
}

#[test]
fn a_film_kv1_does_not_read_has_its_sheet_all_the_same() {
    let bench = bench_with_fake_tools("");
    let film = bench.film("film.mp4");

    let drawn = bench.draw_by((&film, VideoEngine::Kv1), &|| false);

    assert_eq!(drawn, Ok(()));
    assert!(bench.storyboard.is_cached(&film));
}

#[test]
fn a_drawing_with_nowhere_to_work_says_so() {
    let bench = bench();
    std::fs::write(&bench.storyboard.dir, "a file").unwrap();

    let refused = bench.draw(&bench.film("film.mp4"), &|| false);

    assert!(refused.unwrap_err().contains("scratch dir"));
}
