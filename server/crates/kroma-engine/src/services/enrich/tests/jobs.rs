use std::collections::HashSet;

use super::super::jobs::build_jobs;
use super::super::pins::Pins;
use crate::infra::image;
use crate::model::{Kind, MediaItem, Metadata, Show};

fn movie_with(id: &str, tmdb: u64) -> MediaItem {
    MediaItem {
        id: id.into(),
        title: "Dune".into(),
        kind: Kind::Movie,
        year: None,
        duration_ms: None,
        container: String::new(),
        video: None,
        audio: None,
        audio_tracks: Vec::new(),
        subtitles: Vec::new(),
        library: "lib".into(),
        show_id: None,
        show_title: None,
        season: None,
        episode: None,
        episode_end: None,
        episode_title: None,
        rel_path: None,
        added_at: String::new(),
        metadata: (tmdb != 0).then(|| Metadata {
            tmdb_id: tmdb,
            ..Metadata::blank()
        }),
        abs_path: None,
        files: Vec::new(),
        editions: Vec::new(),
        default_file_id: None,
        markers: Vec::new(),
        audio_analysis: None,
    }
}

fn data_dir() -> kroma_testing::TempDir {
    kroma_testing::temp_dir("enrich-jobs")
}

#[test]
fn a_movie_already_matched_still_enters_the_queue_carrying_its_id() {
    let dir = data_dir();

    let jobs = build_jobs(&[movie_with("m1", 603)], &[], &Pins::default(), dir.path());

    let job = jobs.iter().find(|j| j.id == "m1").expect("the movie");
    assert_eq!(job.resolved_tmdb, Some(603));
    assert_eq!(job.refetch, None);
}

#[test]
fn a_movie_that_never_matched_is_queued_to_be_matched() {
    let dir = data_dir();

    let jobs = build_jobs(&[movie_with("m1", 0)], &[], &Pins::default(), dir.path());

    let job = jobs.iter().find(|j| j.id == "m1").expect("the movie");
    assert_eq!(job.resolved_tmdb, None);
}

#[test]
fn a_pin_that_disagrees_with_the_id_on_file_re_matches() {
    let dir = data_dir();
    let mut pins = Pins::default();
    pins.items.insert("m1".into(), 999);

    let jobs = build_jobs(&[movie_with("m1", 603)], &[], &pins, dir.path());

    let job = jobs.iter().find(|j| j.id == "m1").expect("the movie");
    assert_eq!(job.resolved_tmdb, None);
    assert_eq!(job.pin, Some(999));
}

#[test]
fn a_movie_whose_cached_art_was_cleared_is_fetched_again_by_id() {
    let dir = data_dir();
    let mut movie = movie_with("m1", 603);
    movie.metadata.as_mut().unwrap().poster_url = Some("/api/images/gone.webp".into());

    let jobs = build_jobs(&[movie], &[], &Pins::default(), dir.path());

    let job = jobs.iter().find(|j| j.id == "m1").expect("the movie");
    assert_eq!(job.resolved_tmdb, None);
    assert_eq!(job.pin, None);
    assert_eq!(job.refetch, Some(603));
}

#[test]
fn a_movie_that_matched_and_kept_its_art_is_left_to_the_nightly_sweep() {
    let dir = data_dir();

    let jobs = build_jobs(&[movie_with("m1", 603)], &[], &Pins::default(), dir.path());

    assert!(!jobs[0].fetches(&HashSet::new()));
}

#[test]
fn a_movie_with_nothing_on_file_a_pin_or_cleared_art_is_fetched_after_a_scan() {
    let dir = data_dir();
    let mut pins = Pins::default();
    pins.items.insert("m2".into(), 999);
    let mut cleared = movie_with("m3", 603);
    cleared.metadata.as_mut().unwrap().poster_url = Some("/api/images/gone.webp".into());

    let jobs = build_jobs(
        &[movie_with("m1", 0), movie_with("m2", 603), cleared],
        &[],
        &pins,
        dir.path(),
    );

    assert!(
        jobs.iter().all(|job| job.fetches(&HashSet::new())),
        "{}",
        jobs.len()
    );
}

fn show_with(id: &str, tmdb: u64) -> Show {
    Show {
        id: id.into(),
        title: "Breaking Bad".into(),
        year: None,
        library: "lib".into(),
        season_count: 1,
        episode_count: 1,
        video: None,
        added_at: String::new(),
        metadata: movie_with("x", tmdb).metadata,
        progress: None,
    }
}

