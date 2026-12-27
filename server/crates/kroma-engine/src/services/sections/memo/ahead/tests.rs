use std::sync::Arc;

use super::*;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{Reaction, Section, SectionItem};
use crate::services::sections::memo::{bands, for_you, hero, home};
use crate::services::sections::{BandAsk, Browse, BrowseSort};
use crate::test_support::{seed_movie, test_state};

fn catalogue(state: &SharedState) {
    for i in 0..6 {
        seed_movie(state, &format!("m{i}"));
    }
}

fn viewer(state: &SharedState, name: &str) -> String {
    db::create_user(&state.db, &format!("{name}@t.dev"), name, "h", &[])
        .unwrap()
        .id
}

fn renamed_and_announced(state: &SharedState) {
    state
        .db
        .execute("UPDATE items SET title = 'Renamed' WHERE id = 'm0'", [])
        .unwrap();
    state
        .events
        .publish(ServerEvent::ItemUpdated { id: "m0".into() });
}

fn held(state: &SharedState, user_id: &str) -> Arc<Vec<Section>> {
    let shelf = state.home.sections.held.lock().unwrap();
    Arc::clone(&shelf.get(&Key::new(user_id, "en")).unwrap().value)
}

fn titles(home: &[Section]) -> Vec<String> {
    home.iter()
        .flat_map(|section| &section.items)
        .map(|entry| match entry {
            SectionItem::Movie { item } => item.title.clone(),
            SectionItem::Show { show } => show.title.clone(),
        })
        .collect()
}

async fn rebuilt(state: &SharedState, user_id: &str, before: &Arc<Vec<Section>>) -> Arc<Vec<Section>> {
    for _ in 0..500 {
        let now = held(state, user_id);
        if !Arc::ptr_eq(&now, before) {
            return now;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("no home was built ahead of the visit");
}

#[test]
fn a_held_home_whose_catalogue_moved_is_built_again_and_served_as_built() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);
    renamed_and_announced(&state);

    rebuild_held(&state, |_| true);
    let ahead = held(&state, &ann);
    let visit = home(&state, &state.db, "en", &ann);

    assert!(!Arc::ptr_eq(&first, &ahead));
    assert!(Arc::ptr_eq(&ahead, &visit));
    assert!(titles(&visit).contains(&"Renamed".to_string()));
}

#[test]
fn a_home_nothing_moved_is_left_as_it_is() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    rebuild_held(&state, |_| true);

    assert!(Arc::ptr_eq(&first, &held(&state, &ann)));
}

#[test]
fn a_home_held_past_its_keep_is_not_built_again() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);
    let key = Key::new(&ann, "en");
    let built_at = state.home.sections.held.lock().unwrap()[&key].stamp.at_ms;

    let kept = state.home.sections.held_keys(built_at + KEPT_FOR_MS - 1, |_| true);
    let past = state.home.sections.held_keys(built_at + KEPT_FOR_MS, |_| true);

    let keys: Vec<&Key> = kept.iter().map(|(key, _)| key).collect();
    assert_eq!(keys, [&key]);
    assert!(past.is_empty());
}

#[tokio::test]
async fn the_server_builds_a_held_home_again_once_the_catalogue_settles() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    let watcher = settle::after_settling(state.clone(), Duration::from_millis(10), CATALOGUE);
    renamed_and_announced(&state);
    let ahead = rebuilt(&state, &ann, &first).await;
    watcher.abort();

    assert!(titles(&ahead).contains(&"Renamed".to_string()));
}

#[test]
fn only_the_homes_of_who_chose_something_are_built_again_and_only_once() {
    let state = test_state();
    catalogue(&state);
    let [ann, bob] = ["ann", "bob"].map(|name| viewer(&state, name));
    let [first_ann, first_bob] = [&ann, &bob].map(|user| home(&state, &state.db, "en", user));
    state.home.moved(&ann);
    renamed_and_announced(&state);

    rebuild_chosen(&state);
    let ahead = held(&state, &ann);
    renamed_and_announced(&state);
    rebuild_chosen(&state);

    assert!(!Arc::ptr_eq(&first_ann, &ahead));
    assert!(Arc::ptr_eq(&ahead, &held(&state, &ann)));
    assert!(Arc::ptr_eq(&first_bob, &held(&state, &bob)));
}

#[test]
fn the_hero_and_the_films_sections_of_who_chose_something_are_built_again_too() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = bands(&state, &state.db, films(&ann, 7));
    hero(&state, &state.db, "en", &ann);
    state.home.moved(&ann);

    rebuild_chosen(&state);

    let heroes = state.home.hero.held.lock().unwrap();
    assert_eq!(heroes[&Key::new(&ann, "en")].stamp.inputs.moved, 1);
    assert!(!Arc::ptr_eq(&first, &held_films(&state, &ann).0));
}

#[tokio::test]
async fn the_server_builds_a_held_home_again_once_its_viewer_stops_choosing() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    let watcher = settle::after_settling(state.clone(), Duration::from_millis(10), CHOICES);
    db::react(&state.db, &ann, ("m0", Reaction::NotForMe)).unwrap();
    state.home.moved(&ann);
    let ahead = rebuilt(&state, &ann, &first).await;
    watcher.abort();
    let visit = home(&state, &state.db, "en", &ann);

    assert!(Arc::ptr_eq(&ahead, &visit));
}

fn films(user_id: &str, day: i64) -> BandAsk<'_> {
    BandAsk {
        user_id,
        locale: "en",
        browse: Browse::Movies,
        sort: BrowseSort::Title,
        day,
    }
}

fn held_films(state: &SharedState, user_id: &str) -> (Arc<Vec<Section>>, i64) {
    let key = Key {
        band: Some((Browse::Movies, BrowseSort::Title)),
        ..Key::new(user_id, "en")
    };
    let shelf = state.home.bands.held.lock().unwrap();
    let entry = shelf.get(&key).unwrap();
    (Arc::clone(&entry.value), entry.stamp.inputs.day)
}

#[test]
fn held_films_sections_whose_catalogue_moved_are_built_again_for_the_day_they_were_asked() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = bands(&state, &state.db, films(&ann, 7));
    renamed_and_announced(&state);

    rebuild_held(&state, |_| true);
    let (ahead, day) = held_films(&state, &ann);
    let visit = bands(&state, &state.db, films(&ann, 7));

    assert!(!Arc::ptr_eq(&first, &ahead));
    assert!(Arc::ptr_eq(&ahead, &visit));
    assert_eq!(day, 7);
}

#[test]
fn held_films_sections_nothing_moved_are_left_as_they_are() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = bands(&state, &state.db, films(&ann, 7));

    rebuild_held(&state, |_| true);

    assert!(Arc::ptr_eq(&first, &held_films(&state, &ann).0));
}

#[test]
fn the_films_offered_to_a_viewer_are_ranked_again_once_the_catalogue_moved() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = for_you(&state, &state.db, &ann).unwrap();
    renamed_and_announced(&state);

    rebuild_held(&state, |_| true);
    let ahead = state.home.films_held(&ann).unwrap();
    let visit = for_you(&state, &state.db, &ann).unwrap();

    assert!(!Arc::ptr_eq(&first, &ahead));
    assert!(Arc::ptr_eq(&ahead, &visit));
}
