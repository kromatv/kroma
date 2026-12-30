use kroma_primitives::short_hash;
use serde_json::{json, Value};

use super::*;
use crate::db::art_chosen::{choose, Slot};
use crate::db::metadata_core::ITEM;
use crate::model::Metadata;
use crate::state::SharedState;
use crate::test_support::{seed_movie, seed_show_episode, test_state, FakeTmdb};

const FRENCH: Asker<'static> = Asker {
    api_key: "key",
    language: "fr-FR",
    locale: "fr",
};

fn image(file: &str, language: Option<&str>) -> Value {
    json!({ "file_path": format!("/{file}"), "iso_639_1": language, "width": 2000, "height": 3000 })
}

fn listing(kind: &'static str, images: Vec<Value>) -> FakeTmdb {
    FakeTmdb::start(move |_| (200, json!({ kind: images.clone() })))
}

fn recognized(tmdb_id: u64) -> Metadata {
    Metadata {
        tmdb_id,
        ..Metadata::blank()
    }
}

fn film(state: &SharedState, meta: &Metadata) {
    seed_movie(state, "m1");
    db::set_item_metadata(&state.db, "m1", meta).unwrap();
}

fn files(offers: &[Offer]) -> Vec<&str> {
    offers.iter().map(|offer| offer.file.as_str()).collect()
}

fn current(offers: &[Offer]) -> Vec<&str> {
    let shown = offers.iter().filter(|offer| offer.current);
    shown.map(|offer| offer.file.as_str()).collect()
}

#[test]
fn a_logo_in_the_readers_language_leads_then_english_then_one_with_no_words() {
    let state = test_state();
    film(&state, &recognized(9992));
    let _tmdb = listing(
        "logos",
        vec![
            image("ru.png", Some("ru")),
            image("none.png", None),
            image("en.png", Some("en")),
            image("fr1.png", Some("fr")),
            image("fr2.png", Some("fr")),
        ],
    );

    let offers = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();

    assert_eq!(
        files(&offers.logo),
        ["fr1.png", "fr2.png", "en.png", "none.png", "ru.png"]
    );
    assert_eq!(
        offers.logo[0],
        Offer {
            file: "fr1.png".into(),
            preview_url: "https://image.tmdb.org/t/p/w300/fr1.png".into(),
            language: Some("fr".into()),
            width: 2000,
            height: 3000,
            current: false,
        }
    );
    assert!(offers.poster.is_empty());
}

#[test]
fn a_backdrop_with_no_words_leads() {
    let state = test_state();
    film(&state, &recognized(9992));
    let _tmdb = listing(
        "backdrops",
        vec![image("fr.jpg", Some("fr")), image("none.jpg", None)],
    );

    let offers = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();

    assert_eq!(files(&offers.backdrop), ["none.jpg", "fr.jpg"]);
}

#[test]
fn the_picture_a_title_shows_is_marked_whether_fetched_or_chosen() {
    let state = test_state();
    let cached = short_hash("https://image.tmdb.org/t/p/w500/auto.jpg");
    let meta = Metadata {
        poster_url: Some(format!("/api/images/{cached}.webp")),
        ..recognized(9992)
    };
    film(&state, &meta);
    let _tmdb = listing(
        "posters",
        vec![image("auto.jpg", None), image("other.jpg", None)],
    );
    let slot = Slot {
        kind: ITEM,
        id: "m1",
        role: POSTER,
    };

    let automatic = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();
    choose(&state.db, slot, "/api/images/chosen-other-1f-w780.webp").unwrap();
    let chosen = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();

    assert_eq!(current(&automatic.poster), ["auto.jpg"]);
    assert_eq!(current(&chosen.poster), ["other.jpg"]);
}

