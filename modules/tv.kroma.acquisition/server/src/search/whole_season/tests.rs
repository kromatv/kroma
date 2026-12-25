use kroma::domain::RequestKind;
use kroma::host::testing::StubHost;
use kroma_module_sdk::requests::testing::FakeTmdb;
use serde_json::json;

use super::*;
use crate::search::best::test_world::{following, monitor, monitored, want, wanted_row};

const SHOW: TitleKey = (RequestKind::Show, 1);

fn host() -> StubHost {
    StubHost::with_core(db::testing::temp_pool("acq-whole-season"))
        .with_metadata_language("en-US")
        .with_tmdb_key("k")
}

fn listing(episodes: &'static [u32]) -> FakeTmdb {
    FakeTmdb::start(move |path| match path {
        "/tv/1" => (200, json!({ "name": "Show", "seasons": [{ "season_number": 2 }] })),
        _ => {
            let listed: Vec<_> = episodes
                .iter()
                .map(|n| json!({ "episode_number": n, "name": format!("E{n}") }))
                .collect();
            (200, json!({ "episodes": listed }))
        }
    })
}

fn monitoring(season: u32, episodes: &[u32]) -> StubHost {
    let host = host();
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &following(&show, 3));
    let rows: Vec<_> = episodes
        .iter()
        .map(|&n| wanted_row(&format!("e{n}"), &show, Some(season), Some(n), "wanted"))
        .collect();
    want(&host, &rows);
    host
}

fn pack(season: u32) -> SearchTarget {
    SearchTarget::season(1, "Show".into(), season, 3, None)
}

#[test]
fn a_film_or_an_episode_brings_only_what_it_names() {
    let host = monitoring(1, &[1]);
    let film = SearchTarget::movie(1, None, "Film".into(), None);
    let episode = SearchTarget::episode(1, "Show".into(), 1, 1);

    assert!(brings_only_monitored(&host, SHOW, &film).unwrap());
    assert!(brings_only_monitored(&host, SHOW, &episode).unwrap());
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn a_season_monitored_to_its_last_known_episode_is_whole_without_asking_tmdb() {
    let tmdb = listing(&[]);
    let host = monitoring(1, &[1, 2, 3]);

    assert!(brings_only_monitored(&host, SHOW, &pack(1)).unwrap());
    assert!(tmdb.requests().is_empty());
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn a_season_with_an_episode_switched_off_is_not_whole() {
    let _tmdb = listing(&[1, 2, 3]);
    let host = monitoring(1, &[1, 3]);

    assert!(!brings_only_monitored(&host, SHOW, &pack(1)).unwrap());
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn a_season_numbered_from_the_one_before_it_is_whole_when_every_episode_is_monitored() {
    let _tmdb = listing(&[13, 14]);

    let whole = monitoring(2, &[13, 14]);
    let part = monitoring(2, &[14]);

    assert!(brings_only_monitored(&whole, SHOW, &pack(2)).unwrap());
    assert!(!brings_only_monitored(&part, SHOW, &pack(2)).unwrap());
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn a_season_tmdb_gives_no_episode_of_is_not_taken_for_whole() {
    let _tmdb = listing(&[]);
    let host = monitoring(2, &[1, 2]);

    assert!(!brings_only_monitored(&host, SHOW, &pack(2)).unwrap());
}
