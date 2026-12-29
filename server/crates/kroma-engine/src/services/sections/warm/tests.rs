use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use serde_json::json;

use super::*;
use crate::point::Point;
use crate::services::home_rows::{HomeRows, POINT};
use crate::services::reco::genre::{COMEDY, CRIME};
use crate::services::sections::fixtures::{
    a_day_from_utc, film, row, seed, seed_many, viewer, Film,
};
use crate::test_support::{test_state, test_state_with_embedder, test_state_with_service};

fn counted(calls: &Arc<AtomicUsize>) -> SharedState {
    let calls = Arc::clone(calls);
    let state = test_state_with_embedder(Point::stub("embedder", move |method, _| {
        calls.fetch_add(1, Ordering::SeqCst);
        match method {
            "meta" => Some(json!({ "dim": 2, "relevance_floor": 0.1 })),
            _ => Some(json!([0.6, 0.8])),
        }
    }));
    seed_many(&state, "m", 14, &[COMEDY]);
    state
}

#[test]
fn the_viewer_seen_last_finds_their_home_already_built() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "last");
    db::touch_last_seen(&state.db, &user).unwrap();

    warm(&state);
    let asked_while_warming = calls.load(Ordering::SeqCst);
    let home = super::super::home(&state, &state.db, i18n::DEFAULT_LOCALE, &user);

    assert!(asked_while_warming > 0);
    assert!(!home.is_empty());
    assert_eq!(calls.load(Ordering::SeqCst), asked_while_warming);
}

fn seen_days_ago(state: &SharedState, user: &str, days: i64) {
    let at = kroma_primitives::iso8601_of_secs(kroma_primitives::now_secs() - days * 86_400);
    state
        .db
        .execute(
            &format!("UPDATE users SET last_seen = '{at}' WHERE id = '{user}'"),
            [],
        )
        .unwrap();
}

#[test]
fn every_viewer_seen_lately_finds_their_home_already_built() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let ann = viewer(&state, "ann");
    let bob = viewer(&state, "bob");
    db::touch_last_seen(&state.db, &ann).unwrap();
    seen_days_ago(&state, &bob, 1);

    warm(&state);

    assert!(state.home.holds_home(&ann, i18n::DEFAULT_LOCALE));
    assert!(state.home.holds_home(&bob, i18n::DEFAULT_LOCALE));
}

#[test]
fn every_viewer_seen_lately_finds_their_films_and_series_sections_already_built() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let ann = viewer(&state, "ann");
    db::touch_last_seen(&state.db, &ann).unwrap();
    a_day_from_utc(&state, &ann);

    warm(&state);

    let today = state.home.clocks.day(&ann, now_secs());
    assert_ne!(today, now_secs().div_euclid(86_400));
    for browse in [Browse::Movies, Browse::Shows] {
        let day = state.home.bands_day(&ann, i18n::DEFAULT_LOCALE, browse);
        assert_eq!(day, Some(today));
    }
}

#[test]
fn every_viewer_seen_lately_finds_the_films_offered_to_them_already_ranked() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let ann = viewer(&state, "ann");
    db::touch_last_seen(&state.db, &ann).unwrap();

    warm(&state);
    let ranked = state.home.films_held(&ann).unwrap();
    let visit = super::super::for_you(&state, &state.db, &ann).unwrap();

    assert!(!visit.is_empty());
    assert!(Arc::ptr_eq(&ranked, &visit));
}

#[test]
fn a_viewer_away_for_days_is_left_to_their_first_visit() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let ann = viewer(&state, "ann");
    let away = viewer(&state, "away");
    db::touch_last_seen(&state.db, &ann).unwrap();
    seen_days_ago(&state, &away, 5);

    warm(&state);

    assert!(state.home.holds_home(&ann, i18n::DEFAULT_LOCALE));
    assert!(!state.home.holds_home(&away, i18n::DEFAULT_LOCALE));
}

#[test]
fn a_home_is_warmed_in_the_locale_the_viewers_device_asks_in() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "ann");
    db::touch_last_seen(&state.db, &user).unwrap();
    let hints = db::DeviceHints {
        language: Some("fr-ch".to_string()),
        ..db::DeviceHints::default()
    };
    db::create_access_token(&state.db, "t-ann", &user, i64::MAX, false, &hints).unwrap();

    warm(&state);

    let asked = i18n::detect_locale(None, Some("fr-CH,fr;q=0.9,en;q=0.8"));
    assert_ne!(asked, i18n::DEFAULT_LOCALE);
    assert!(state.home.holds_home(&user, asked));
    assert!(!state.home.holds_home(&user, i18n::DEFAULT_LOCALE));
}

#[tokio::test]
async fn warming_up_builds_the_home_off_the_caller() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "last");
    db::touch_last_seen(&state.db, &user).unwrap();

    warm_up(state.clone()).await.unwrap();

    assert!(calls.load(Ordering::SeqCst) > 0);
}

