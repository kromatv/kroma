use super::*;
use crate::test_support::{seed_library, seed_movie, seed_play, test_state};

#[test]
fn what_the_world_watches_counts_for_half_and_what_trends_here_for_seven_tenths() {
    let state = test_state();
    seed_library(&state, "lib-movies", "movies");
    for (id, tmdb) in [("a", 1), ("b", 2), ("c", 3), ("d", 4)] {
        seed_movie(&state, id);
        state.sql(&format!(
            "UPDATE items SET metadata = json('{{\"tmdbId\":{tmdb},\"tmdbUrl\":\"x\"}}') WHERE id = '{id}'"
        ));
    }
    let user = db::create_user(&state.db, "ann@t.dev", "ann", "h", &[])
        .unwrap()
        .id;
    let now = kroma_primitives::now_secs();
    for id in ["a", "a", "b"] {
        seed_play(&state, &user, id, now);
    }
    state.home.world.hold(vec![
        (false, 3),
        (false, 99),
        (false, 2),
        (false, 4),
        (false, 1),
    ]);
    let catalog = CatalogMemo::default().get(&state, &state.db);

    let social = Viewer::read(&state, &state.db, &catalog, &user, now).social;

    let of = |id: &str| (social[id] * 1000.0).round();
    assert_eq!(
        (of("a"), of("b"), of("c"), of("d")),
        (700.0, 375.0, 500.0, 250.0)
    );
}

#[test]
fn a_catalogue_that_cannot_be_read_holds_no_title() {
    let state = test_state();
    seed_library(&state, "lib-movies", "movies");
    seed_movie(&state, "a");
    state.sql("ALTER TABLE items RENAME TO gone");

    let catalog = CatalogMemo::default().get(&state, &state.db);

    assert!(catalog.titles.is_empty());
}

#[test]
fn a_catalogue_is_read_once_until_it_changes() {
    let (state, memo) = (test_state(), CatalogMemo::default());
    let first = memo.get(&state, &state.db);

    let again = memo.get(&state, &state.db);
    seed_library(&state, "lib-movies", "movies");
    seed_movie(&state, "a");
    let changed = memo.get(&state, &state.db);

    assert!(Arc::ptr_eq(&first, &again));
    assert_eq!((again.titles.len(), changed.titles.len()), (0, 1));
}

#[test]
fn the_catalogue_of_a_title_page_weighs_themes_and_follows_the_home_s() {
    let (state, memo) = (test_state(), CatalogMemo::default());
    seed_library(&state, "lib-movies", "movies");
    seed_movie(&state, "a");
    state.sql(r#"UPDATE items SET metadata = json('{"tmdbId":1,"tmdbUrl":"x","taste":{"keywords":["heist"]}}') WHERE id = 'a'"#);
    let heist = Feature::Keyword("heist".into());

    let (home, beside) = (memo.get(&state, &state.db), memo.beside(&state, &state.db));
    let again = memo.beside(&state, &state.db);
    seed_movie(&state, "b");
    let changed = memo.beside(&state, &state.db);

    assert_eq!(home.get("a").unwrap().weight_of(&heist), 0.0);
    assert!(beside.get("a").unwrap().weight_of(&heist) > 0.0);
    assert!(Arc::ptr_eq(&beside, &again));
    assert_eq!(changed.titles.len(), 2);
}
