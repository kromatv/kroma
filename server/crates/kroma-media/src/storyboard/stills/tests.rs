use std::path::PathBuf;

use crate::ffmpeg_gate::Footprint;
use crate::input;
use crate::storyboard::{Decode, Drawing};

use super::*;

const SECONDS: [u32; 4] = [0, 3, 6, 9];
const AT_SIX_SECONDS: Range<usize> = 8_850..9_950;
const LEANING_BACK: &str = "open-gop=1:bframes=2:keyint=12:min-keyint=12:scenecut=0";
const ON_THEIR_OWN: &str = "bframes=0:keyint=12:min-keyint=12:scenecut=0";

fn h264(dir: &Path, how: &str) -> PathBuf {
    let film = dir.join("h264.mkv");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-y"])
        .args(input::generated("testsrc=size=160x90:rate=8:duration=12"))
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .args(["-x264-params", how])
        .arg(&film)
        .status()
        .unwrap();
    assert!(made.success());
    film
}

fn h265(dir: &Path) -> PathBuf {
    let film = dir.join("h265.mkv");
    std::fs::write(&film, include_bytes!("leaning-back.mkv")).unwrap();
    film
}

fn reading<'a>(film: &'a Path, cancel: &'a (dyn Fn() -> bool + Sync)) -> Grabber<'a> {
    Grabber {
        input: film.to_str().unwrap(),
        decode: Decode::Keyframes,
        drawing: Drawing::Tile,
        need: Footprint::LIGHT,
        cancel,
    }
}

fn tiles(film: &Path, by: fn(&Grabber, &[u32], &Path) -> Result<(), String>) -> Vec<Vec<u8>> {
    let scratch = kroma_testing::temp_dir("stills-tiles");
    let grabber = reading(film, &|| false);
    by(&grabber, &SECONDS, scratch.path()).unwrap();
    let read = |tile| std::fs::read(scratch.path().join(Drawing::Tile.name_of(tile))).unwrap();
    (0..4).map(read).collect()
}

fn are_the_same(film: &Path) -> Vec<bool> {
    let ours = tiles(film, |by, at, to| by.grab_found(at, to));
    let theirs = tiles(film, |by, at, to| by.grab(at, to));
    ours.iter().zip(&theirs).map(|(ours, theirs)| ours == theirs).collect()
}

#[test]
fn the_tiles_are_those_ffmpeg_finds_by_itself() {
    let dir = kroma_testing::temp_dir("stills-same");

    let on_their_own = are_the_same(&h264(dir.path(), ON_THEIR_OWN));
    let leaning_back = are_the_same(&h264(dir.path(), LEANING_BACK));
    let in_h265 = are_the_same(&h265(dir.path()));

    assert_eq!(on_their_own, [true; 4]);
    assert_eq!(leaning_back, [true; 4]);
    assert_eq!(in_h265, [true; 4]);
}

#[test]
fn a_film_with_no_index_has_the_tiles_it_would_have_with_one() {
    let dir = kroma_testing::temp_dir("stills-unindexed");
    let film = h264(dir.path(), ON_THEIR_OWN);
    let without = crate::test_support::unindexed(&film);

    let ours = [&film, &without].map(|film| tiles(film, |by, at, to| by.grab_found(at, to)));

    assert!(ours[0] == ours[1]);
}

#[test]
fn what_kv1_does_not_read_is_left_to_ffmpeg() {
    let dir = kroma_testing::temp_dir("stills-unread");
    let film = dir.path().join("film.avi");
    std::fs::write(&film, b"RIFF").unwrap();
    let grabber = reading(&film, &|| false);

    let refused = grabber.grab_found(&SECONDS, dir.path());

    assert!(refused.unwrap_err().contains("not repackaged here"));
}

#[test]
fn a_sheet_with_a_picture_missing_is_refused() {
    let dir = kroma_testing::temp_dir("stills-broken");
    let film = dir.path().join("broken.mkv");
    let mut broken = include_bytes!("leaning-back.mkv").to_vec();
    broken[AT_SIX_SECONDS].fill(0);
    std::fs::write(&film, broken).unwrap();
    let grabber = reading(&film, &|| false);

    let refused = grabber.grab_found(&SECONDS, dir.path());

    assert_eq!(refused, Err("tile 3 was not drawn".to_string()));
}

#[test]
fn a_drawing_called_off_says_so() {
    let dir = kroma_testing::temp_dir("stills-stopped");
    let film = kroma_testing::clip(dir.path());
    let grabber = reading(&film, &|| true);

    let refused = grabber.grab_found(&SECONDS, dir.path());

    assert_eq!(refused, Err("cancelled".to_string()));
}
