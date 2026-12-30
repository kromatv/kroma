use std::path::Path;

use kroma_primitives::short_hash;
use kroma_requests::tmdb::IMG;
use serde_json::json;

use super::super::episodes::{still_for, still_gone};
use super::support::*;
use crate::db;
use crate::infra::image::images_dir;
use crate::infra::image::test_support::scoped_dir;
use crate::infra::metadata::EpisodeArt;
use crate::model::{MediaItem, Metadata};
use crate::state::SharedState;

fn webp(width: u16) -> Vec<u8> {
    let [low, high] = width.to_le_bytes();
    let header = b"RIFF\x16\0\0\0WEBPVP8 \x0a\0\0\0\0\0\0\x9d\x01\x2a";
    [header.as_slice(), &[low, high, 169, 0]].concat()
}

fn put_still(data_dir: &Path, name: &str, width: u16) -> String {
    std::fs::create_dir_all(images_dir(data_dir)).unwrap();
    std::fs::write(images_dir(data_dir).join(name), webp(width)).unwrap();
    format!("/api/images/{name}")
}

fn copy_of(url: &str) -> String {
    format!("{}.webp", short_hash(url))
}

fn shown(state: &SharedState) -> Option<String> {
    let episode = db::get_item(&state.db, EPISODE_ID).unwrap().unwrap();
    episode.metadata.and_then(|m| m.backdrop_url)
}

fn showing(url: &str) -> MediaItem {
    let state = state_with_show();
    showing_in(&state, url);
    db::get_item(&state.db, EPISODE_ID).unwrap().unwrap()
}

fn showing_in(state: &SharedState, url: &str) {
    let still = Metadata {
        backdrop_url: Some(url.into()),
        ..Metadata::blank()
    };
    db::set_item_metadata(&state.db, EPISODE_ID, &still).unwrap();
}

fn art(file: &str) -> EpisodeArt {
    EpisodeArt {
        episode: 1,
        still_url: Some(format!("{IMG}/w300/{file}")),
        wide_still_url: Some(format!("{IMG}/w1280/{file}")),
        name: None,
        overview: None,
        air_date: None,
        rating: None,
        runtime_min: None,
    }
}

#[test]
fn an_episode_shown_by_a_small_still_gets_the_wide_one() {
    let _tmdb = tmdb_answering_season(json!({
        "episodes": [{ "episode_number": 1, "name": "Pilot", "still_path": "/s1.jpg" }],
    }));
    let state = state_with_show();
    let data_dir = &state.config.data_dir;
    let small = put_still(data_dir, &copy_of(&format!("{IMG}/w300/s1.jpg")), 300);
    let wide = put_still(data_dir, &copy_of(&format!("{IMG}/w1280/s1.jpg")), 1280);
    showing_in(&state, &small);

    enrich_show(&state, &["en"]);

    assert_eq!(shown(&state), Some(wide));
}

#[test]
fn only_a_still_fetched_small_is_fetched_again() {
    let dir = scoped_dir();
    let small = showing(&put_still(dir.path(), "a.webp", 300));
    let wide = showing(&put_still(dir.path(), "b.webp", 1280));
    let beside = showing(&put_still(dir.path(), "beside-c.webp", 300));
    let gone = showing("/api/images/d.webp");

    let fetched = [small, wide, beside, gone].map(|episode| still_gone(dir.path(), &episode));

    assert_eq!(fetched, [true, false, false, true]);
}

#[test]
fn a_wide_still_out_of_reach_leaves_the_small_one_in_place() {
    let dir = scoped_dir();
    let small = put_still(dir.path(), "a.webp", 300);
    let episode = showing(&small);

    let kept = still_for(dir.path(), &episode, &art("bad.jpg"));

    assert_eq!(kept, Some(small));
}

#[test]
fn a_still_out_of_reach_is_shown_from_where_it_is_when_none_is_on_disk() {
    let dir = scoped_dir();
    let episode = showing("/api/images/gone.webp");

    let shown = still_for(dir.path(), &episode, &art("bad.jpg"));

    assert_eq!(shown, Some(format!("{IMG}/w1280/bad.jpg")));
}
