use std::cell::Cell;
use std::collections::BTreeMap;

use super::*;
use crate::model::Section;
use crate::services::sections::context::PartOfDay;
use crate::test_support::{seed_movie, test_state};
use crate::{db, infra::events::ServerEvent};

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

fn retitle_silently(state: &SharedState, id: &str, title: &str) {
    state
        .db
        .execute(
            &format!("UPDATE items SET title = '{title}' WHERE id = '{id}'"),
            [],
        )
        .unwrap();
}

fn titles(home: &[Section]) -> Vec<String> {
    home.iter()
        .flat_map(|s| &s.items)
        .map(|entry| match entry {
            SectionItem::Movie { item } => item.title.clone(),
            SectionItem::Show { show } => show.title.clone(),
        })
        .collect()
}

fn ids(home: &[Section]) -> Vec<String> {
    home.iter()
        .filter(|s| !matches!(s.id.as_str(), "recent" | "recent-shows" | "trending"))
        .flat_map(|s| &s.items)
        .map(|entry| entry.id().to_string())
        .collect()
}

fn one_candidate() -> Vec<HeroCandidate> {
    vec![HeroCandidate {
        id: "m0".into(),
        added_at: "t".into(),
        has_backdrop: true,
        has_overview: true,
        rating: None,
        width: 0,
        hdr: false,
    }]
}

const NOON: i64 = 12 * 3_600_000;
const EVENING: i64 = 20 * 3_600_000;

#[test]
fn a_second_visit_with_nothing_changed_is_served_the_same_home() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);

    let second = home(&state, &state.db, "en", &ann);

    assert!(Arc::ptr_eq(&first, &second));
}

#[test]
fn a_write_nothing_announced_is_not_seen_by_a_remembered_home() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);
    retitle_silently(&state, "m0", "Renamed");

    let again = home(&state, &state.db, "en", &ann);

    assert!(titles(&again).contains(&"Title m0".to_string()));
}

#[test]
fn a_home_kept_before_the_modules_were_up_is_served_once_more_while_another_builds() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);
    retitle_silently(&state, "m0", "Renamed");

    state.home.build_all_again_behind();
    let served = home(&state, &state.db, "en", &ann);
    let fresh = built_behind(&state, &ann, &first);

    assert!(Arc::ptr_eq(&first, &served));
    assert!(titles(&fresh).contains(&"Renamed".to_string()));
}

#[test]
fn a_catalogue_change_on_the_bus_rebuilds_the_home() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);
    retitle_silently(&state, "m0", "Renamed");

    state
        .events
        .publish(ServerEvent::ItemUpdated { id: "m0".into() });
    let again = home(&state, &state.db, "en", &ann);

    assert!(titles(&again).contains(&"Renamed".to_string()));
}

#[test]
fn a_film_started_since_the_last_visit_leaves_the_rows() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let again = home(&state, &state.db, "en", &ann);

    assert!(!ids(&again).contains(&"m0".to_string()));
}

#[test]
fn a_film_begun_since_is_left_out_of_the_held_home_while_a_fresh_one_builds_behind() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    home(&state, &state.db, "en", &ann);
    retitle_silently(&state, "m1", "Renamed");

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let served = home(&state, &state.db, "en", &ann);
    let fresh = built_behind_with(&state, &ann, "Renamed");

    assert!(titles(&served).contains(&"Title m1".to_string()));
    assert!(!ids(&served).contains(&"m0".to_string()));
    assert!(!ids(&fresh).contains(&"m0".to_string()));
}

#[test]
fn a_hero_the_viewer_began_gives_way_to_another() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    hero_candidates(&state, || {
        let m1 = HeroCandidate {
            id: "m1".into(),
            ..one_candidate().remove(0)
        };
        [one_candidate(), vec![m1]].concat()
    });
    let begun = hero(&state, &state.db, "en", &ann).unwrap();

    db::upsert_progress(&state.db, &ann, begun.id(), 60_000, Some(600_000)).unwrap();
    let next = hero(&state, &state.db, "en", &ann).unwrap();

    assert_ne!(next.id(), begun.id());
}

#[test]
fn one_viewer_is_never_served_another_viewers_home() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let bob = viewer(&state, "bob");
    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let anns = home(&state, &state.db, "en", &ann);

    let bobs = home(&state, &state.db, "en", &bob);

    assert!(!ids(&anns).contains(&"m0".to_string()));
    assert!(ids(&bobs).contains(&"m0".to_string()));
}

#[test]
fn each_locale_is_remembered_apart() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let english = home(&state, &state.db, "en", &ann);

    let french = home(&state, &state.db, "fr", &ann);

    assert!(!Arc::ptr_eq(&english, &french));
}

#[test]
fn the_days_hero_is_reused_until_the_catalogue_moves() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let id = hero(&state, &state.db, "en", &ann)
        .unwrap()
        .id()
        .to_string();
    retitle_silently(&state, &id, "Renamed");
    let stale = hero(&state, &state.db, "en", &ann).unwrap();

    state
        .events
        .publish(ServerEvent::ItemUpdated { id: id.clone() });
    let fresh = hero(&state, &state.db, "en", &ann).unwrap();

    assert!(matches!(&stale, SectionItem::Movie { item } if item.title == format!("Title {id}")));
    assert!(matches!(&fresh, SectionItem::Movie { item } if item.title == "Renamed"));
}

