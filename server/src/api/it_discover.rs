use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::{json, Value};

use crate::api::test_support::{test_app_with_tmdb, TestApp};

fn film(n: u64) -> Value {
    json!({ "id": 9_000 + n, "title": format!("Film {n}"), "poster_path": format!("/{n}.jpg") })
}

fn seventy_films() -> Value {
    let results: Vec<Value> = (1..=70).map(film).collect();
    json!({ "page": 1, "total_pages": 1, "results": results })
}

fn titles(body: &Value) -> usize {
    body["results"].as_array().map_or(0, Vec::len)
}

fn trending_reads(tmdb: &FakeTmdb) -> usize {
    tmdb.requests()
        .iter()
        .filter(|target| target.starts_with("/trending/movie/week"))
        .count()
}

#[tokio::test]
async fn a_trending_page_holds_sixty_titles_and_counts_the_pages_of_its_list() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, seventy_films()));

    let (status, body) = t.owner().get("/api/discover/trending?type=movie").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(titles(&body), 60);
    assert_eq!(body["totalPages"], 2);
}

#[tokio::test]
async fn the_next_trending_page_comes_from_the_same_read() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (200, seventy_films()));
    t.owner().get("/api/discover/trending?type=movie").await;

    let (_, body) = t
        .owner()
        .get("/api/discover/trending?type=movie&page=2")
        .await;

    assert_eq!((titles(&body), body["page"].clone()), (10, json!(2)));
    assert_eq!(trending_reads(&tmdb), 1);
}

#[tokio::test]
async fn a_trending_list_opens_on_its_first_page() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (200, seventy_films()));

    let (_, one_kind) = t.owner().get("/api/discover/trending?type=movie").await;
    t.owner().get("/api/discover/trending").await;
    t.owner().get("/api/discover/search?q=film").await;

    assert_eq!(one_kind["page"], 1);
    let asked = tmdb.requests();
    for list in ["/trending/all/week", "/search/multi"] {
        let first_page = |target: &&String| target.starts_with(list) && target.contains("page=1");
        assert!(
            asked.iter().any(|target| first_page(&target)),
            "{list}: {asked:?}"
        );
    }
}

#[tokio::test]
async fn films_and_shows_together_are_asked_once_for_their_first_page_and_each_time_past_it() {
    let t = test_app_with_tmdb();
    let film = json!({ "id": 603, "media_type": "movie", "title": "The Matrix" });
    let page = json!({ "page": 1, "total_pages": 3, "results": [film] });
    let tmdb = FakeTmdb::start_shared(move |_| (200, page.clone()));

    for path in ["", "", "?page=2", "?page=2"] {
        let (status, body) = t
            .owner()
            .get(&format!("/api/discover/trending{path}"))
            .await;
        assert_eq!((status, titles(&body)), (StatusCode::OK, 1));
    }

    let asked = tmdb.requests();
    let together = asked
        .iter()
        .filter(|target| target.starts_with("/trending/all/week"));
    assert_eq!(together.count(), 3);
}

#[tokio::test]
async fn a_search_for_nothing_is_one_empty_page_the_provider_is_not_asked_for() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (200, seventy_films()));

    let (status, body) = t.owner().get("/api/discover/search?q=%20").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "results": [], "page": 1, "totalPages": 1 }));
    assert_eq!(tmdb.requests().len(), 0);
}

fn sender() -> Value {
    json!({
        "id": 1_464_544,
        "title": "L'Expéditeur",
        "original_title": "Sender",
        "overview": "",
        "tagline": "",
        "release_date": "2027-04-23",
        "production_companies": [{ "name": "Comet Pictures" }, { "name": "TPC" }],
        "release_dates": { "results": [{ "iso_3166_1": "US", "release_dates": [
            { "type": 3, "certification": "R", "release_date": "2027-04-23T00:00:00.000Z" }
        ]}]},
        "translations": { "translations": [{ "iso_639_1": "en", "iso_3166_1": "US", "data": {
            "overview": "A woman tumbles down a paranoid rabbit hole.", "tagline": ""
        }}]}
    })
}

