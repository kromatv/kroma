use kroma::testing::blocking;

use super::*;
use crate::search::best::test_world::{host, Fakes};

fn body(kind: Option<&str>, season: Option<u32>, episode: Option<u32>) -> ManualSearchBody {
    ManualSearchBody {
        query: "Breaking Bad".into(),
        kind: kind.map(str::to_string),
        season,
        episode,
    }
}

fn release(
    title: &str,
    magnet: Option<&str>,
    link: Option<&str>,
) -> crate::points::indexer::Release {
    crate::points::indexer::Release {
        title: title.into(),
        guid: "g1".into(),
        link: link.map(str::to_string),
        magnet: magnet.map(str::to_string),
        size_bytes: Some(2048),
        seeders: Some(7),
        leechers: Some(1),
        published_at: Some("2024-01-01".into()),
        details_url: Some("https://t/1".into()),
        ..Default::default()
    }
}

#[test]
fn a_view_carries_what_the_release_name_was_parsed_into() {
    let v = to_view(
        &release(
            "The.Matrix.1999.1080p.BluRay.x265-GRP",
            Some("magnet:?xt=1"),
            None,
        ),
        "idx1",
        "Tracker",
    );
    assert_eq!(
        v.indexer_id, "idx1",
        "so a row keys on the indexer it came from"
    );
    assert_eq!(v.indexer_name, "Tracker");
    assert_eq!(v.parsed_title, "The Matrix");
    assert_eq!(v.year, Some(1999));
    // The variant name with its `R` stripped, so `Res::R1080` reads "1080".
    assert_eq!(v.resolution.as_deref(), Some("1080"));
    assert_eq!(
        v.codec.as_deref(),
        Some("Hevc"),
        "x265 is HEVC, named by its variant"
    );
    assert_eq!(v.seeders, Some(7));
    assert_eq!(v.download_url.as_deref(), Some("magnet:?xt=1"));
    assert!(v.season.is_none(), "a film has no season to parse");
}

#[test]
fn a_magnetless_release_falls_back_to_its_link() {
    let v = to_view(
        &release("Show.S02E03.1080p", None, Some("https://t/f.torrent")),
        "i",
        "T",
    );
    assert_eq!(v.download_url.as_deref(), Some("https://t/f.torrent"));
    assert_eq!(v.season, Some(2));
    assert_eq!(v.episode, Some(3));
    assert!(!v.full_season, "one episode, not the pack");
}

#[test]
fn a_release_with_neither_is_left_ungrabbable_rather_than_guessed_at() {
    let v = to_view(&release("Show.S01", None, None), "i", "T");
    assert!(v.download_url.is_none());
    assert_eq!(v.details_url.as_deref(), Some("https://t/1"));
}

#[test]
fn a_bare_query_stays_a_movie_search() {
    assert!(matches!(
        query_for(&body(None, None, None), "Heat"),
        Query::Movie { title, .. } if title == "Heat"
    ));
}

#[test]
fn a_season_alone_is_a_season_search() {
    assert!(matches!(
        query_for(&body(None, Some(3), None), "Breaking Bad"),
        Query::Season { season: 3, .. }
    ));
}

#[test]
fn a_season_and_episode_is_an_episode_search() {
    assert!(matches!(
        query_for(&body(None, Some(3), Some(7)), "Breaking Bad"),
        Query::Episode {
            season: 3,
            episode: 7,
            ..
        }
    ));
}

#[test]
fn an_episode_kind_without_a_number_sweeps_the_season() {
    assert!(matches!(
        query_for(&body(Some("episode"), Some(2), None), "Breaking Bad"),
        Query::Season { season: 2, .. }
    ));
}

async fn searched(fakes: &Fakes, query: &str) -> Result<ManualSearchView> {
    let host = host(fakes).await;
    let asked = ManualSearchBody {
        query: query.into(),
        ..body(None, None, None)
    };
    blocking(move || manual_search(&host, &asked)).await
}

#[tokio::test]
async fn a_typed_search_lists_what_the_indexers_offer_and_how_each_answered() {
    let fakes = Fakes::new().offering(&["Dune.2021.1080p.BluRay.x264-GRP"]);

    let found = searched(&fakes, " Dune ").await.unwrap();

    assert_eq!(found.releases.len(), 1);
    assert_eq!(found.releases[0].parsed_title, "Dune");
    assert_eq!(found.releases[0].indexer_name, "Tracker");
    assert_eq!(found.indexers.len(), 1);
}

#[tokio::test]
async fn a_search_for_nothing_asks_no_indexer() {
    let fakes = Fakes::new().offering(&["Dune.2021.1080p.BluRay.x264-GRP"]);

    let found = searched(&fakes, "  ").await.unwrap();

    assert!(found.releases.is_empty());
    assert!(found.indexers.is_empty());
}

#[tokio::test]
async fn a_search_with_no_indexer_enabled_says_to_add_one() {
    let mut fakes = Fakes::new();
    fakes.indexers.clear();

    let refused = searched(&fakes, "Dune").await.unwrap_err();

    assert_eq!(
        refused.to_string(),
        "no enabled indexer; add one under Admin > Indexeurs"
    );
}

#[test]
fn the_most_seeded_release_comes_first_then_the_biggest_and_none_twice() {
    let offered = |guid: &str, seeders: Option<u32>, size_bytes: Option<u64>| {
        let release = crate::points::indexer::Release {
            guid: guid.into(),
            seeders,
            size_bytes,
            ..release("Dune.2021", None, None)
        };
        to_view(&release, "idx1", "Tracker")
    };
    let found = vec![
        offered("unknown", None, None),
        offered("small", Some(5), Some(1)),
        offered("big", Some(5), Some(9)),
        offered("popular", Some(80), Some(1)),
        offered("big", Some(99), Some(9)),
    ];

    let shown = best_seeded(found);

    let guids: Vec<&str> = shown.iter().map(|r| r.guid.as_str()).collect();
    assert_eq!(guids, ["popular", "big", "small", "unknown"]);
}
