use std::collections::HashMap;

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{demo_item_id, demo_library_ids, rate_item, test_app};
use crate::db;

fn first_file_of(item: &str) -> String {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.id == item)
        .and_then(|i| i.files.into_iter().next())
        .map(|f| f.id)
        .unwrap()
}

#[tokio::test]
async fn the_card_view_lists_every_movie_without_its_files_or_tracks() {
    let t = test_app();

    let (status, cards) = t.owner().get("/api/movies?view=card").await;
    let (_, movies) = t.owner().get("/api/movies").await;

    assert_eq!(status, StatusCode::OK);
    let cards = cards.as_array().unwrap();
    assert_eq!(cards.len(), movies.as_array().unwrap().len());
    for card in cards {
        assert!(
            card["id"].is_string() && card["title"].is_string(),
            "{card}"
        );
        assert!(card["addedAt"].is_string(), "{card}");
        assert!(card["audioLanguages"].is_array(), "{card}");
        assert!(card["subtitleLanguages"].is_array(), "{card}");
        for gone in ["files", "subtitles", "audioTracks", "container"] {
            assert!(card.get(gone).is_none(), "{gone} in {card}");
        }
    }
}

#[tokio::test]
async fn a_subtitle_file_downloaded_for_a_film_or_lying_beside_it_counts_on_its_card() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    db::insert_downloaded_sub(
        &t.state.db,
        &db::DownloadedSub {
            id: "dl-ko".into(),
            item_id: film.clone(),
            language: Some("kor".into()),
            label: "Korean".into(),
            provider: "opensubtitles".into(),
            path: "/data/subs/dl-ko.vtt".into(),
        },
    )
    .unwrap();
    let beside = HashMap::from([(first_file_of(&film), vec!["pt".to_string()])]);
    db::set_external_subtitle_languages(&t.state.db, &beside).unwrap();

    let (_, cards) = t.owner().get("/api/movies?view=card").await;

    let card = cards
        .as_array()
        .unwrap()
        .iter()
        .find(|card| card["id"] == film.as_str())
        .unwrap();
    let subtitles = card["subtitleLanguages"].as_array().unwrap();
    assert!(subtitles.contains(&"kor".into()), "{card}");
    assert!(subtitles.contains(&"pt".into()), "{card}");
}

#[tokio::test]
async fn the_card_view_lists_every_show_without_its_credits() {
    let t = test_app();

    let (status, cards) = t.owner().get("/api/shows?view=card").await;
    let (_, shows) = t.owner().get("/api/shows").await;

    assert_eq!(status, StatusCode::OK);
    let ids = |list: &serde_json::Value| -> Vec<String> {
        list.as_array()
            .unwrap()
            .iter()
            .map(|s| s["id"].as_str().unwrap().to_string())
            .collect()
    };
    assert!(!ids(&cards).is_empty());
    assert_eq!(ids(&cards), ids(&shows));
    for card in cards.as_array().unwrap() {
        assert!(card["seasonCount"].is_number(), "{card}");
        assert!(card["audioLanguages"].is_array(), "{card}");
        assert!(card["subtitleLanguages"].is_array(), "{card}");
        assert!(card["episodeLanguages"].is_array(), "{card}");
        assert!(card["metadata"].get("cast").is_none(), "{card}");
        assert!(card["metadata"].get("crew").is_none(), "{card}");
    }
}

#[tokio::test]
async fn an_unknown_view_is_refused() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/movies?view=poster").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

fn ids(list: &serde_json::Value) -> Vec<&str> {
    list.as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["id"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn similar_titles_come_as_cards_when_asked() {
    let t = test_app();
    let (_, movies) = t.owner().get("/api/movies").await;
    let seed = movies[0]["id"].as_str().unwrap();

    let (status, cards) = t
        .owner()
        .get(&format!("/api/items/{seed}/similar?view=card"))
        .await;
    let (_, full) = t.owner().get(&format!("/api/items/{seed}/similar")).await;

    assert_eq!(status, StatusCode::OK);
    assert!(!ids(&cards).is_empty());
    assert_eq!(ids(&cards), ids(&full));
    for card in cards.as_array().unwrap() {
        for gone in ["files", "subtitles", "audioTracks", "container"] {
            assert!(card.get(gone).is_none(), "{gone} in {card}");
        }
    }
}

fn card_in<'a>(list: &'a Value, id: &str) -> &'a Value {
    list.as_array()
        .unwrap()
        .iter()
        .find(|card| card["id"] == id)
        .unwrap()
}

#[tokio::test]
async fn one_librarys_card_view_lists_its_films_as_the_whole_list_draws_them() {
    let t = test_app();
    let (films, shows) = demo_library_ids();
    let in_library = |id: &str| format!("/api/movies?view=card&library={id}");

    let (_, every) = t.owner().get("/api/movies?view=card").await;
    let (_, in_films) = t.owner().get(&in_library(&films)).await;
    let (_, in_shows) = t.owner().get(&in_library(&shows)).await;

    assert!(!ids(&every).is_empty());
    assert_eq!(in_films, every);
    assert_eq!(in_shows, json!([]));
}

#[tokio::test]
async fn one_librarys_card_view_lists_its_shows_as_the_whole_list_draws_them() {
    let t = test_app();
    let (films, shows) = demo_library_ids();
    let in_library = |id: &str| format!("/api/shows?view=card&library={id}");

    let (_, every) = t.owner().get("/api/shows?view=card").await;
    let (_, in_shows) = t.owner().get(&in_library(&shows)).await;
    let (_, in_films) = t.owner().get(&in_library(&films)).await;

    assert!(!ids(&every).is_empty());
    assert_eq!(in_shows, every);
    assert_eq!(in_films, json!([]));
}

#[tokio::test]
async fn a_reader_of_another_ratings_country_gets_its_badge_on_a_card() {
    let t = test_app();
    let reader = t.member("reader").1;
    let film = demo_item_id("The Matrix");
    rate_item(&t.state.db, &film, &[("FR", "12"), ("US", "R")]);
    let french = Some(json!({ "country": "fr" }));

    let (_, before) = t.signed_in(&reader).get("/api/movies?view=card").await;
    t.signed_in(&reader)
        .put("/api/auth/me/ratings", french)
        .await;
    let (_, after) = t.signed_in(&reader).get("/api/movies?view=card").await;

    let badge = |list| card_in(list, &film)["metadata"]["ageRating"].clone();
    assert_eq!(badge(&before)["country"], json!("US"));
    assert_eq!(
        badge(&after),
        json!({ "label": "12", "country": "FR", "borrowed": false })
    );
}