fn severance() -> Value {
    json!({
        "id": 95_396,
        "name": "Severance",
        "original_name": "Severance",
        "overview": "Mark leads a team of office workers.",
        "networks": [{ "name": "Apple TV+" }],
        "production_companies": [{ "name": "Red Hour" }],
        "content_ratings": { "results": [{ "iso_3166_1": "US", "rating": "TV-MA" }] },
        "seasons": [
            { "season_number": 0, "episode_count": 3 },
            { "season_number": 1, "episode_count": 9, "name": "Season 1" }
        ],
        "next_episode_to_air": { "air_date": "2027-01-17", "season_number": 3, "episode_number": 1 }
    })
}

async fn read_in_french(t: &TestApp, uri: &str) -> (StatusCode, Value) {
    let french = [("accept-language", "fr")];
    let (status, _, body) = t.owner().get_with(uri, &french).await;
    (status, body)
}

#[tokio::test]
async fn a_film_never_described_in_the_asked_language_reads_its_english_overview() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, sender()));

    let (status, body) = read_in_french(&t, "/api/discover/movie/1464544").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["overview"],
        "A woman tumbles down a paranoid rabbit hole."
    );
    assert_eq!(body["tagline"], Value::Null);
}

#[tokio::test]
async fn a_film_detail_names_its_studios_age_rating_and_original_title() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, sender()));

    let (_, body) = read_in_french(&t, "/api/discover/movie/1464544").await;

    assert_eq!(body["studios"], json!(["Comet Pictures", "TPC"]));
    assert_eq!(body["ageRating"]["label"], "R");
    assert_eq!(body["originalTitle"], "Sender");
}

#[tokio::test]
async fn a_show_detail_names_its_network_and_its_rating() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, severance()));

    let (_, body) = read_in_french(&t, "/api/discover/tv/95396").await;

    assert_eq!(body["studios"], json!(["Apple TV+"]));
    assert_eq!(body["ageRating"]["label"], "TV-MA");
    assert_eq!(body["originalTitle"], Value::Null);
    assert_eq!(body["seasons"].as_array().map(Vec::len), Some(1));
    assert_eq!(body["nextAirDate"], "2027-01-17");
}

#[tokio::test]
async fn a_detail_asked_again_is_answered_the_same_without_asking_tmdb() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (200, sender()));
    let (_, first) = read_in_french(&t, "/api/discover/movie/1464544").await;

    let (status, again) = read_in_french(&t, "/api/discover/movie/1464544").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(again, first);
    assert_eq!(tmdb.requests().len(), 1);
}

#[tokio::test]
async fn a_search_reads_the_kind_it_was_asked_for() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (200, seventy_films()));

    let (status, found) = t.owner().get("/api/discover/search?q=dune&type=tv").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(found["results"][0]["kind"], "show");
    assert!(
        tmdb.requests()[0].starts_with("/search/tv"),
        "{:?}",
        tmdb.requests()
    );
}

#[tokio::test]
async fn a_provider_that_fails_is_an_error_and_not_an_empty_page() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (401, json!({})));

    let (searched, _) = t.owner().get("/api/discover/search?q=dune").await;
    let (trending, _) = t.owner().get("/api/discover/trending").await;
    let (further, _) = t.owner().get("/api/discover/trending?page=2").await;

    assert_eq!(
        [searched, trending, further],
        [StatusCode::INTERNAL_SERVER_ERROR; 3]
    );
}

#[tokio::test]
async fn a_title_the_provider_says_nothing_of_is_not_found() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, json!({})));

    let (unknown, body) = t.owner().get("/api/discover/movie/1").await;
    let (no_kind, _) = t.owner().get("/api/discover/person/1").await;

    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "error.itemNotFound");
    assert_eq!(no_kind, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_season_lists_its_episodes_and_one_the_provider_cannot_answer_none() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|target| match target.contains("/season/1") {
        true => (
            200,
            json!({ "episodes": [{ "episode_number": 1, "name": "Good News" }] }),
        ),
        false => (404, json!({})),
    });

    let (known, first) = t.owner().get("/api/discover/tv/95396/season/1").await;
    let (unknown, second) = t.owner().get("/api/discover/tv/95396/season/2").await;

    assert_eq!((known, unknown), (StatusCode::OK, StatusCode::OK));
    assert_eq!(first["episodes"][0]["name"], "Good News");
    assert_eq!(second["episodes"], json!([]));
}
