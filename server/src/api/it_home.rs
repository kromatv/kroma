use axum::http::{StatusCode, header};
use serde_json::{Value, json};

use crate::api::test_support::{demo_library_ids, grant_libraries, test_app};

mod arranged;
mod rows;

fn entries(home: &Value) -> Vec<&Value> {
    home.as_array()
        .expect("sections")
        .iter()
        .flat_map(|s| s["items"].as_array().expect("items"))
        .collect()
}

fn entry_ids(home: &Value) -> Vec<String> {
    entries(home)
        .into_iter()
        .map(|e| {
            e["item"]["id"]
                .as_str()
                .or_else(|| e["show"]["id"].as_str())
                .expect("entry id")
                .to_string()
        })
        .collect()
}

pub(super) fn recommended_ids(home: &Value) -> Vec<String> {
    let recommending: Vec<Value> = home
        .as_array()
        .expect("sections")
        .iter()
        .filter(|s| {
            !matches!(
                s["id"].as_str(),
                Some("recent" | "recent-shows" | "trending")
            )
        })
        .cloned()
        .collect();
    entry_ids(&Value::Array(recommending))
}

fn first_movie(home: &Value) -> String {
    entries(home)
        .into_iter()
        .find_map(|e| e["item"]["id"].as_str())
        .expect("a movie on the home")
        .to_string()
}

#[tokio::test]
async fn the_card_home_lists_the_same_titles_without_files_or_credits() {
    let t = test_app();
    let (_, full) = t.owner().get("/api/home").await;

    let (status, cards) = t.owner().get("/api/home?view=card").await;

    assert_eq!(status, StatusCode::OK);
    assert!(!entry_ids(&cards).is_empty());
    assert_eq!(entry_ids(&cards), entry_ids(&full));
    for entry in entries(&cards) {
        let title = entry.get("item").unwrap_or(&entry["show"]);
        for gone in ["files", "subtitles", "audioTracks", "relPath"] {
            assert!(title.get(gone).is_none(), "{gone} in {entry}");
        }
        assert!(title["metadata"].get("cast").is_none(), "{entry}");
    }
}

#[tokio::test]
async fn an_unknown_home_view_is_refused() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/home?view=poster").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_revisit_holding_the_tag_is_answered_without_a_body() {
    let t = test_app();
    let (_, first, _) = t.owner().get_with("/api/shows", &[]).await;
    let tag = first[header::ETAG].to_str().unwrap().to_string();

    let (status, headers, body) = t
        .owner()
        .get_with(
            "/api/shows",
            &[("if-none-match", &tag), ("accept-encoding", "br")],
        )
        .await;

    assert_eq!(status, StatusCode::NOT_MODIFIED);
    assert_eq!(body, Value::Null);
    assert_eq!(headers[header::ETAG], tag.as_str());
    assert!(headers.get(header::CONTENT_ENCODING).is_none());
    assert_eq!(first[header::CACHE_CONTROL], "private, no-cache");
}

#[tokio::test]
async fn a_film_started_since_the_tag_was_taken_gets_the_new_home() {
    let t = test_app();
    let (_, headers, home) = t.owner().get_with("/api/home", &[]).await;
    let tag = headers[header::ETAG].to_str().unwrap().to_string();
    let film = first_movie(&home);
    let progress = json!({ "positionMs": 60_000, "durationMs": 600_000 });
    t.owner()
        .put(&format!("/api/progress/{film}"), progress)
        .await;
    t.state.progress.flush().unwrap();

    let (status, _, again) = t
        .owner()
        .get_with("/api/home", &[("if-none-match", &tag)])
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(!recommended_ids(&again).contains(&film));
}

#[tokio::test]
async fn a_grant_narrowed_since_the_last_visit_hides_the_rows_at_once() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("v");
    let (movies_lib, shows_lib) = demo_library_ids();
    let (_, before) = t.signed_in(&viewer).get("/api/home").await;
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);

    let (_, after) = t.signed_in(&viewer).get("/api/home").await;

    assert!(
        entries(&before)
            .iter()
            .any(|e| e["item"]["library"] == json!(movies_lib))
    );
    assert!(
        entries(&after)
            .iter()
            .all(|e| e["item"]["library"] != json!(movies_lib))
    );
}

#[tokio::test]
async fn another_accounts_tag_is_not_honoured_for_rows_it_may_not_see() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("v");
    let (_movies_lib, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);
    let (_, owners, _) = t.owner().get_with("/api/home", &[]).await;
    let tag = owners[header::ETAG].to_str().unwrap().to_string();

    let (status, headers, _) = t
        .signed_in(&viewer)
        .get_with("/api/home", &[("if-none-match", &tag)])
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_ne!(headers[header::ETAG], tag.as_str());
}