#[test]
fn the_wide_still_an_episode_was_given_is_marked() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &recognized(2317)).unwrap();
    let cached = short_hash("https://image.tmdb.org/t/p/w1280/auto.jpg");
    let still = Metadata {
        backdrop_url: Some(format!("/api/images/{cached}.webp")),
        ..Metadata::blank()
    };
    db::set_item_metadata(&state.db, "e1", &still).unwrap();
    let _tmdb = listing("stills", vec![image("auto.jpg", None), image("other.jpg", None)]);

    let offered = offers(&state.db, (ITEM, "e1"), FRENCH).unwrap();

    assert_eq!(current(&offered.still), ["auto.jpg"]);
}

#[test]
fn a_season_and_an_episode_are_asked_for_under_their_show() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &recognized(2316)).unwrap();
    let tmdb = FakeTmdb::start(|path| match path {
        "/tv/2316/season/1/images" => (200, json!({ "posters": [image("s.jpg", None)] })),
        "/tv/2316/season/1/episode/1/images" => (200, json!({ "stills": [image("e.jpg", None)] })),
        "/tv/2316/images" => (200, json!({ "posters": [image("show.jpg", None)] })),
        _ => (404, json!({})),
    });

    let season = offers(&state.db, (SEASON, "sh1:1"), FRENCH).unwrap();
    let episode = offers(&state.db, (ITEM, "e1"), FRENCH).unwrap();
    let show = offers(&state.db, (SHOW, "sh1"), FRENCH).unwrap();

    assert_eq!(files(&season.poster), ["s.jpg"]);
    assert_eq!(files(&episode.still), ["e.jpg"]);
    assert_eq!(files(&show.poster), ["show.jpg"]);
    assert_eq!(tmdb.requests().len(), 3);
}

#[test]
fn nothing_is_offered_for_a_title_that_was_not_recognized() {
    let state = test_state();
    seed_movie(&state, "m1");
    seed_show_episode(&state, "sh1", "e1");
    let tmdb = listing("posters", vec![image("p.jpg", None)]);
    let titles = [
        (ITEM, "m1"),
        (ITEM, "e1"),
        (ITEM, "ghost"),
        (SHOW, "sh1"),
        (SEASON, "sh1:1"),
        (SEASON, "sh1"),
    ];

    for title in titles {
        let offers = offers(&state.db, title, FRENCH).unwrap();
        assert_eq!(offers, Offers::default(), "{title:?}");
    }

    assert_eq!(tmdb.requests(), Vec::<String>::new());
}

#[test]
fn an_id_of_zero_names_no_title_and_an_id_of_one_does() {
    let state = test_state();
    film(&state, &recognized(0));
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &recognized(0)).unwrap();
    let tmdb = listing("posters", vec![image("p.jpg", None)]);

    let unnamed = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();
    let show = offers(&state.db, (SHOW, "sh1"), FRENCH).unwrap();
    db::set_item_metadata(&state.db, "m1", &recognized(1)).unwrap();
    let named = offers(&state.db, (ITEM, "m1"), FRENCH).unwrap();

    assert_eq!(unnamed, Offers::default());
    assert_eq!(show, Offers::default());
    assert_eq!(files(&named.poster), ["p.jpg"]);
    assert_eq!(tmdb.requests(), ["/movie/1/images?api_key=key"]);
}

#[test]
fn tmdb_out_of_reach_is_an_error_rather_than_nothing() {
    let state = test_state();
    film(&state, &recognized(9992));
    let _tmdb = FakeTmdb::start(|_| (500, json!({})));

    let offers = offers(&state.db, (ITEM, "m1"), FRENCH);

    assert!(offers.is_err());
}

#[test]
fn only_a_plain_file_name_has_a_rendition_to_keep() {
    let poster = kept_rendition(POSTER, "p.jpg").map(|art| (art.size, art.file));
    let logo = kept_rendition(LOGO, "l.png").map(|art| (art.size, art.file));

    assert_eq!(poster, Some(("w780", "p.jpg")));
    assert_eq!(logo, Some(("original", "l.png")));
    assert!(kept_rendition(POSTER, "../p.jpg").is_none());
    assert!(kept_rendition(POSTER, "p.jpg?x=1").is_none());
}