#[test]
fn a_show_whose_episodes_the_scan_moved_is_fetched_so_they_get_their_stills() {
    let dir = data_dir();
    let moved = HashSet::from(["s1".to_string()]);

    let jobs = build_jobs(&[], &[show_with("s1", 1396)], &Pins::default(), dir.path());

    assert!(jobs[0].fetches(&moved));
}

#[test]
fn a_show_the_scan_left_alone_is_left_to_the_nightly_sweep() {
    let dir = data_dir();

    let jobs = build_jobs(&[], &[show_with("s1", 1396)], &Pins::default(), dir.path());

    assert!(!jobs[0].fetches(&HashSet::new()));
}

#[test]
fn a_show_that_never_matched_is_fetched_whether_or_not_its_episodes_moved() {
    let dir = data_dir();

    let jobs = build_jobs(&[], &[show_with("s1", 0)], &Pins::default(), dir.path());

    assert!(jobs[0].fetches(&HashSet::new()));
}

#[test]
fn a_movie_whose_cached_art_is_on_disk_stays_settled() {
    let dir = data_dir();
    let images = image::images_dir(dir.path());
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join("here.webp"), b"x").unwrap();
    let mut movie = movie_with("m1", 603);
    movie.metadata.as_mut().unwrap().poster_url = Some("/api/images/here.webp".into());

    let jobs = build_jobs(&[movie], &[], &Pins::default(), dir.path());

    let job = jobs.iter().find(|j| j.id == "m1").expect("the movie");
    assert_eq!(job.resolved_tmdb, Some(603));
    assert_eq!(job.refetch, None);
}

#[test]
fn an_episode_is_enriched_with_its_show_and_never_queued_by_itself() {
    let dir = data_dir();
    let mut episode = movie_with("e1", 0);
    episode.kind = Kind::Episode;
    let mut video = movie_with("v1", 0);
    video.kind = Kind::Video;

    let jobs = build_jobs(&[episode, video], &[], &Pins::default(), dir.path());

    let queued: Vec<&str> = jobs.iter().map(|job| job.id.as_str()).collect();
    assert_eq!(queued, ["v1"]);
}

#[test]
fn a_movie_pinned_to_the_id_on_file_is_settled_and_still_carries_its_pin() {
    let dir = data_dir();
    let mut pins = Pins::default();
    pins.items.insert("m1".into(), 603);

    let jobs = build_jobs(&[movie_with("m1", 603)], &[], &pins, dir.path());

    assert_eq!(jobs[0].resolved_tmdb, Some(603));
    assert_eq!(jobs[0].pin, Some(603));
    assert_eq!(jobs[0].refetch, None);
}

#[test]
fn a_show_pinned_to_the_id_on_file_is_settled_and_carries_no_pin() {
    let dir = data_dir();
    let mut pins = Pins::default();
    pins.shows.insert("s1".into(), 1396);

    let jobs = build_jobs(&[], &[show_with("s1", 1396)], &pins, dir.path());

    assert_eq!(jobs[0].resolved_tmdb, Some(1396));
    assert_eq!(jobs[0].pin, None);
    assert_eq!(jobs[0].refetch, None);
}

#[test]
fn a_show_whose_pin_disagrees_with_the_id_on_file_is_matched_again() {
    let dir = data_dir();
    let mut pins = Pins::default();
    pins.shows.insert("s1".into(), 7);

    let jobs = build_jobs(&[], &[show_with("s1", 1396)], &pins, dir.path());

    assert_eq!(jobs[0].resolved_tmdb, None);
    assert_eq!(jobs[0].pin, Some(7));
    assert_eq!(jobs[0].refetch, None);
}

#[test]
fn a_show_whose_cached_art_was_cleared_is_fetched_again_by_id() {
    let dir = data_dir();
    let mut show = show_with("s1", 1396);
    show.metadata.as_mut().unwrap().logo_url = Some("/api/images/gone.webp".into());

    let jobs = build_jobs(&[], &[show], &Pins::default(), dir.path());

    assert_eq!(jobs[0].resolved_tmdb, None);
    assert_eq!(jobs[0].refetch, Some(1396));
    assert!(jobs[0].is_show);
}
