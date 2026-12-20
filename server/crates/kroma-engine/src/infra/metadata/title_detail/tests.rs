use kroma_db::testing::temp_pool;
use kroma_requests::testing::FakeTmdb;
use serde_json::json;

use super::*;

fn ask(kind: RequestKind, tmdb_id: u64) -> TitleAsk {
    TitleAsk {
        api_key: "key".to_owned(),
        language: "fr-FR".to_owned(),
        kind,
        tmdb_id,
    }
}

fn severance() -> serde_json::Value {
    json!({
        "name": "Severance",
        "seasons": [{ "season_number": 1, "episode_count": 9 }, { "season_number": 2, "episode_count": 10 }]
    })
}

#[test]
fn a_detail_read_once_answers_the_next_ask_without_tmdb() {
    let tmdb = FakeTmdb::start(|path| match path {
        "/tv/95396" => (200, severance()),
        _ => (404, json!({})),
    });
    let pool = temp_pool("title-detail-kept");
    title_detail(&pool, ask(RequestKind::Show, 95396)).unwrap();

    let again = title_detail(&pool, ask(RequestKind::Show, 95396))
        .unwrap()
        .unwrap();

    assert_eq!(again.title, "Severance");
    assert_eq!(again.seasons.len(), 2);
    assert_eq!(tmdb.requests().len(), 1);
}

#[test]
fn a_film_and_a_show_of_one_id_are_kept_apart() {
    let tmdb = FakeTmdb::start(|path| match path {
        "/tv/603" => (200, json!({ "name": "A show" })),
        "/movie/603" => (200, json!({ "title": "A film" })),
        _ => (404, json!({})),
    });
    let pool = temp_pool("title-detail-kinds");
    title_detail(&pool, ask(RequestKind::Show, 603)).unwrap();

    let film = title_detail(&pool, ask(RequestKind::Movie, 603))
        .unwrap()
        .unwrap();

    assert_eq!(film.title, "A film");
    assert_eq!(tmdb.requests().len(), 2);
}

#[test]
fn a_title_tmdb_does_not_have_is_kept_as_none() {
    let tmdb = FakeTmdb::start(|_| (200, json!({})));
    let pool = temp_pool("title-detail-none");
    title_detail(&pool, ask(RequestKind::Movie, 1)).unwrap();

    let again = title_detail(&pool, ask(RequestKind::Movie, 1)).unwrap();

    assert!(again.is_none());
    assert_eq!(tmdb.requests().len(), 1);
}

#[test]
fn a_detail_kept_by_another_reader_answers_without_tmdb() {
    let tmdb = FakeTmdb::start(|path| match path {
        "/tv/95396" => (200, severance()),
        _ => (404, json!({})),
    });
    let pool = temp_pool("title-detail-given");
    let read = discover::detail("key", "fr-FR", RequestKind::Show, 95396)
        .unwrap()
        .unwrap();
    keep_title_detail(&pool, &ask(RequestKind::Show, 95396), &read);

    let kept = title_detail(&pool, ask(RequestKind::Show, 95396))
        .unwrap()
        .unwrap();

    assert_eq!(kept.title, "Severance");
    assert_eq!(tmdb.requests().len(), 1);
}

#[test]
fn a_failed_read_is_an_error() {
    let _tmdb = FakeTmdb::start(|_| (500, json!({})));
    let pool = temp_pool("title-detail-failed");

    let failed = title_detail(&pool, ask(RequestKind::Movie, 2));

    assert!(failed.is_err());
}