fn layouts(home: &Value) -> Vec<&str> {
    home.as_array()
        .unwrap()
        .iter()
        .map(|section| section["layout"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn home_serves_rails_only_to_a_client_that_names_no_layout() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/home").await;

    assert_eq!(status, StatusCode::OK);
    assert!(!layouts(&body).is_empty());
    assert!(
        layouts(&body).iter().all(|layout| *layout == "rail"),
        "{:?}",
        layouts(&body)
    );
}

fn as_rails(home: &Value) -> Value {
    let mut sections = home.as_array().unwrap().clone();
    sections.retain(|section| !matches!(section["layout"].as_str(), Some("hero" | "spotlight")));
    for section in &mut sections {
        let section = section.as_object_mut().unwrap();
        section.insert("layout".into(), json!("rail"));
        section.remove("lead");
        section.remove("arrivals");
    }
    Value::Array(sections)
}

#[tokio::test]
async fn a_client_that_names_no_layout_gets_the_same_titles_and_words_as_one_that_draws_them_all() {
    let t = test_app();
    let every = "hero,spotlight,collection,ranked,wide,episodes,stage,because,person,mosaic,dense,lines,ends,shelf";

    let (_, shaped) = t.owner().get(&format!("/api/home?layouts={every}")).await;
    let (_, plain) = t.owner().get("/api/home").await;

    assert!(layouts(&shaped).iter().any(|layout| *layout != "rail"), "{:?}", layouts(&shaped));
    assert_eq!(plain, as_rails(&shaped));
}

#[tokio::test]
async fn home_opens_on_a_hero_for_a_client_that_draws_one() {
    let t = test_app();

    let (status, body) = t
        .owner()
        .get("/api/home?view=card&layouts=hero,spotlight,ranked,wide")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(layouts(&body)[0], "hero");
    let hero = &body[0];
    assert!(!hero["items"].as_array().unwrap().is_empty());
    assert_eq!(
        hero["items"][0]["item"].get("files"),
        None,
        "a card carries no files"
    );
}

async fn noted_for_you(t: &crate::api::test_support::TestApp) -> Vec<String> {
    for _ in 0..200 {
        let noted = crate::db::for_you_shown_since(&t.state.db, 0).expect("the noted titles");
        if !noted.is_empty() {
            return noted.into_iter().map(|shown| shown.title_id).collect();
        }
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
    }
    Vec::new()
}

#[tokio::test]
async fn the_head_of_the_for_you_row_a_viewer_is_served_is_noted() {
    let t = test_app();

    let (status, home) = t.owner().get("/api/home").await;

    assert_eq!(status, StatusCode::OK);
    let for_you: Vec<Value> = home
        .as_array()
        .expect("sections")
        .iter()
        .filter(|s| s["id"] == "for-you")
        .cloned()
        .collect();
    let mut head: Vec<String> = entry_ids(&Value::Array(for_you))
        .into_iter()
        .take(8)
        .collect();
    let mut noted = noted_for_you(&t).await;
    head.sort();
    noted.sort();
    assert!(!head.is_empty());
    assert_eq!(noted, head);
}

#[tokio::test]
async fn the_rows_of_every_page_a_viewer_is_served_are_noted() {
    let t = test_app();
    let noted = || {
        let shown = crate::db::rows_shown(&t.state.db).expect("the noted rows");
        let pages: std::collections::BTreeSet<String> =
            shown.into_iter().map(|row| row.on.page).collect();
        pages.into_iter().collect::<Vec<_>>()
    };

    for path in ["/api/home", "/api/home/bands?browse=movies"] {
        t.owner().get(path).await;
    }

    for _ in 0..200 {
        if noted().len() == 2 {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
    }
    assert_eq!(noted(), ["home", "movies"]);
}

#[tokio::test]
async fn the_films_sections_hold_films_and_the_series_sections_hold_series() {
    let t = test_app();

    let (status, films) = t
        .owner()
        .get("/api/home/bands?browse=movies&sort=release&view=card")
        .await;
    let (_, series) = t.owner().get("/api/home/bands?browse=shows").await;

    assert_eq!(status, StatusCode::OK);
    let entries = |bands: &Value, kind: &str| {
        let bands = bands.as_array().expect("a list of sections").clone();
        let items: Vec<Value> = bands
            .iter()
            .flat_map(|band| band["items"].as_array().cloned().unwrap_or_default())
            .collect();
        !items.is_empty() && items.iter().all(|entry| entry.get(kind).is_some())
    };
    assert!(entries(&films, "item"), "{films}");
    assert!(entries(&series, "show"), "{series}");
}

#[tokio::test]
async fn sections_for_a_page_that_is_not_films_or_series_are_refused() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/home/bands?browse=music").await;
    let (sorted, _) = t
        .owner()
        .get("/api/home/bands?browse=movies&sort=size")
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(sorted, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_day_far_from_the_servers_is_not_believed() {
    let t = test_app();

    let (_, today) = t.owner().get("/api/home/bands?browse=movies").await;
    let (status, far) = t.owner().get("/api/home/bands?browse=movies&day=3").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(far, today);
}

#[tokio::test]
async fn a_home_and_its_sections_keep_the_clock_the_caller_tells() {
    const NOON: i64 = 20_000 * 86_400 + 12 * 3_600;
    let t = test_app();
    let owner = t.user_id.clone();
    let hour = || t.state.home.clocks.at(&owner, NOON).hour();
    let before = hour();

    t.owner().get("/api/home?utcOffset=780").await;
    let home = hour();
    t.owner().get("/api/home?view=card").await;
    let untold = hour();
    t.owner()
        .get("/api/home/bands?browse=movies&utcOffset=-300")
        .await;

    assert_eq!((before, home, untold, hour()), (12, 1, 1, 7));
}
