use std::sync::{Arc, Mutex};

use super::*;
use crate::monitoring::refresh::{needs_refresh, REFRESH_MIN_INTERVAL_MS};

fn show_counting(counts: &[(u32, u32)]) -> (FakeTmdb, Arc<Mutex<Vec<String>>>) {
    let seasons: Vec<serde_json::Value> = counts
        .iter()
        .map(|(season, count)| json!({ "season_number": season, "episode_count": count }))
        .collect();
    let read = Arc::new(Mutex::new(Vec::new()));
    let reading = Arc::clone(&read);
    let tmdb = FakeTmdb::start(move |path| {
        if path == "/tv/77" {
            let show = json!({ "name": "Show", "status": "Returning Series", "seasons": seasons });
            return (200, show);
        }
        reading.lock().unwrap().push(path.to_string());
        (200, json!({ "episodes": [] }))
    });
    (tmdb, read)
}

#[test]
fn a_film_already_on_disk_is_not_read_again() {
    let host = followed(RequestKind::Movie, CINEMA_MOVIE);
    exec(&host, "UPDATE wanted SET status = 'available'");
    let _later = film_released(None);

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}

#[test]
fn a_film_still_wanted_is_read_again() {
    let host = followed(RequestKind::Movie, CINEMA_MOVIE);
    let _later = film_released(None);

    assert_eq!(refresh_pass(&host).unwrap(), 1);
}

#[test]
fn a_season_counting_the_episodes_already_known_is_not_read_again() {
    let host = followed(RequestKind::Show, SHOW);
    let (_later, read) = show_counting(&[(1, 2), (2, 2)]);

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 1);
    assert!(read.lock().unwrap().is_empty());
}

#[test]
fn only_the_season_that_counts_more_episodes_is_read_again() {
    let host = followed(RequestKind::Show, SHOW);
    let (_later, read) = show_counting(&[(1, 2), (2, 3)]);

    refresh_pass(&host).unwrap();

    assert_eq!(*read.lock().unwrap(), ["/tv/77/season/2"]);
}

#[test]
fn a_season_with_an_undated_episode_is_read_again_whatever_it_counts() {
    let host = followed(RequestKind::Show, SHOW);
    exec(&host, "UPDATE wanted SET air_date = NULL WHERE season = 1");
    let (_later, read) = show_counting(&[(1, 2), (2, 2)]);

    refresh_pass(&host).unwrap();

    assert_eq!(*read.lock().unwrap(), ["/tv/77/season/1"]);
}

#[test]
fn a_title_refreshed_recently_is_left_alone() {
    let host = host();
    let _tmdb = tmdb();
    monitor(
        &host,
        RequestKind::Show,
        SHOW,
        &MonitorBody::default(),
        None,
    )
    .unwrap();

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}

#[test]
fn a_title_is_due_once_the_interval_since_its_last_read_is_over() {
    let host = followed(RequestKind::Show, SHOW);
    let title = monitored(&host, RequestKind::Show, SHOW).unwrap();

    assert!(!needs_refresh(&title, REFRESH_MIN_INTERVAL_MS - 1));
    assert!(needs_refresh(&title, REFRESH_MIN_INTERVAL_MS));
}

#[test]
fn an_ended_show_is_not_read_again() {
    let host = followed(RequestKind::Show, SHOW);
    exec(&host, "UPDATE monitored SET air_status = 'Ended'");
    let _tmdb = tmdb();

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}
