use std::sync::Arc;

use super::*;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{Section, SectionItem};
use crate::services::sections::memo::{bands, home};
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
        .get()
        .unwrap()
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

    rebuild_held(&state);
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

    rebuild_held(&state);

    assert!(Arc::ptr_eq(&first, &held(&state, &ann)));
}

#[test]
fn a_home_held_past_its_keep_is_not_built_again() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);

    let kept = state.home.sections.held_keys(now_ms());
    let past = state.home.sections.held_keys(now_ms() + KEPT_FOR_MS);

    let keys: Vec<&Key> = kept.iter().map(|(key, _)| key).collect();
    assert_eq!(keys, [&Key::new(&ann, "en")]);
    assert!(past.is_empty());
}

#[tokio::test]
async fn the_server_builds_a_held_home_again_once_the_catalogue_settles() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    let watcher = settle::after_settling(state.clone(), Duration::from_millis(10), FOLLOW);
    renamed_and_announced(&state);
    let ahead = rebuilt(&state, &ann, &first).await;
    watcher.abort();

    assert!(titles(&ahead).contains(&"Renamed".to_string()));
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

    rebuild_held(&state);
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

    rebuild_held(&state);

    assert!(Arc::ptr_eq(&first, &held_films(&state, &ann).0));
}