#[test]
fn an_empty_catalogue_is_not_remembered_as_having_no_hero() {
    let state = test_state();
    let ann = viewer(&state, "ann");
    hero(&state, &state.db, "en", &ann);
    seed_movie(&state, "m0");

    let picked = hero(&state, &state.db, "en", &ann);

    assert_eq!(picked.map(|e| e.id().to_string()).as_deref(), Some("m0"));
}

#[test]
fn the_evening_reads_as_new_inputs() {
    let state = test_state();
    let ann = viewer(&state, "ann");
    let noon = Inputs::read(&state, &ann, NOON).unwrap();

    let evening = Inputs::read(&state, &ann, EVENING).unwrap();

    assert_ne!(noon, evening);
}

#[test]
fn a_home_reads_the_day_and_the_hour_off_the_viewer_s_own_clock() {
    let state = test_state();
    let ann = viewer(&state, "ann");
    let london = Inputs::read(&state, &ann, NOON).unwrap();

    state.home.clocks.told(&ann, Some(13 * 60));
    let auckland = Inputs::read(&state, &ann, NOON).unwrap();

    assert_eq!(auckland.day, london.day + 1);
    assert_eq!(auckland.part_of_day, PartOfDay::LateNight);
    assert!(london.alike_but_for_what_may_lag(&auckland));
}

#[test]
fn turning_the_recently_added_row_off_reads_as_new_inputs() {
    let state = test_state();
    let ann = viewer(&state, "ann");
    let before = Inputs::read(&state, &ann, NOON).unwrap();

    state.settings.set_patch(
        &state.db,
        BTreeMap::from([("showRecentHome".to_string(), serde_json::json!(false))]),
    );
    let after = Inputs::read(&state, &ann, NOON).unwrap();

    assert_ne!(before, after);
}

#[test]
fn every_viewer_shares_one_read_of_the_hero_candidates() {
    let state = test_state();
    let reads = Cell::new(0);
    let read = || {
        reads.set(reads.get() + 1);
        one_candidate()
    };
    hero_candidates(&state, read);

    let again = hero_candidates(&state, read);

    assert_eq!(reads.get(), 1);
    assert_eq!(again.len(), 1);
}

#[test]
fn a_catalogue_change_reads_the_hero_candidates_again() {
    let state = test_state();
    let reads = Cell::new(0);
    let read = || {
        reads.set(reads.get() + 1);
        one_candidate()
    };
    hero_candidates(&state, read);

    state.events.publish(ServerEvent::ScanCompleted {
        items: 1,
        shows: 0,
        libraries: 1,
    });
    hero_candidates(&state, read);

    assert_eq!(reads.get(), 2);
}

#[test]
fn an_empty_catalogue_is_read_again_for_its_candidates() {
    let state = test_state();
    let reads = Cell::new(0);
    let read = || {
        reads.set(reads.get() + 1);
        Vec::new()
    };
    hero_candidates(&state, read);

    hero_candidates(&state, read);

    assert_eq!(reads.get(), 2);
}

#[test]
fn a_viewer_whose_watch_state_moved_where_no_stamp_sees_is_built_again() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let bob = viewer(&state, "bob");
    home(&state, &state.db, "en", &ann);
    let bobs = home(&state, &state.db, "en", &bob);
    retitle_silently(&state, "m0", "Renamed");

    state.home.moved(&ann);
    let anns = home(&state, &state.db, "en", &ann);

    assert!(titles(&anns).contains(&"Renamed".to_string()));
    assert!(Arc::ptr_eq(&bobs, &home(&state, &state.db, "en", &bob)));
}

fn someone_else_played(state: &SharedState) {
    state
        .db
        .execute(
            "INSERT INTO play_history (id,user_id,item_id,kind,title,started_at,ended_at) \
             VALUES ('p1','someone-else','m1','movie','T',0,100)",
            [],
        )
        .unwrap();
}

fn built_behind(state: &SharedState, user_id: &str, held: &Arc<Served>) -> Arc<Served> {
    for _ in 0..500 {
        let next = home(state, &state.db, "en", user_id);
        if !Arc::ptr_eq(&next, held) {
            return next;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    panic!("no home was built behind the one held");
}

fn built_behind_with(state: &SharedState, user_id: &str, title: &str) -> Arc<Served> {
    for _ in 0..500 {
        let next = home(state, &state.db, "en", user_id);
        if titles(&next).iter().any(|shown| shown == title) {
            return next;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    panic!("no home showing {title} was built behind the one held");
}

#[test]
fn someone_elses_play_serves_the_held_home_while_a_fresh_one_builds_behind() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let first = home(&state, &state.db, "en", &ann);
    retitle_silently(&state, "m0", "Renamed");

    someone_else_played(&state);
    let served = home(&state, &state.db, "en", &ann);
    let fresh = built_behind(&state, &ann, &first);

    assert!(Arc::ptr_eq(&first, &served));
    assert!(titles(&fresh).contains(&"Renamed".to_string()));
}
