use super::*;

#[test]
fn a_film_and_a_show_enriched_before_their_origin_was_kept_gain_its_countries_and_language() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "samourai");
    seed_show_episode(&state, "dark", "ep");
    db::set_item_metadata(&state.db, "samourai", &legacy(5511, "12")).unwrap();
    db::set_show_metadata(&state.db, "dark", &legacy(70523, "16")).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/movie/5511" => (
            200,
            json!({
                "id": 5511,
                "original_language": "fr",
                "production_countries": [{ "iso_3166_1": "FR" }, { "iso_3166_1": "IT" }],
            }),
        ),
        "/tv/70523" => (
            200,
            json!({ "id": 70523, "original_language": "de", "origin_country": ["DE"] }),
        ),
        _ => (404, json!({})),
    });

    process(&context(&state), "samourai").unwrap();
    process(&context(&state), "dark").unwrap();

    let film = db::get_item(&state.db, "samourai")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    let show = db::show_metadata(&state.db, "dark").unwrap().unwrap();
    assert_eq!(film.countries, ["FR", "IT"]);
    assert_eq!(film.original_language.as_deref(), Some("fr"));
    assert_eq!(show.countries, ["DE"]);
    assert_eq!(show.original_language.as_deref(), Some("de"));
}

#[test]
fn a_title_that_already_names_its_language_keeps_its_origin() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "samourai");
    let mut named = legacy(5511, "12");
    named.countries = vec!["FR".into()];
    named.original_language = Some("fr".into());
    db::set_item_metadata(&state.db, "samourai", &named).unwrap();
    let _tmdb = FakeTmdb::start(|_| {
        (
            200,
            json!({ "id": 5511, "original_language": "it", "origin_country": ["IT"] }),
        )
    });

    process(&context(&state), "samourai").unwrap();

    let stored = db::get_item(&state.db, "samourai")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert_eq!(stored.countries, ["FR"]);
    assert_eq!(stored.original_language.as_deref(), Some("fr"));
}
