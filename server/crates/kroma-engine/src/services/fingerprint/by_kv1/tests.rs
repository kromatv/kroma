use std::sync::atomic::{AtomicU32, Ordering};

use kroma_testing::{TempDir, temp_dir};

use super::super::{by_ffmpeg, fingerprint_window};
use super::*;
use crate::services::fingerprint::test_support::{episode_wav, melody, with_a_picture};

const LASTING_S: f64 = 60.0;

struct Episode {
    path: std::path::PathBuf,
    _folder: TempDir,
}

fn episode() -> Episode {
    let folder = temp_dir("by-kv1");
    let sound = folder.path().join("episode.wav");
    episode_wav(&sound, &[melody(7, LASTING_S as f32)]);
    Episode {
        path: with_a_picture(&sound, LASTING_S),
        _folder: folder,
    }
}

fn window(secs: u32, from_end: bool) -> Window {
    Window {
        secs,
        from_end,
        duration_s: LASTING_S,
    }
}

fn share_of_bits_apart(ours: &[u32], theirs: &[u32]) -> f64 {
    let apart: u32 = ours.iter().zip(theirs).map(|(a, b)| (a ^ b).count_ones()).sum();
    f64::from(apart) / f64::from(u32::BITS) / ours.len() as f64
}

#[test]
fn kv1_hears_what_ffmpeg_does_at_both_ends_of_an_episode() {
    let episode = episode();

    for window in [window(25, false), window(25, true)] {
        let ours = heard(&episode.path, window, (0, &|| false)).unwrap();

        let theirs = by_ffmpeg(&episode.path, window, &|| false).unwrap();
        let apart = share_of_bits_apart(&ours.data, &theirs.data);
        assert!(apart < 0.05, "{window:?}: {apart}");
        assert!(ours.data.len().abs_diff(theirs.data.len()) <= 1);
        assert!((ours.window_start_s - theirs.window_start_s).abs() < 0.1);
        assert!((ours.len_s - theirs.len_s).abs() < 0.1);
    }
}

#[test]
fn a_sound_kv1_reads_is_heard_by_it_and_any_other_by_ffmpeg() {
    let episode = episode();
    let bare = episode.path.with_extension("wav");
    let opening = window(20, false);
    let asked = |path| fingerprint_window(path, opening, (Some(0), &|| false)).unwrap();

    let by_kv1 = heard(&episode.path, opening, (0, &|| false)).unwrap();

    assert_eq!(asked(&episode.path), by_kv1);
    assert_ne!(by_ffmpeg(&episode.path, opening, &|| false).unwrap(), by_kv1);
    assert_eq!(asked(&bare), by_ffmpeg(&bare, opening, &|| false).unwrap());
}

#[test]
fn no_more_is_heard_than_the_window_is_long_and_an_ending_goes_to_the_real_end() {
    let episode = episode();
    let shorter_than_it_is = Window {
        duration_s: 50.0,
        ..window(20, true)
    };

    let opening = heard(&episode.path, window(20, false), (0, &|| false)).unwrap();
    let ending = heard(&episode.path, shorter_than_it_is, (0, &|| false)).unwrap();

    assert_eq!((opening.window_start_s, opening.len_s), (0.0, 20.0));
    assert_eq!(ending.window_start_s, 30.0);
    assert!((ending.len_s - 30.0).abs() < 0.1, "{}", ending.len_s);
}

#[test]
fn an_episode_that_is_over_by_then_or_is_called_off_is_not_heard() {
    let episode = episode();
    let past_its_end = Window {
        duration_s: 600.0,
        ..window(20, true)
    };

    let over = heard(&episode.path, past_its_end, (0, &|| false));
    let called_off = heard(&episode.path, window(20, false), (0, &|| true));

    assert_eq!(over.unwrap_err(), "it has no sound there");
    assert_eq!(called_off.unwrap_err(), "cancelled");
}

#[test]
fn one_called_off_halfway_is_not_kept_as_if_it_was_whole() {
    let episode = episode();
    let asked = AtomicU32::new(0);
    let stop = || asked.fetch_add(1, Ordering::Relaxed) > 20;

    let heard = heard(&episode.path, window(20, false), (0, &stop));

    assert_eq!(heard.unwrap_err(), "cancelled");
}

#[test]
fn an_ear_has_enough_at_the_last_sample_it_is_to_hear() {
    let mut ear = Ear::new(&config(), 8000, 1).unwrap();

    let wants_more = [10_000, 5998, 2, 6].map(|len| ear.hear(&vec![0; len]));

    assert_eq!(wants_more, [true, true, false, false]);
    assert_eq!(ear.fingerprint(3.0).unwrap().len_s, 1.0);
}

#[test]
fn what_follows_the_window_is_not_gone_through() {
    let episode = episode();
    let blocks_of = |secs| {
        let asked = AtomicU32::new(0);
        let stop = || asked.fetch_add(1, Ordering::Relaxed) == u32::MAX;
        heard(&episode.path, window(secs, false), (0, &stop)).unwrap();
        asked.into_inner()
    };

    let (short, long) = (blocks_of(10), blocks_of(50));

    assert!(short * 3 < long, "{short} {long}");
}
