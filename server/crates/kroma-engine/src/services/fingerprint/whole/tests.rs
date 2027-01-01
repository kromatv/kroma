use std::path::PathBuf;

use kroma_testing::{TempDir, temp_dir};

use super::*;
use crate::services::fingerprint::test_support::{episode_wav, melody, with_a_picture};

const LASTING_S: f64 = 60.0;

struct Film {
    sound: PathBuf,
    picture: PathBuf,
    _folder: TempDir,
}

fn film() -> Film {
    let folder = temp_dir("whole");
    let sound = folder.path().join("film.wav");
    episode_wav(&sound, &[melody(7, LASTING_S as f32)]);
    Film {
        picture: with_a_picture(&sound, LASTING_S),
        sound,
        _folder: folder,
    }
}

fn share_of_bits_apart(ours: &[u32], theirs: &[u32]) -> f64 {
    let apart: u32 = ours.iter().zip(theirs).map(|(a, b)| (a ^ b).count_ones()).sum();
    f64::from(apart) / f64::from(u32::BITS) / ours.len() as f64
}

#[test]
fn a_film_is_heard_to_its_end() {
    let film = film();

    let items = whole(&film.sound, (None, &|| false)).unwrap();

    let lasting = items.len() as f32 * config().item_duration_in_seconds();
    assert!((f64::from(lasting) - LASTING_S).abs() < 3.0, "{lasting}");
}

#[test]
fn kv1_and_ffmpeg_hear_the_same_film() {
    let film = film();

    let ours = whole(&film.picture, (Some(0), &|| false)).unwrap();
    let theirs = whole(&film.picture, (None, &|| false)).unwrap();

    assert_ne!(ours, theirs);
    assert!(ours.len().abs_diff(theirs.len()) <= 1);
    let apart = share_of_bits_apart(&ours, &theirs);
    assert!(apart < 0.05, "{apart}");
}

#[test]
fn a_film_kv1_does_not_read_is_left_to_ffmpeg() {
    let film = film();

    let asked_of_kv1 = whole(&film.sound, (Some(0), &|| false)).unwrap();

    assert_eq!(asked_of_kv1, whole(&film.sound, (None, &|| false)).unwrap());
}

#[test]
fn a_file_with_no_sound_or_no_film_in_it_is_an_error() {
    let folder = temp_dir("whole-broken");
    let broken = folder.path().join("not-media.mkv");
    std::fs::write(&broken, b"this is not a container").unwrap();
    let silent = folder.path().join("nothing.wav");
    crate::test_support::write_test_wav(&silent, 0.0, 1);

    assert!(whole(&broken, (None, &|| false)).is_err());
    assert!(whole(&silent, (None, &|| false)).is_err());
}

#[test]
fn a_listening_that_is_called_off_is_an_error() {
    let film = film();

    assert!(whole(&film.sound, (None, &|| true)).is_err());
    assert!(whole(&film.picture, (Some(0), &|| true)).is_err());
}
