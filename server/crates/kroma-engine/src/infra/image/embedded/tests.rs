use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Command;

use kroma_media::input;

use super::super::images_dir;
use super::super::test_support::scoped_dir;
use super::*;

fn video(dir: &Path, name: &str, contents: &str) -> PathBuf {
    let path = dir.join("media").join(name);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, contents).unwrap();
    path
}

fn made(graph: &str, args: &[&OsStr]) -> bool {
    let status = Command::new("ffmpeg")
        .args(["-y", "-loglevel", "error"])
        .args(input::generated(graph))
        .args(args)
        .status();
    matches!(status, Ok(s) if s.success())
}

fn film_with_a_cover(dir: &Path) -> Option<PathBuf> {
    let cover = dir.join("cover.jpg");
    let film = dir.join("film.mkv");
    let still = ["-frames:v".as_ref(), "1".as_ref(), cover.as_os_str()];
    let attach = [
        "-t".as_ref(),
        "1".as_ref(),
        "-attach".as_ref(),
        cover.as_os_str(),
        "-metadata:s:t:0".as_ref(),
        "mimetype=image/jpeg".as_ref(),
        film.as_os_str(),
    ];
    let made =
        made("testsrc=size=60x90:rate=1", &still) && made("testsrc=size=64x36:rate=5", &attach);
    made.then_some(film)
}

#[test]
fn a_picture_keeps_its_name_until_its_video_changes() {
    let dir = scoped_dir();
    let film = video(dir.path(), "film.mkv", "frames");
    let cover = Attached {
        video: &film,
        stream: 2,
    };

    let first = embedded_name(cover).unwrap();
    let again = embedded_name(cover).unwrap();
    let other = embedded_name(Attached { stream: 3, ..cover }).unwrap();
    std::fs::write(&film, "other frames").unwrap();
    let replaced = embedded_name(cover).unwrap();

    assert_eq!(first, again);
    assert_ne!(first, other);
    assert_ne!(first, replaced);
    assert!(first.starts_with(EMBEDDED_PREFIX));
}

#[test]
fn a_picture_in_a_video_that_is_gone_has_no_name() {
    let dir = scoped_dir();
    let gone = dir.path().join("media/none.mkv");

    let name = embedded_name(Attached {
        video: &gone,
        stream: 2,
    });

    assert_eq!(name, None);
}

#[test]
fn a_picture_ffmpeg_cannot_draw_is_not_cached_and_leaves_nothing_behind() {
    let dir = scoped_dir();
    let film = video(dir.path(), "ffmpeg-fails.mkv", "frames");
    let out = images_dir(dir.path()).join("embedded-broken.webp");

    let cached = cache_picture_embedded(
        Attached {
            video: &film,
            stream: 2,
        },
        &out,
        780,
    );

    assert!(!cached);
    assert_eq!(
        std::fs::read_dir(images_dir(dir.path())).unwrap().count(),
        0
    );
}

#[test]
fn a_cover_attached_to_a_matroska_file_is_cached_as_webp() {
    let dir = kroma_testing::temp_dir("embedded-cover");
    let Some(film) = film_with_a_cover(dir.path()) else {
        return;
    };
    let out = dir.path().join("images/embedded-cover.webp");

    let cached = cache_picture_embedded(
        Attached {
            video: &film,
            stream: 1,
        },
        &out,
        780,
    );

    let bytes = std::fs::read(&out).unwrap();
    assert!(cached);
    assert_eq!(&bytes[8..12], b"WEBP");
    assert_eq!(std::fs::read_dir(out.parent().unwrap()).unwrap().count(), 1);
}
