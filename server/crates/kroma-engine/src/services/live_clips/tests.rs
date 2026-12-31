use std::path::Path;
use std::process::Command;

use kroma_testing::temp_dir;

use super::*;
use crate::domain::flags::Audience;
use crate::model::{AudioStream, MediaFile, Permission, VideoStream};
use crate::test_support::{test_state, test_user};

const HOME: Viewer = Viewer {
    line: Line::HOME,
    av1: false,
};
const AWAY: Viewer = Viewer {
    line: Line::AWAY,
    av1: false,
};

fn in_codec(codec: &str) -> VideoStream {
    VideoStream {
        codec: codec.to_owned(),
        ..VideoStream::default()
    }
}

fn film(at: &str, secs: u64, bits: u64) -> MediaItem {
    MediaItem {
        id: "m1".into(),
        abs_path: Some(at.to_owned()),
        duration_ms: Some(secs * 1000),
        video: Some(in_codec("h264")),
        audio_tracks: vec![AudioStream {
            codec: "aac".to_owned(),
            ..AudioStream::default()
        }],
        files: vec![MediaFile {
            abs_path: Some(at.to_owned()),
            size: Some(secs * bits / 8),
            ..MediaFile::default()
        }],
        ..MediaItem::default()
    }
}

fn recorded(at: &Path) -> MediaItem {
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(
            "testsrc=size=160x90:rate=12:duration=320",
        ))
        .args(kroma_media::input::generated("sine=duration=320"))
        .args(["-c:v", "libx264", "-preset", "ultrafast", "-g", "24", "-c:a", "aac"])
        .arg(at)
        .status()
        .expect("run ffmpeg");
    assert!(made.success());
    film(at.to_str().unwrap(), 320, 1_000_000)
}

#[test]
fn a_film_is_shown_as_it_is_only_where_the_line_carries_it_with_ease() {
    let light = film("/films/a.mkv", 7200, 7_900_000);
    let heavier = film("/films/a.mkv", 7200, 24_000_000);
    let heaviest = film("/films/a.mkv", 7200, 26_000_000);

    let shown = [&light, &heavier, &heaviest].map(|film| (is_light(film, HOME), is_light(film, AWAY)));

    assert_eq!(shown, [(true, true), (true, false), (false, false)]);
}

#[test]
fn a_film_whose_weight_nobody_knows_is_not_shown() {
    let known = film("/films/a.mkv", 7200, 1_000_000);
    let without_size = MediaItem {
        files: Vec::new(),
        ..known.clone()
    };
    let without_length = MediaItem {
        duration_ms: None,
        ..known
    };

    assert!(!is_light(&without_size, HOME));
    assert!(!is_light(&without_length, HOME));
}

#[test]
fn a_film_is_shown_in_what_every_device_reads_and_in_av1_to_those_that_do() {
    let shown = |video: Option<VideoStream>, viewer: Viewer| {
        let film = film("/films/a.mkv", 7200, 1_000_000);
        is_light(&MediaItem { video, ..film }, viewer)
    };
    let reads_av1 = Viewer { av1: true, ..HOME };

    let plain = ["h264", "hevc", "av1", "vp9"].map(|codec| shown(Some(in_codec(codec)), HOME));
    let with_av1 = ["av1", "vp9"].map(|codec| shown(Some(in_codec(codec)), reads_av1));

    assert_eq!(plain, [true, true, false, false]);
    assert_eq!(with_av1, [true, false]);
    let hdr = ["hevc", "av1"].map(|codec| VideoStream {
        hdr: true,
        ..in_codec(codec)
    });
    assert!(hdr.into_iter().all(|video| !shown(Some(video), reads_av1)));
    assert!(!shown(None, reads_av1));
}

#[test]
fn both_switches_have_to_be_on_for_a_viewer() {
    let state = test_state();
    let viewer = test_user("viewer", vec![Permission::Playback]);

    let shown = [
        (Audience::Nobody, Audience::Everyone),
        (Audience::Everyone, Audience::Nobody),
        (Audience::Everyone, Audience::Everyone),
    ]
    .map(|(clips, kv1)| {
        flags::choose(&state, Flag::PreviewClips, &clips);
        flags::choose(&state, Flag::Kv1, &kv1);
        are_shown_to(&state, &viewer)
    });

    assert_eq!(shown, [false, false, true]);
}

#[test]
fn the_clips_watched_last_are_held_and_the_others_forgotten() {
    let clips = LiveClips::default();
    let key = |track| Key {
        file: "/films/a.mkv".to_owned(),
        track,
    };
    let first = clips.held(key(0));
    let second = clips.held(key(1));

    for track in 2..=HELD as u32 {
        clips.held(key(0));
        clips.held(key(track));
    }

    assert!(Arc::ptr_eq(&first, &clips.held(key(0))));
    assert!(!Arc::ptr_eq(&second, &clips.held(key(1))));
}

#[test]
fn a_clip_nobody_watched_for_a_while_is_forgotten() {
    let clips = LiveClips::default();
    let key = Key {
        file: "/films/a.mkv".to_owned(),
        track: 0,
    };
    let watched = clips.held(key.clone());
    let long_ago = Instant::now().checked_sub(HELD_FOR).expect("a clock that goes back");
    clips.held.lock().unwrap()[0].used = long_ago;

    let again = clips.held(key);

    assert!(!Arc::ptr_eq(&watched, &again));
}

#[tokio::test]
async fn a_film_is_opened_once_for_everyone_who_watches_its_clip() {
    let dir = temp_dir("live-clip");
    let film = recorded(&dir.path().join("film.mp4"));
    let state = test_state();

    let first = clip(&state, &film, 0).await.expect("a clip");
    let second = clip(&state, &film, 0).await.expect("a clip");

    assert!(Arc::ptr_eq(&first, &second));
    assert!(first.file("0.m4s").unwrap().is_some());
}

#[tokio::test]
async fn a_film_that_cannot_be_read_has_no_clip() {
    let state = test_state();
    let gone = film("/films/gone.mkv", 7200, 1_000_000);
    let nowhere = MediaItem {
        abs_path: None,
        ..gone.clone()
    };

    assert!(clip(&state, &gone, 0).await.is_none());
    assert!(clip(&state, &nowhere, 0).await.is_none());
}

fn draw_scrub_bar(state: &AppState, film: &MediaItem) {
    let drawn = (film, VideoEngine::Ffmpeg);
    state.storyboard.generate_blocking_cancellable(drawn, &|| false).unwrap();
}

#[test]
fn a_scrub_bar_that_cannot_be_read_tells_of_no_scene() {
    let dir = temp_dir("live-clip-damaged");
    let film = recorded(&dir.path().join("film.mp4"));
    let state = test_state();
    draw_scrub_bar(&state, &film);
    let sheet = state.storyboard.drawn(&film).expect("a scrub bar");
    std::fs::write(sheet, "no picture").unwrap();

    assert_eq!(moments(&state, &film), None);
}

#[test]
fn the_scenes_are_looked_for_on_the_scrub_bar_of_a_film_that_has_one() {
    let dir = temp_dir("live-clip-scenes");
    let film = recorded(&dir.path().join("film.mp4"));
    let state = test_state();
    let before = moments(&state, &film);
    draw_scrub_bar(&state, &film);

    let after = moments(&state, &film).expect("scenes");

    assert_eq!(before, None);
    assert_eq!(after.len(), 4);
    assert!(after.is_sorted() && after[0] >= 320.0 * 0.08 && after[3] <= 320.0 * 0.6);
}
