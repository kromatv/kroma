use std::path::PathBuf;
use std::process::Command;

use crate::ffmpeg_gate::Footprint;

use super::*;

const SIZE: Size = (32, 18);

fn film(dir: &Path, how: &str) -> PathBuf {
    let film = dir.join("film.mkv");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-y"])
        .args(input::generated("testsrc=size=160x90:rate=8:duration=12"))
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        .args(["-x264-params", how])
        .arg(&film)
        .status();
    assert!(made.is_ok_and(|status| status.success()));
    film
}

fn read(film: &Path, seconds: Range<f64>) -> Result<Vec<Gray>, String> {
    let terms = Terms::unhurried(Footprint::LIGHT, &|| false);
    drawn(film, seconds, (SIZE, &terms))
}

#[test]
fn each_picture_is_drawn_once_and_tells_how_long_it_stands() {
    let dir = kroma_testing::temp_dir("gray-film");
    for how in ["open-gop=0", "open-gop=1:bframes=2"] {
        let film = film(
            dir.path(),
            &format!("{how}:keyint=24:min-keyint=24:scenecut=0"),
        );

        let pictures = read(&film, 1.0..90.0).unwrap();

        let seconds: Vec<usize> = pictures.iter().map(|picture| picture.seconds).collect();
        assert_eq!(seconds.iter().sum::<usize>(), 11, "{how}");
        assert_eq!(seconds.len(), 4, "{how}");
        assert!(pictures
            .iter()
            .all(|picture| picture.pixels.len() == 32 * 18));
        assert!(pictures
            .windows(2)
            .all(|two| two[0].pixels != two[1].pixels));
    }
}

#[test]
fn a_film_without_an_index_is_gone_through_before_its_pictures_are_drawn() {
    let dir = kroma_testing::temp_dir("gray-unindexed");
    let film = film(dir.path(), "keyint=24:min-keyint=24:scenecut=0");

    let pictures = read(&crate::test_support::unindexed(&film), 0.0..12.0);

    assert_eq!(pictures.map(|pictures| pictures.len()), Ok(4));
}

#[test]
fn what_kv1_does_not_read_or_is_over_by_then_is_an_error() {
    let dir = kroma_testing::temp_dir("gray-unread");
    let unread = dir.path().join("film.avi");
    std::fs::write(&unread, b"RIFF").unwrap();
    let little_by_little = film(dir.path(), "intra-refresh=1:keyint=24:bframes=0");

    let why = |film: &Path, seconds| read(film, seconds).err().unwrap();

    assert!(why(&unread, 0.0..9.0).contains("not repackaged here"));
    assert_eq!(
        why(&little_by_little, 0.0..9.0),
        "its pictures lean on others"
    );
    assert_eq!(why(&little_by_little, 12.0..90.0), "it is over by then");
}

#[test]
fn a_film_with_a_damaged_picture_is_an_error() {
    let dir = kroma_testing::temp_dir("gray-damaged");
    let film = film(dir.path(), "keyint=24:min-keyint=24:scenecut=0");
    let mut bytes = std::fs::read(&film).unwrap();
    let last = bytes
        .windows(4)
        .rposition(|unit| unit[1..] == [0x65, 0x88, 0x84])
        .unwrap();
    bytes[last..last + 200].fill(0xFF);
    std::fs::write(&film, bytes).unwrap();

    let refused = read(&film, 0.0..12.0).err();

    assert_eq!(refused, Some("3 of its 4 pictures were drawn".to_owned()));
}

#[test]
fn a_drawing_called_off_says_so() {
    let dir = kroma_testing::temp_dir("gray-stopped");
    let film = kroma_testing::clip(dir.path());
    let terms = Terms::unhurried(Footprint::LIGHT, &|| true);

    let refused = drawn(&film, 0.0..5.0, (SIZE, &terms)).err();

    assert_eq!(refused, Some("cancelled".to_owned()));
}