#[tokio::test]
async fn the_homes_are_built_again_once_the_modules_are_up_only_for_another_embedder() {
    let calls = Arc::new(AtomicUsize::new(0));
    let (told, new) = (counted(&calls), counted(&calls));
    let (ann, bob) = (viewer(&told, "ann"), viewer(&new, "bob"));
    db::touch_last_seen(&told.db, &ann).unwrap();
    db::touch_last_seen(&new.db, &bob).unwrap();
    told.home.phrases.meta(&told);

    warm_up_again(told.clone()).await.unwrap();
    warm_up_again(new.clone()).await.unwrap();

    assert!(!told.home.holds_home(&ann, i18n::DEFAULT_LOCALE));
    assert!(new.home.holds_home(&bob, i18n::DEFAULT_LOCALE));
}

#[tokio::test]
async fn the_homes_are_built_again_once_the_modules_are_up_where_one_adds_rows_to_them() {
    let rows = |_: &str, _: &serde_json::Value| Some(json!({ "Ok": { "rows": [] } }));
    let point = Point::stubs(POINT, vec![("tv.x.picks", Arc::new(rows))]);
    let state = test_state_with_service(HomeRows::new(point, Arc::new(|_| Vec::new())));
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "ann");
    db::touch_last_seen(&state.db, &user).unwrap();

    warm_up_again(state.clone()).await.unwrap();

    assert!(state.home.holds_home(&user, i18n::DEFAULT_LOCALE));
}

#[test]
fn a_home_built_before_the_search_index_is_built_again_with_the_rows_the_index_tells() {
    let state = test_state();
    for id in 0..14 {
        let id = format!("job{id}");
        let overview = "A crew plans the heist of a lifetime.";
        seed(
            &state,
            Film {
                overview,
                ..film(&id, &[CRIME])
            },
        );
    }
    let user = viewer(&state, "ann");
    db::touch_last_seen(&state.db, &user).unwrap();
    let told = || {
        let home = super::super::home(&state, &state.db, i18n::DEFAULT_LOCALE, &user);
        row(home.as_slice(), "themed:heist").is_some()
    };

    let before = told();
    warm(&state);
    let after = (0..500).any(|_| {
        std::thread::sleep(std::time::Duration::from_millis(10));
        told()
    });

    assert!(!before);
    assert!(after);
}

#[test]
fn a_viewer_that_cannot_be_read_builds_no_home() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "last");
    db::touch_last_seen(&state.db, &user).unwrap();
    state
        .db
        .execute("ALTER TABLE users RENAME TO users_gone", [])
        .unwrap();

    warm(&state);

    assert_eq!(calls.load(Ordering::SeqCst), 0);
}

#[test]
fn nobody_seen_yet_builds_no_home() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    viewer(&state, "never");

    warm(&state);

    assert_eq!(calls.load(Ordering::SeqCst), 0);
}

fn named(state: &SharedState, user: &str, query: &str, genres: &[&str]) {
    let reply = json!({ "profile": "p", "sections": [{ "title": query, "query": query, "genres": genres }] });
    let vocabulary: Vec<String> = genres.iter().map(ToString::to_string).collect();
    let (_, rows) = generate::parse_response(&reply.to_string(), &vocabulary).unwrap();
    db::set_user_taste(
        &state.db,
        user,
        Some("p"),
        &serde_json::to_string(&rows).unwrap(),
    )
    .unwrap();
}

#[test]
fn every_mood_and_every_row_a_home_shows_is_embedded_while_warming() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "last");
    db::touch_last_seen(&state.db, &user).unwrap();
    named(
        &state,
        &viewer(&state, "other"),
        "tense patient thriller",
        &["Thriller"],
    );
    let mood = themes::BANK.iter().find_map(|theme| theme.vibe).unwrap();

    warm(&state);
    let asked_while_warming = calls.load(Ordering::SeqCst);
    state.home.phrases.vector(&state, 2, mood);
    state
        .home
        .phrases
        .vector(&state, 2, "tense patient thriller");

    assert_eq!(calls.load(Ordering::SeqCst), asked_while_warming);
}

#[test]
fn a_row_that_names_no_genre_is_left_to_the_home() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    let user = viewer(&state, "last");
    named(&state, &user, "anything at all", &[]);

    embed_phrases(&state);
    let asked = calls.load(Ordering::SeqCst);
    state.home.phrases.vector(&state, 2, "anything at all");

    assert_eq!(calls.load(Ordering::SeqCst), asked + 1);
}

#[test]
fn no_embedder_installed_embeds_no_phrase() {
    let state = crate::test_support::test_state_with_embedder(Point::absent("embedder"));
    viewer(&state, "last");

    embed_phrases(&state);

    let kept: i64 = state
        .db
        .value("SELECT COUNT(*) FROM phrase_vectors", [])
        .unwrap();
    assert_eq!(kept, 0);
}

#[test]
fn viewers_that_cannot_be_read_still_leave_every_mood_embedded() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = counted(&calls);
    state
        .db
        .execute("ALTER TABLE users RENAME TO users_gone", [])
        .unwrap();
    let mood = themes::BANK.iter().find_map(|theme| theme.vibe).unwrap();

    embed_phrases(&state);
    let asked = calls.load(Ordering::SeqCst);
    state.home.phrases.vector(&state, 2, mood);

    assert!(asked > 0);
    assert_eq!(calls.load(Ordering::SeqCst), asked);
}
