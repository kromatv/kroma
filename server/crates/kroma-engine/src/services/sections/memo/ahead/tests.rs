use std::sync::Arc;

use super::*;
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{Section, SectionItem};
use crate::services::sections::memo::home;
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
fn the_catalogue_is_settled_after_a_change_it_saw_twice_in_a_row() {
    let mut settled = Settled::at(4);

    let ticks = [4, 5, 6, 6, 6, 7, 7].map(|version| settled.moved_and_quiet(version));

    assert_eq!(ticks, [false, false, false, true, false, false, true]);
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

    assert_eq!(kept, [Key::new(&ann, "en")]);
    assert!(past.is_empty());
}

#[tokio::test]
async fn the_server_builds_a_held_home_again_once_the_catalogue_settles() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    let watcher = watch(state.clone(), Duration::from_millis(10));
    renamed_and_announced(&state);
    let ahead = rebuilt(&state, &ann, &first).await;
    watcher.abort();

    assert!(titles(&ahead).contains(&"Renamed".to_string()));
}
