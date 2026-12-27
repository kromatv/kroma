use super::*;
use crate::services::reco::learn::{Choice, Reading, Signal, DAY};
use crate::services::reco::order::Found;
use crate::test_support::{seed_library, seed_movie, test_state};
use kroma_primitives::now_secs;

fn reading(signal: Signal) -> Reading {
    let mut reading = Reading::default();
    reading[signal as usize] = 1.0;
    reading
}

fn taught_to_take(signal: Signal) -> Model {
    let readings = [reading(signal), Reading::default(), Reading::default()];
    let choices: Vec<Choice> = (0..40)
        .map(|turn| Choice::new("somebody", (&readings, 0), turn))
        .collect();
    Model::learn(&choices, 1.0)
}

fn library() -> SharedState {
    let state = test_state();
    seed_library(&state, "lib-movies", "movies");
    for (id, keyword) in [("a", "heist"), ("b", "christmas"), ("c", "heist")] {
        seed_movie(&state, id);
        state.sql(&format!(
            "UPDATE items SET metadata = json('{{\"tmdbId\":1,\"tmdbUrl\":\"x\",\"taste\":{{\"keywords\":[\"{keyword}\"]}}}}') WHERE id = '{id}'"
        ));
    }
    state
}

fn learnt(state: &SharedState, signal: Signal) {
    follow(state, Some(taught_to_take(signal)));
}

fn follow(state: &SharedState, model: Option<Model>) {
    let lessons = Lessons {
        titles: model.map(Arc::new),
        ..Lessons::default()
    };
    state.home.learnt.keep(&state.db, (lessons, 1)).unwrap();
}

fn ranked(state: &SharedState, user: &str, now: i64) -> Vec<String> {
    let catalog = state.home.catalog.get(state, &state.db);
    let viewer = Viewer::read(state, &state.db, &catalog, user, now);
    let ranked = viewer.rank(&catalog.titles);
    ranked.iter().map(|s| s.title.facts.id.clone()).collect()
}

const CHRISTMAS_EVE: i64 = 1_798_070_400;

#[test]
fn a_viewer_is_ranked_by_what_was_learnt_from_the_moment_it_is_kept_until_it_is_dropped() {
    let state = library();
    let before = ranked(&state, "ana", CHRISTMAS_EVE);

    learnt(&state, Signal::Season);
    let learnt = ranked(&state, "ana", CHRISTMAS_EVE);
    follow(&state, None);

    assert_eq!(learnt[0], "b");
    assert_ne!(before, learnt);
    assert_eq!(ranked(&state, "ana", CHRISTMAS_EVE), before);
}

#[test]
fn a_viewer_is_ranked_as_before_when_what_was_learnt_cannot_be_asked_for() {
    let state = library();
    let before = ranked(&state, "ana", CHRISTMAS_EVE);
    learnt(&state, Signal::Season);
    let restarted = LearntMemo::default();
    state.sql("DROP TABLE learnt_ranking");

    let lessons = restarted.get(&state.db);

    assert!(lessons.titles.is_none());
    assert_ne!(ranked(&state, "ana", CHRISTMAS_EVE), before);
}

#[test]
fn what_was_learnt_outlives_a_restart_and_is_passed_over_when_it_cannot_be_read() {
    let state = library();
    let found = Found {
        viewer: "ana".into(),
        rows: vec![("genre".into(), true)],
    };
    let lessons = Lessons {
        titles: Some(taught_to_take(Signal::Season).into()),
        rows: Some(RowOrder::learn(&[found], 8.0).into()),
    };
    let restarted = || LearntMemo::default().get(&state.db);
    let kept = |json: &str| db::keep_learnt_ranking(&state.db, Some(json), 2).unwrap();
    let before = restarted();

    state
        .home
        .learnt
        .keep(&state.db, (lessons.clone(), 1))
        .unwrap();
    let after = restarted();
    let json = db::learnt_ranking(&state.db).unwrap().unwrap();
    kept(&json.replacen("embeddings", "something else", 1));
    let older = restarted();
    kept("[]");

    assert_eq!(before, Lessons::default());
    assert_eq!(after, lessons);
    assert_eq!((older.titles, older.rows), (None, lessons.rows));
    assert_eq!(restarted(), Lessons::default());
}

#[test]
fn a_title_shown_for_days_and_left_there_makes_way_once_the_server_learnt_it() {
    let state = library();
    let user = db::create_user(&state.db, "ana@t.dev", "ana", "h", &[])
        .unwrap()
        .id;
    let now = now_secs();
    let weary = [
        Reading::default(),
        reading(Signal::Shown),
        reading(Signal::Shown),
    ];
    let choices: Vec<Choice> = (0..40)
        .map(|turn| Choice::new(&user, (&weary, 0), turn))
        .collect();
    follow(&state, Some(Model::learn(&choices, 1.0)));
    let first = ranked(&state, &user, now)[0].clone();

    for day in (1..15).rev() {
        let head = db::ForYouHead {
            user_id: &user,
            day: now.div_euclid(DAY) - day,
            title_ids: std::slice::from_ref(&first),
        };
        db::note_for_you_shown(&state.db, head).unwrap();
    }

    assert_eq!(ranked(&state, &user, now).last(), Some(&first));
}

#[test]
fn what_the_household_watched_and_what_is_watched_these_days_count_each_on_its_own() {
    let state = library();
    let catalog = state.home.catalog.get(&state, &state.db);
    let only = |id: &str| HashMap::from([(id.to_string(), 1.0)]);

    let first = [Signal::Household, Signal::Trending].map(|signal| {
        learnt(&state, signal);
        let mut viewer = Viewer::read(&state, &state.db, &catalog, "ana", 0);
        (viewer.kin, viewer.trending, viewer.social) = (only("b"), only("c"), only("a"));
        viewer.rank(&catalog.titles)[0].title.facts.id.clone()
    });

    assert_eq!(first, ["b", "c"]);
}

#[test]
fn a_viewer_who_watched_one_heist_is_offered_the_other_once_themes_were_learnt_to_count() {
    let state = library();
    let user = db::create_user(&state.db, "ana@t.dev", "ana", "h", &[])
        .unwrap()
        .id;
    db::upsert_progress(&state.db, &user, "c", 7_100_000, Some(7_200_000)).unwrap();
    state.sql("UPDATE items SET metadata = json_set(metadata, '$.rating', 9.5) WHERE id = 'b'");

    learnt(&state, Signal::Themes);

    let places = ranked(&state, &user, now_secs());
    let place = |id: &str| places.iter().position(|title| title == id);
    assert!(place("a") < place("b"), "{places:?}");
}
