use serde_json::{Value, json};

use super::*;
use crate::testing::{FakeTmdb, reader};

fn answering(body: Value) -> FakeTmdb {
    FakeTmdb::start(move |_| (200, body.clone()))
}

fn mixed() -> Value {
    json!({ "page": 2, "total_pages": 9, "results": [
        { "id": 1, "media_type": "movie", "title": "Dune" },
        { "id": 2, "media_type": "tv", "name": "Dune: Prophecy" },
        { "id": 3, "media_type": "person", "name": "Denis" },
        { "id": 4, "title": "Untyped" },
        { "id": 5, "media_type": "movie" }
    ]})
}

fn named(page: &DiscoverPage) -> Vec<(RequestKind, &str)> {
    page.hits
        .iter()
        .map(|hit| (hit.kind, hit.title.as_str()))
        .collect()
}

const DUNE: (RequestKind, &str) = (RequestKind::Movie, "Dune");
const PROPHECY: (RequestKind, &str) = (RequestKind::Show, "Dune: Prophecy");

#[test]
fn a_search_of_everything_keeps_the_films_and_the_shows() {
    let tmdb = answering(mixed());

    let page = reader("fr-FR")
        .search(DiscoverScope::All, "dune", 2)
        .unwrap();

    assert_eq!(named(&page), [DUNE, PROPHECY]);
    assert_eq!((page.page, page.total_pages), (2, 9));
    let asked = &tmdb.requests()[0];
    assert!(asked.starts_with("/search/multi?"), "{asked}");
    for part in [
        "query=dune",
        "page=2",
        "language=fr-FR",
        "include_adult=false",
    ] {
        assert!(asked.contains(part), "{part} in {asked}");
    }
}

#[test]
fn a_scoped_search_gives_an_untyped_row_the_kind_it_asked_for() {
    let _tmdb = answering(mixed());
    let untyped = |scope| {
        let page = reader("en-US").search(scope, "dune", 1).unwrap();
        named(&page)
            .pop()
            .map(|(kind, title)| (kind, title.to_string()))
    };

    assert_eq!(
        untyped(DiscoverScope::Movies),
        Some((RequestKind::Movie, "Untyped".into()))
    );
    assert_eq!(
        untyped(DiscoverScope::Shows),
        Some((RequestKind::Show, "Untyped".into()))
    );
}

#[test]
fn each_scope_asks_its_own_address() {
    let tmdb = answering(json!({}));

    for scope in [DiscoverScope::Movies, DiscoverScope::Shows] {
        reader("en-US").search(scope, "dune", 1).unwrap();
    }
    for scope in [
        DiscoverScope::Movies,
        DiscoverScope::Shows,
        DiscoverScope::All,
    ] {
        reader("en-US").trending(scope, 1).unwrap();
    }

    let requests = tmdb.requests();
    let paths: Vec<&str> = requests
        .iter()
        .filter_map(|asked| asked.split('?').next())
        .collect();
    assert_eq!(
        paths,
        [
            "/search/movie",
            "/search/tv",
            "/trending/movie/week",
            "/trending/tv/week",
            "/trending/all/week"
        ]
    );
}

#[test]
fn pages_are_counted_from_one() {
    let tmdb = answering(json!({ "page": 0, "total_pages": 0 }));

    let found = reader("en-US")
        .search(DiscoverScope::All, "dune", 0)
        .unwrap();
    let trends = reader("en-US").trending(DiscoverScope::All, 0).unwrap();

    assert_eq!((found.page, found.total_pages), (1, 1));
    assert_eq!((trends.page, trends.total_pages), (1, 1));
    for asked in tmdb.requests() {
        assert!(asked.contains("page=1"), "{asked}");
    }
}

#[test]
fn a_failed_answer_is_an_error() {
    let _tmdb = FakeTmdb::start(|_| (500, json!({})));

    assert!(
        reader("en-US")
            .search(DiscoverScope::All, "dune", 1)
            .is_err()
    );
    assert!(reader("en-US").trending(DiscoverScope::All, 1).is_err());
}

#[test]
fn a_hit_is_read_with_its_pictures_and_what_tmdb_leaves_empty_is_left_out() {
    let hit = |body: Value| hit_from(RequestKind::Show, serde_json::from_value(body).unwrap());

    let full = hit(json!({ "id": 2, "name": "Dark", "original_name": "Dunkel", "overview": "Time.",
        "poster_path": "/p.jpg", "backdrop_path": "/b.jpg", "first_air_date": "2017-12-01", "vote_average": 0.4 }))
    .unwrap();
    let bare =
        hit(json!({ "id": 2, "name": "Dark", "overview": "", "vote_average": 0.0 })).unwrap();

    assert_eq!(
        (full.title.as_str(), full.original_title.as_str()),
        ("Dark", "Dunkel")
    );
    assert_eq!((full.year, full.rating), (Some(2017), Some(0.4)));
    assert_eq!(full.overview.as_deref(), Some("Time."));
    assert_eq!(full.poster_url, Some(format!("{IMG}/w342/p.jpg")));
    assert_eq!(full.backdrop_url, Some(format!("{IMG}/w780/b.jpg")));
    assert_eq!((bare.original_title.as_str(), bare.year), ("", None));
    assert_eq!((bare.overview, bare.rating), (None, None));
    assert!(hit(json!({ "id": 3 })).is_none());
}
